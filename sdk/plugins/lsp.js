// Honeycomb Reference Plugin 3: Codebase & Call Graph (lsp://)
// Demonstrates PINNED semantic facets (Definition / Callers / Callees / Types / Tests / Blame)
// so muscle memory never shifts across symbols, plus cyclic graph navigation where `o` unwinds
// history while `-Z` climbs to the structural module parent.

import { LIMIT, COMPASS, parseUri } from '../core.js'

const SYMBOLS = [
  {
    id: 'fn:computeViews',
    name: 'computeViews',
    module: 'mod:sdk',
    sig: '(state: EngineState) => RenderFrame',
    file: 'sdk/engine.js:142',
    detail: 'Projects active plugin FlowerView + 3D AxisFrame from a single URI state',
    callers: ['fn:renderStage', 'fn:handleDirection'],
    callees: ['fn:axisRolesFor', 'fn:renderStage'], // intentional cycle for testing history vs -Z
    types: ['RenderFrame', 'AxisFrame', 'FlowerView'],
    tests: ['test:portal-roundtrip', 'test:freeze-buffer'],
    blame: { commit: 'kqz1', author: 'schlich', portalUri: 'jj://honeycomb/kqz1' },
    tracePortal: 'trace://prod/trace-9f2a/span-render',
  },
  {
    id: 'fn:renderStage',
    name: 'renderStage',
    module: 'mod:sdk',
    sig: '(frame: RenderFrame) => SVGTemplate',
    file: 'sdk/rocket.js:218',
    detail: 'Renders 2D pointy-top hex flower or 3D cube-edges overlay with 6 labeled faces',
    callers: ['fn:computeViews'],
    callees: ['fn:cubeFaces', 'fn:computeViews'],
    types: ['RenderFrame', 'CubeNode'],
    tests: ['test:cube-faces-6'],
    blame: { commit: 'mpr4', author: 'schlich', portalUri: 'jj://honeycomb/mpr4' },
    tracePortal: 'trace://prod/trace-9f2a/span-render',
  },
  {
    id: 'fn:axisRolesFor',
    name: 'axisRolesFor',
    module: 'mod:core',
    sig: '(rotation: 0 | 1 | 2) => Record<Axis, Axis>',
    file: 'sdk/core.js:84',
    detail: '120-degree cyclic permutation of (x, y, z) axes matching nix/default.nix rotate',
    callers: ['fn:computeViews'],
    callees: [],
    types: ['Axis', 'Compass'],
    tests: ['test:rotate-3-identity'],
    blame: { commit: 'bvn2', author: 'schlich', portalUri: 'jj://honeycomb/bvn2' },
  },
  {
    id: 'fn:cubeFaces',
    name: 'cubeFaces',
    module: 'mod:core',
    sig: '(cx, cy, cz, half, yaw, pitch) => CubeGeom',
    file: 'sdk/core.js:165',
    detail: 'Projects unit cube along (1, 1, 1) diagonal with front/back edges & 6 face centres',
    callers: ['fn:renderStage'],
    callees: ['fn:project3D'],
    types: ['CubeGeom', 'Point3D'],
    tests: ['test:cube-symmetry'],
    blame: { commit: 'mpr4', author: 'schlich', portalUri: 'jj://honeycomb/mpr4' },
  },
  {
    id: 'fn:handleDirection',
    name: 'handleDirection',
    module: 'mod:sdk',
    sig: '(dir: Compass) => void',
    file: 'sdk/engine.js:310',
    detail: 'Routes h/l/y/u/n/m across NORMAL, SELECT, ACT, and 3D Cube axis glides',
    callers: [],
    callees: ['fn:computeViews'],
    types: ['Compass', 'Mode'],
    tests: ['test:act-verb-ring'],
    blame: { commit: 'twx9', author: 'schlich', portalUri: 'jj://honeycomb/twx9' },
  },
  {
    id: 'fn:project3D',
    name: 'project3D',
    module: 'mod:core',
    sig: '(x, y, z, yaw, pitch) => Point3D',
    file: 'sdk/core.js:140',
    detail: 'Canonical (1, 1, 1) isometric transform with optional yaw/pitch orbit',
    callers: ['fn:cubeFaces'],
    callees: [],
    types: ['Point3D'],
    tests: ['test:iso-basis'],
    blame: { commit: 'bvn2', author: 'schlich', portalUri: 'jj://honeycomb/bvn2' },
  },
]

const MODULES = [
  { id: 'mod:sdk',  title: 'sdk/engine', sub: 'runtime',  detail: 'Engine, modal state, portals, Rocket shell' },
  { id: 'mod:core', title: 'sdk/core',   sub: 'geometry', detail: 'Hex axial coords, 3D cube projection, rotation' },
]

export function createLspPlugin() {
  let activeNote = ''

  const findSym = (id) => SYMBOLS.find((s) => s.id === id) || SYMBOLS[0]
  const findMod = (id) => MODULES.find((m) => m.id === id) || MODULES[0]

  const parseLsp = (uri) => {
    const { segments } = parseUri(uri)
    // lsp://honeycomb/fn:computeViews
    // lsp://honeycomb/fn:computeViews/callers
    // lsp://honeycomb/mod:sdk
    return {
      repo: segments[0] || 'honeycomb',
      node: segments[1] || 'fn:computeViews',
      facet: segments[2] || null,
    }
  }

  return {
    id: 'lsp',
    title: 'LSP Graph',
    scheme: 'lsp',
    badge: 'LSP',
    rootUri: 'lsp://honeycomb/fn:computeViews',
    seatPolicy: { strategy: 'pinned' },

    flower(uri) {
      const { repo, node, facet } = parseLsp(uri)
      const crumbs = [{ label: `lsp:${repo}`, uri: `lsp://${repo}/mod:sdk` }]

      // Module view (structural parent of symbols)
      if (node.startsWith('mod:')) {
        const mod = findMod(node)
        const syms = SYMBOLS.filter((s) => s.module === mod.id)
        crumbs.push({ label: mod.title, uri: `lsp://${repo}/${mod.id}` })
        const ring = {}
        syms.slice(0, LIMIT).forEach((s, idx) => {
          ring[COMPASS[idx]] = {
            id: s.id,
            uri: `lsp://${repo}/${s.id}`,
            label: s.name,
            sub: s.file,
            detail: `${s.sig} · ${s.detail}`,
          }
        })
        return {
          centre: {
            id: mod.id,
            uri: syms[0] ? `lsp://${repo}/${syms[0].id}` : uri,
            label: mod.title,
            sub: `${syms.length} symbols`,
            sub2: mod.sub,
            detail: mod.detail,
          },
          ring,
          crumbs,
        }
      }

      const sym = findSym(node)
      const mod = findMod(sym.module)
      crumbs.push({ label: mod.title, uri: `lsp://${repo}/${mod.id}` })
      crumbs.push({ label: sym.name, uri: `lsp://${repo}/${sym.id}` })

      // Facet sub-view (callers / callees / types / tests)
      if (facet) {
        crumbs.push({ label: facet, uri: `lsp://${repo}/${sym.id}/${facet}` })
        const ring = {}
        if (facet === 'callers' || facet === 'callees') {
          const refs = sym[facet].map((id) => findSym(id))
          refs.slice(0, LIMIT).forEach((s, idx) => {
            ring[COMPASS[idx]] = {
              id: s.id,
              uri: `lsp://${repo}/${s.id}`,
              label: s.name,
              sub: s.file,
              detail: `${facet === 'callers' ? 'Calls' : 'Called by'} ${sym.name}: ${s.detail}`,
            }
          })
          return {
            centre: {
              id: `${sym.id}:${facet}`,
              uri: refs[0] ? `lsp://${repo}/${refs[0].id}` : uri,
              label: `${sym.name} · ${facet}`,
              sub: `${refs.length} refs`,
              sub2: 'cycle-safe (o back)',
              detail: `Step into any ${facet.slice(0, -1)}; press o to unwind history even across cycles`,
            },
            ring,
            crumbs,
          }
        }
        const list = facet === 'types' ? sym.types : sym.tests
        list.slice(0, LIMIT).forEach((item, idx) => {
          ring[COMPASS[idx]] = {
            id: item,
            uri: `${uri}/${item}`,
            label: item,
            sub: facet === 'types' ? 'type' : 'passing ✓',
            status: facet === 'tests' ? 'ready' : undefined,
            isLeaf: true,
            detail: `${sym.name} ${facet}: ${item}`,
          }
        })
        return {
          centre: {
            id: `${sym.id}:${facet}`,
            uri,
            label: `${sym.name} · ${facet}`,
            sub: `${list.length} items`,
            isLeaf: true,
            detail: `${facet} for ${sym.name} (${sym.sig})`,
          },
          ring,
          crumbs,
        }
      }

      // Symbol view: 6 PINNED semantic facets (always same key for every symbol!)
      const ring = {
        e: {
          id: 'def',
          uri: sym.tracePortal || `lsp://${repo}/${sym.id}/types`,
          label: 'Definition',
          sub: sym.file,
          sub2: sym.tracePortal ? '↗ trace://' : 'source',
          detail: `${sym.sig} @ ${sym.file}${sym.tracePortal ? ' (enter to jump to live trace span)' : ''}`,
        },
        se: {
          id: 'callers',
          uri: `lsp://${repo}/${sym.id}/callers`,
          label: 'Callers',
          sub: `${sym.callers.length} refs`,
          dim: sym.callers.length === 0,
          detail: sym.callers.length ? `Called by: ${sym.callers.join(', ')}` : 'No callers',
        },
        sw: {
          id: 'callees',
          uri: `lsp://${repo}/${sym.id}/callees`,
          label: 'Callees',
          sub: `${sym.callees.length} refs`,
          dim: sym.callees.length === 0,
          detail: sym.callees.length ? `Calls: ${sym.callees.join(', ')}` : 'Leaf function',
        },
        w: {
          id: 'types',
          uri: `lsp://${repo}/${sym.id}/types`,
          label: 'Types',
          sub: `${sym.types.length} defs`,
          detail: `Types: ${sym.types.join(', ')}`,
        },
        nw: {
          id: 'tests',
          uri: `lsp://${repo}/${sym.id}/tests`,
          label: 'Tests',
          sub: `${sym.tests.length} pass`,
          status: 'ready',
          detail: `Tests: ${sym.tests.join(', ')}`,
        },
        ne: {
          id: 'blame',
          uri: sym.blame.portalUri,
          label: 'Blame',
          sub: `${sym.blame.commit} · ${sym.blame.author}`,
          sub2: '↗ jj://',
          detail: `Last touched in ${sym.blame.commit} — enter to jump to JJ commit DAG`,
        },
      }

      return {
        centre: {
          id: sym.id,
          uri: sym.callees[0] ? `lsp://${repo}/${sym.callees[0]}` : uri,
          label: sym.name,
          sub: sym.file,
          sub2: activeNote || '6 pinned facets',
          detail: `${sym.sig} · ${sym.detail}`,
        },
        ring,
        crumbs,
      }
    },

    axes(uri) {
      const { repo, node } = parseLsp(uri)
      if (node.startsWith('mod:')) {
        const mIdx = Math.max(0, MODULES.findIndex((m) => m.id === node))
        const mod = MODULES[mIdx]
        const other = MODULES[(mIdx + 1) % MODULES.length]
        const firstSym = SYMBOLS.find((s) => s.module === mod.id) || SYMBOLS[0]
        return {
          anchor: this.flower(uri).centre,
          x: {
            name: 'Modules', short: 'MOD', plusLabel: 'Next', minusLabel: 'Prev',
            plus: { label: other.title, sub: other.sub, uri: `lsp://${repo}/${other.id}` },
            minus: { label: other.title, sub: other.sub, uri: `lsp://${repo}/${other.id}` },
          },
          y: { name: 'Callers', short: 'CAL', plusLabel: 'Caller', minusLabel: 'Callee', plus: null, minus: null },
          z: {
            name: 'Depth', short: 'DEP', plusLabel: 'Symbol', minusLabel: 'Out',
            plus: { label: firstSym.name, sub: firstSym.file, uri: `lsp://${repo}/${firstSym.id}` },
            minus: null,
          },
        }
      }

      const idx = Math.max(0, SYMBOLS.findIndex((s) => s.id === node))
      const sym = SYMBOLS[idx]
      const prevSym = SYMBOLS[(idx - 1 + SYMBOLS.length) % SYMBOLS.length]
      const nextSym = SYMBOLS[(idx + 1) % SYMBOLS.length]
      const caller = sym.callers[0] ? findSym(sym.callers[0]) : null
      const callee = sym.callees[0] ? findSym(sym.callees[0]) : null
      const mod = findMod(sym.module)

      return {
        anchor: this.flower(uri).centre,
        x: {
          name: 'Symbols',
          short: 'SYM',
          plusLabel: 'Next',
          minusLabel: 'Prev',
          minus: { label: prevSym.name, sub: prevSym.file, uri: `lsp://${repo}/${prevSym.id}` },
          plus: { label: nextSym.name, sub: nextSym.file, uri: `lsp://${repo}/${nextSym.id}` },
        },
        y: {
          name: 'Call Graph',
          short: 'CAL',
          plusLabel: 'Caller',
          minusLabel: 'Callee',
          plus: caller ? { label: caller.name, sub: 'caller', uri: `lsp://${repo}/${caller.id}` } : null,
          minus: callee ? { label: callee.name, sub: 'callee', uri: `lsp://${repo}/${callee.id}` } : null,
        },
        z: {
          name: 'Module',
          short: 'MOD',
          plusLabel: 'Blame/JJ',
          minusLabel: 'Module',
          minus: { label: mod.title, sub: 'structural parent', uri: `lsp://${repo}/${mod.id}` },
          plus: sym.tracePortal
            ? { label: 'Live Span', sub: '↗ trace://', uri: sym.tracePortal, portalScheme: 'trace' }
            : { label: `jj:${sym.blame.commit}`, sub: '↗ jj://', uri: sym.blame.portalUri, portalScheme: 'jj' },
        },
      }
    },

    verbs(_targets, _uri, ctx) {
      return [
        { seat: 'e',  id: 'open',     label: 'Open Def',  sub: 'in editor', tone: 'primary' },
        { seat: 'se', id: 'run-test', label: 'Run Tests', sub: 'unit suite', tone: 'normal' },
        { seat: 'sw', id: 'rename',   label: 'Rename',    sub: 'LSP refac', tone: 'normal' },
        { seat: 'w',  id: 'undo',     label: 'Undo',      sub: 'revert',    tone: 'normal', disabled: !ctx.canUndo },
        { seat: 'nw', id: 'inspect',  label: 'Hover Sig', sub: 'type info', tone: 'normal' },
        { seat: 'ne', id: 'copy',     label: 'Copy URI',  sub: 'lsp://',    tone: 'normal' },
      ]
    },

    execute(verbId, targets) {
      const target = targets[0]?.label || 'symbol'
      if (verbId === 'run-test') {
        const prev = activeNote
        activeNote = 'tests passed ✓'
        return {
          message: `Ran tests for ${target} — all passing ✓`,
          undoLabel: 'Clear test status',
          undo: () => { activeNote = prev },
        }
      }
      if (verbId === 'rename') {
        return { message: `LSP prepareRename ready for ${target}` }
      }
      return { message: `LSP ${verbId} → ${target}` }
    },

    census() {
      return [
        { collection: 'lsp/facets', count: 6, limit: LIMIT, over: false },
        { collection: 'lsp/symbols', count: SYMBOLS.length, limit: LIMIT, over: SYMBOLS.length > LIMIT },
      ]
    },

    reset() {
      activeNote = ''
    },
  }
}
