// Honeycomb Dual-Topology Plugin SDK — Unit & Integration Test Suite
// Run with: node sdk/test.mjs

import assert from 'node:assert/strict'
import {
  LIMIT,
  COMPASS,
  opposite,
  turn,
  step,
  axisOf,
  project,
  lift,
  rotate,
  axisRolesFor,
  seatMembers,
  parseUri,
  cubeFaces,
} from './core.js'
import { createHoneycombEngine, createHttpNuPlugin } from './engine.js'
import { createAreasPlugin } from './plugins/areas.js'
import { createJjPlugin } from './plugins/jj.js'
import { createLspPlugin } from './plugins/lsp.js'
import { createTracesPlugin } from './plugins/traces.js'
import { createAgentsPlugin } from './plugins/agents.js'

let passed = 0
function test(name, fn) {
  try {
    fn()
    passed += 1
    console.log(`  ✓ ${name}`)
  } catch (err) {
    console.error(`  ✗ ${name}`)
    throw err
  }
}

console.log('Honeycomb SDK tests')

test('core geometry matches nix/default.nix invariants', () => {
  assert.equal(LIMIT, 6)
  assert.equal(opposite('e'), 'w')
  assert.equal(opposite('nw'), 'se')
  assert.equal(opposite('sw'), 'ne')
  assert.equal(turn(2, 'e'), 'sw')
  assert.equal(step('y', -1), 'se')
  assert.deepEqual(axisOf('ne'), { axis: 'z', sign: -1 })

  // project(lift(cell)) === cell for every compass neighbor + origin
  for (const [q, r] of [[0, 0], [1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1], [2, -1]]) {
    assert.deepEqual(project(lift({ q, r })), { q, r })
  }

  // 3 rotations of 120° return to identity
  const base = { x: 'A', y: 'B', z: 'C' }
  assert.deepEqual(rotate(3, base), base)
  assert.deepEqual(axisRolesFor(0), { x: 'x', y: 'y', z: 'z' })
  assert.deepEqual(axisRolesFor(3), { x: 'x', y: 'y', z: 'z' })
  assert.notDeepEqual(axisRolesFor(1), axisRolesFor(0))

  // Rule of 6 enforced by seatMembers
  assert.throws(() => seatMembers([1, 2, 3, 4, 5, 6, 7]), /do not fit around one cell/)
  assert.equal(Object.keys(seatMembers(['a', 'b', 'c'])).length, 3)

  // Cube faces produce all 6 face centres + 3 front + 3 back edges
  const geom = cubeFaces(0, 0, 0, 0.5)
  assert.equal(Object.keys(geom.faceCenters).length, 6)
  assert.equal(geom.frontEdges.length, 3)
  assert.equal(geom.backEdges.length, 3)
})

test('parseUri handles schemes and nested segments', () => {
  assert.deepEqual(parseUri('jj://honeycomb/kqz1/hub.js'), {
    scheme: 'jj',
    path: 'honeycomb/kqz1/hub.js',
    segments: ['honeycomb', 'kqz1', 'hub.js'],
  })
})

function makeEngine() {
  return createHoneycombEngine({
    plugins: [
      createAreasPlugin(),
      createJjPlugin(),
      createLspPlugin(),
      createTracesPlugin(),
      createAgentsPlugin(),
    ],
  })
}

test('areas plugin pagination, multi-select archive, census update, and undo', () => {
  const engine = makeEngine()
  assert.equal(engine.census().totalOver, 1) // Nix sessions = 8/6

  // Navigate to Nix -> Sessions -> Page 2 (2 stale sessions)
  engine.navigate('area://nix/sessions', { page: 2 })
  let f = engine.frame()
  assert.equal(f.page, 2)
  assert.equal(f.pages, 2)
  assert.equal(f.flowerRing.e.label, 'Home-activate path')
  assert.equal(f.flowerRing.se.label, 'Legacy jj revsets')

  // Multi-select both stale items -> Space (ACT) -> sw (Archive)
  engine.toggleSelect()
  engine.dir('e')
  engine.dir('se')
  assert.equal(engine.frame().selectedDirs.length, 2)

  engine.toggleAct()
  assert.equal(engine.frame().mode, 'ACT')
  engine.dir('sw') // Archive

  f = engine.frame()
  assert.equal(f.mode, 'NORMAL')
  assert.equal(f.page, 1) // clamped back to page 1!
  assert.equal(f.pages, 1)
  assert.equal(engine.census().totalOver, 0) // Rule of 6 satisfied across all plugins!

  // Undo restores Nix 8/6
  engine.toggleAct()
  engine.dir('w') // Undo
  assert.equal(engine.census().totalOver, 1)
  engine.destroy()
})

test('cross-domain portal traversal area:// -> jj:// -> lsp:// and o unwind', () => {
  const engine = makeEngine()
  engine.navigate('area://nix/tasks/t-nix-1')
  let f = engine.frame()
  assert.equal(f.plugin.scheme, 'area')
  assert.equal(f.flowerRing.ne.portalScheme, 'jj')

  // Cross portal into JJ commit stack
  engine.dir('ne') // focus
  engine.inward()  // enter portal
  f = engine.frame()
  assert.equal(f.plugin.scheme, 'jj')
  assert.equal(f.uri, 'jj://honeycomb/kqz1')
  assert.ok(f.crumbs.some((c) => c.scheme === 'area'))

  // Cross second portal from hub.js -> LSP call graph
  assert.equal(f.flowerRing.e.portalScheme, 'lsp')
  engine.dir('e') // focus hub.js
  engine.inward() // enter lsp://honeycomb/fn:computeViews
  f = engine.frame()
  assert.equal(f.plugin.scheme, 'lsp')
  assert.equal(f.uri, 'lsp://honeycomb/fn:computeViews')

  // Unwind with `o` back to jj:// then back to area://
  engine.outward()
  assert.equal(engine.frame().plugin.scheme, 'jj')
  assert.equal(engine.frame().uri, 'jj://honeycomb/kqz1')

  engine.outward()
  assert.equal(engine.frame().plugin.scheme, 'area')
  assert.equal(engine.frame().uri, 'area://nix/tasks/t-nix-1')
  engine.destroy()
})

test('lsp plugin pins all 6 semantic facets and handles call-graph cycles safely', () => {
  const engine = makeEngine()
  engine.switchPlugin('lsp')
  let f = engine.frame()
  assert.equal(f.flowerRing.e.label, 'Definition')
  assert.equal(f.flowerRing.se.label, 'Callers')
  assert.equal(f.flowerRing.sw.label, 'Callees')
  assert.equal(f.flowerRing.w.label, 'Types')
  assert.equal(f.flowerRing.nw.label, 'Tests')
  assert.equal(f.flowerRing.ne.label, 'Blame')

  // Switch to 3D Cube and step down callee cycle: computeViews -> renderStage -> computeViews
  engine.setTopology('cube')
  assert.equal(engine.frame().axisSpecs.y.short, 'CAL')
  engine.dir('se') // -Y (Callee) -> axisRolesFor
  assert.equal(engine.frame().uri, 'lsp://honeycomb/fn:axisRolesFor')
  engine.outward() // history unwinds cleanly without looping!
  assert.equal(engine.frame().uri, 'lsp://honeycomb/fn:computeViews')

  // -Z goes to structural parent module (mod:sdk)
  engine.dir('ne') // -Z (Module)
  assert.equal(engine.frame().uri, 'lsp://honeycomb/mod:sdk')
  engine.destroy()
})

test('traces plugin freezeWhileFocused buffers live spikes until flushed', () => {
  const engine = makeEngine()
  engine.switchPlugin('trace')

  // Focus east seat (checkout · 503) so seats freeze
  engine.dir('e')
  const beforeLabel = engine.frame().flowerRing.e.label
  assert.equal(beforeLabel, 'checkout · 503')

  // Inject 2 live spikes while focused -> seat E must NOT shift under the user's fingers!
  engine.simulateLiveEvent()
  engine.simulateLiveEvent()
  let f = engine.frame()
  assert.equal(f.pendingUpdates, 2)
  assert.equal(f.frozen, true)
  assert.equal(f.flowerRing.e.label, 'checkout · 503')

  // Flush (r) applies buffered live spikes and moves newest spike to seat E
  engine.flushPending()
  f = engine.frame()
  assert.equal(f.pendingUpdates, 0)
  assert.equal(f.frozen, false)
  assert.match(f.flowerRing.e.label, /LIVE/)
  engine.destroy()
})

test('agents plugin supports batch multi-select Approve + Undo', () => {
  const engine = makeEngine()
  engine.switchPlugin('agent')
  let f = engine.frame()
  assert.equal(f.flowerRing.e.status, 'waiting')
  assert.equal(f.flowerRing.w.status, 'waiting')

  // Batch-select both waiting threads (e and w) and Approve
  engine.toggleSelect()
  engine.dir('e')
  engine.dir('w')
  engine.toggleAct()
  engine.dir('e') // Approve

  f = engine.frame()
  assert.equal(f.flowerRing.e.status, 'active')
  assert.equal(f.flowerRing.w.status, 'active')

  // Undo restores waiting status
  engine.toggleAct()
  engine.dir('w') // Undo
  assert.equal(engine.frame().flowerRing.e.status, 'waiting')
  engine.destroy()
})

test('jj plugin supports 3D DAG glide, squash, and undo', () => {
  const engine = makeEngine()
  engine.switchPlugin('jj')
  engine.setTopology('cube')
  let f = engine.frame()
  assert.equal(f.axisSpecs.x.short, 'TOP')
  assert.equal(f.axisSpecs.y.short, 'STK')
  assert.equal(f.axisSpecs.z.short, 'DEP')

  // Rotate 120° and verify roles rotate
  engine.rotate(1)
  assert.equal(engine.frame().rotation, 1)
  assert.equal(engine.frame().cubeDirMap.e.roleShort, 'DEP')

  // Squash kqz1 into parent mpr4, then undo
  engine.toggleAct()
  engine.dir('e') // Squash
  assert.equal(engine.frame().uri, 'jj://honeycomb/mpr4')
  engine.toggleAct()
  engine.dir('w') // Undo
  assert.equal(engine.frame().uri, 'jj://honeycomb/kqz1')
  engine.destroy()
})

test('minimal plugin without axes() gets synthesized 3D fallback + createHttpNuPlugin fallback', () => {
  const minimal = {
    id: 'mini',
    title: 'Minimal',
    scheme: 'mini',
    rootUri: 'mini://home',
    flower: (uri) => ({
      centre: { id: 'home', uri, label: 'Mini Root' },
      ring: { e: { id: 'child', uri: 'mini://child', label: 'Child' } },
    }),
  }
  const remote = createHttpNuPlugin({
    id: 'remote-mini',
    title: 'Remote Mini',
    scheme: 'rmini',
    rootUri: 'rmini://home',
    fallback: minimal,
  })
  const engine = createHoneycombEngine({ plugins: [minimal, remote] })
  engine.setTopology('cube')
  assert.equal(engine.frame().cubeDirMap.e.cell.label, 'Child')
  engine.switchPlugin('rmini')
  assert.equal(engine.frame().flowerCentre.label, 'Mini Root')
  engine.destroy()
})

console.log(`\nAll ${passed} Honeycomb SDK tests passed.`)
