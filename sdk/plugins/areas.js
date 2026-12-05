// Honeycomb Reference Plugin 1: Personal Areas (area://)
// Pinned 7-area compass topology, over-six pagination, multi-select Archive/File + Undo,
// and cross-domain portals into jj://, trace://, and agent://.

import { LIMIT, COMPASS, parseUri, cloneJson } from '../core.js'

const KINDS = [
  { key: 'sessions', title: 'Sessions', cell: 'e',  one: 'session' },
  { key: 'tasks',    title: 'Tasks',    cell: 'se', one: 'task' },
  { key: 'windows',  title: 'Windows',  cell: 'sw', one: 'window' },
  { key: 'notes',    title: 'Notes',    cell: 'w',  one: 'note' },
]

export const DEFAULT_AREAS_DATA = {
  host: 'asus',
  limit: 6,
  areas: [
    {
      cell: 'centre', name: 'home', title: 'Home', folder: '~',
      kinds: {
        sessions: [
          { id: 's-home-1', title: 'Weekly triage', sub: '12m ago', status: 'active', detail: 'Reviewing over-six areas and inbox notes' },
          { id: 's-home-2', title: 'Dotfiles sync', sub: '2h ago', status: 'idle', detail: 'Checking host drift across asus and homelab' },
        ],
        tasks: [
          {
            id: 't-home-1', title: 'Archive old scratch', sub: 'open', status: 'open', branch: 'chore/scratch',
            files: [
              { id: 'f-h1', title: 'README.md', sub: '+14 −3', detail: 'Updated navigation table' },
              { id: 'f-h2', title: 'notes.md', sub: '+8 −21', detail: 'Trimmed resolved items' },
            ],
          },
        ],
        windows: [
          { id: 'w-home-1', title: 'Ghostty · ~', sub: 'terminal', detail: 'niri workspace 1 · home' },
        ],
        notes: [
          { id: 'n-home-1', title: 'Rule of six manifesto', sub: 'hub/index', detail: 'No collection navigated by hand passes six' },
        ],
      },
    },
    {
      cell: 'e', name: 'work', title: 'Work', folder: '~/Work',
      kinds: {
        sessions: [
          { id: 's-work-1', title: 'Auth token refresh', sub: '8m ago', status: 'active', detail: 'OAuth rotation edge case in refresh worker' },
          { id: 's-work-2', title: 'Query planner trace', sub: '41m ago', status: 'active', detail: 'Reducing p99 join latency on billing ledger', portalUri: 'trace://prod/trace-9f2a' },
          { id: 's-work-3', title: 'RFC: event schema v3', sub: '3h ago', status: 'idle', detail: 'Drafting backward-compatible payload union' },
          { id: 's-work-4', title: 'Release checklist', sub: '1d ago', status: 'idle', detail: 'Canary rollout verification steps' },
        ],
        tasks: [
          {
            id: 't-work-1', title: 'Fix token race', sub: 'in progress', status: 'active', branch: 'fix/token-race',
            files: [
              { id: 'f-w1', title: 'refresh.ts', sub: '+42 −18', detail: 'Single-flight lock around token exchange' },
              { id: 'f-w2', title: 'refresh.test.ts', sub: '+67 −0', detail: 'Concurrent refresh contention test' },
              { id: 'f-w3', title: 'metrics.ts', sub: '+9 −2', detail: 'Track lock wait histogram' },
            ],
          },
          {
            id: 't-work-2', title: 'Add canary alerts', sub: 'review', status: 'review', branch: 'ops/canary',
            files: [
              { id: 'f-w4', title: 'alerts.yaml', sub: '+31 −4', detail: 'Error budget burn rate rule' },
            ],
          },
        ],
        windows: [
          { id: 'w-work-1', title: 'Helix · api-core', sub: 'editor', detail: 'niri workspace work · e' },
          { id: 'w-work-2', title: 'Prod Traces', sub: '↗ trace://', detail: 'Live latency & saturation telemetry (portal to trace://prod)', portalUri: 'trace://prod' },
        ],
        notes: [
          { id: 'n-work-1', title: 'Q4 architecture notes', sub: 'hub/work', detail: 'Service boundaries and SLA targets' },
        ],
      },
    },
    {
      cell: 'se', name: 'research', title: 'Research', folder: '~/Research',
      kinds: {
        sessions: [
          { id: 's-res-1', title: 'Hex / cube duality', sub: '4m ago', status: 'active', detail: 'Projecting Z^3 along (1,1,1) onto axial hexes' },
          { id: 's-res-2', title: 'IWE graph queries', sub: '5h ago', status: 'idle', detail: 'Transitive backlink pruning experiments' },
          { id: 's-res-3', title: 'Spatial memory paper', sub: '2d ago', status: 'idle', detail: 'Radial constancy vs list scanning speed' },
        ],
        tasks: [
          {
            id: 't-res-1', title: 'Sketch 3-axis rot', sub: 'open', status: 'open', branch: 'exp/rotate',
            files: [
              { id: 'f-r1', title: 'lattice.md', sub: '+54 −6', detail: '120-degree cyclic axis permutation proof' },
            ],
          },
        ],
        windows: [],
        notes: [
          { id: 'n-res-1', title: "Miller's law & 6", sub: 'kb/research', detail: 'Why 6 neighbors fits working memory' },
          { id: 'n-res-2', title: 'Helix select-act', sub: 'kb/research', detail: 'Noun-then-verb modal composition' },
          { id: 'n-res-3', title: 'Isometric cubes', sub: 'kb/research', detail: 'Von Neumann 6-neighborhood occlusion rules' },
        ],
      },
    },
    {
      cell: 'sw', name: 'nix', title: 'Nix', folder: '~/Nix',
      kinds: {
        sessions: [
          { id: 's-nix-1', title: 'Honeycomb nav UX', sub: 'now', status: 'active', detail: 'Approach D dual-topology 2D hex + 3D cube' },
          { id: 's-nix-2', title: 'OpenCode http-nu', sub: '2h ago', status: 'active', detail: 'Datastar SSE panel + ComposerPill bridge' },
          { id: 's-nix-3', title: 'Niri axis binds', sub: '6h ago', status: 'idle', detail: 'Aligning Mod+H/L/Y/U/N/M across workspaces' },
          { id: 's-nix-4', title: 'Flake comb audit', sub: '1d ago', status: 'idle', detail: 'Keeping directory entries within six' },
          { id: 's-nix-5', title: 'Homelab spindle', sub: '2d ago', status: 'idle', detail: 'Nixbot CI runner cache tuning' },
          { id: 's-nix-6', title: 'Tangled knot1 sync', sub: '3d ago', status: 'idle', detail: 'Avoiding concurrent fetch rate limits' },
          { id: 's-nix-7', title: 'Home-activate path', sub: '4d ago', status: 'stale', detail: 'Folder gone · ready to archive' },
          { id: 's-nix-8', title: 'Legacy jj revsets', sub: '6d ago', status: 'stale', detail: 'Delivered on main · ready to archive' },
        ],
        tasks: [
          {
            id: 't-nix-1', title: 'Dual-topology spec', sub: 'active', status: 'active', branch: 'feat/nav-controls',
            portalUri: 'jj://honeycomb/kqz1',
            files: [
              { id: 'f-n1', title: 'default.nix', sub: '+28 −4', detail: 'Policy metadata for 2D/3D duality' },
              { id: 'f-n2', title: 'hub.js', sub: '+95 −32', detail: 'Focus-then-enter + Cube toggle (portal → lsp://)', portalUri: 'lsp://honeycomb/fn:computeViews' },
              { id: 'f-n3', title: 'gui.tsx', sub: '+110 −40', detail: 'OpenCode panel 3D cube projection' },
              { id: 'f-n4', title: 'model.ts', sub: '+64 −12', detail: 'Shared dual-topology state machine' },
            ],
          },
          {
            id: 't-nix-2', title: 'Prune old worktrees', sub: 'ready', status: 'ready', branch: 'chore/prune',
            files: [
              { id: 'f-n5', title: 'honeycomb.nu', sub: '+18 −5', detail: 'Stray change cleanup guard' },
            ],
          },
        ],
        windows: [
          { id: 'w-nix-1', title: 'OpenCode · honeycomb', sub: 'desktop', detail: 'niri workspace nix · sw' },
          { id: 'w-nix-2', title: 'JJ Stack · kqz1', sub: '↗ jj://', detail: 'Jump into Honeycomb JJ commit graph', portalUri: 'jj://honeycomb/kqz1' },
        ],
        notes: [
          { id: 'n-nix-1', title: 'Comb baseline', sub: 'kb/nix', detail: 'Zero debt on honeycomb repo' },
        ],
      },
    },
    {
      cell: 'w', name: 'ai', title: 'AI & agents', folder: '~/AI',
      kinds: {
        sessions: [
          { id: 's-ai-1', title: 'Agent skill router', sub: '25m ago', status: 'active', detail: 'Routing specialized MCP workflows' },
          { id: 's-ai-2', title: 'Eval harness diff', sub: '4h ago', status: 'idle', detail: 'Comparing structured tool traces' },
          { id: 's-ai-3', title: 'Context compaction', sub: '1d ago', status: 'idle', detail: 'Preserving key invariants across handoffs' },
        ],
        tasks: [
          {
            id: 't-ai-1', title: 'MCP flower tool', sub: 'open', status: 'open', branch: 'feat/mcp-flower',
            files: [
              { id: 'f-a1', title: 'mcp.nu', sub: '+36 −9', detail: 'Expose current topology snapshot' },
            ],
          },
        ],
        windows: [
          { id: 'w-ai-1', title: 'Agent Fleet', sub: '↗ agent://', detail: 'Monitor active subagents in agent://fleet', portalUri: 'agent://fleet' },
        ],
        notes: [
          { id: 'n-ai-1', title: 'System One probes', sub: 'kb/ai', detail: 'Fast typed judgments in pipelines' },
        ],
      },
    },
    {
      cell: 'nw', name: 'xr', title: 'XR', folder: '~/XR',
      kinds: {
        sessions: [
          { id: 's-xr-1', title: 'jj-dojo 3D graph', sub: '19m ago', status: 'active', detail: 'Walking commit cubes in spatial view' },
          { id: 's-xr-2', title: 'Hand-ray flower', sub: '1d ago', status: 'idle', detail: 'Six-sector flick selection in VR' },
        ],
        tasks: [
          {
            id: 't-xr-1', title: 'Cube shader edges', sub: 'active', status: 'active', branch: 'feat/cube-edges',
            files: [
              { id: 'f-x1', title: 'voxel.wgsl', sub: '+72 −14', detail: 'Crisp beveled edges on Von Neumann cross' },
              { id: 'f-x2', title: 'camera.rs', sub: '+40 −11', detail: 'Snap camera to (1,1,1) diagonal' },
            ],
          },
        ],
        windows: [
          { id: 'w-xr-1', title: 'Bevy · jj-dojo', sub: 'viewport', detail: 'niri workspace xr · nw' },
        ],
        notes: [
          { id: 'n-xr-1', title: 'Spatial anchors', sub: 'kb/xr', detail: '1+6 horizon prevents 3D occlusion' },
        ],
      },
    },
    {
      cell: 'ne', name: 'life', title: 'Life', folder: '~/Life',
      kinds: {
        sessions: [
          { id: 's-life-1', title: 'Weekend trip plan', sub: '1d ago', status: 'idle', detail: 'Trail map and cabin checklist' },
        ],
        tasks: [],
        windows: [],
        notes: [
          { id: 'n-life-1', title: 'Espresso dial-in', sub: 'kb/personal', detail: '18g in, 38g out in 29s' },
          { id: 'n-life-2', title: 'Reading queue', sub: 'kb/personal', detail: 'Capped strictly at 6 books' },
        ],
      },
    },
  ],
}


function plural(n, one) {
  return `${n} ${one}${n === 1 ? '' : 's'}`
}

function areaOverSix(area, limit = LIMIT) {
  return KINDS.some((k) => k.key !== 'notes' && (area.kinds?.[k.key]?.length ?? 0) > limit)
}

function parseAreaRoute(uri) {
  const { segments } = parseUri(uri)
  // area://root -> depth 0; area://nix -> depth 1; area://nix/sessions -> depth 2; area://nix/sessions/s-nix-1 -> depth 3
  if (!segments.length || segments[0] === 'root') {
    return { depth: 0, area: null, kind: null, item: null }
  }
  return {
    depth: Math.min(segments.length, 3),
    area: segments[0] || null,
    kind: segments[1] || null,
    item: segments[2] || null,
  }
}

export function createAreasPlugin(seed = DEFAULT_AREAS_DATA) {
  const initialSeed = cloneJson(seed?.areas?.length ? seed : DEFAULT_AREAS_DATA)
  let data = cloneJson(initialSeed)

  const resolveState = (uri, page = 1) => {
    const r = parseAreaRoute(uri)
    const limit = data.limit || LIMIT
    const areaIdx = Math.max(0, data.areas.findIndex((a) => a.name === (r.area || 'home')))
    const curArea = r.depth >= 1 ? data.areas.find((a) => a.name === r.area) || data.areas[0] : null
    const curKind = r.depth >= 2 ? KINDS.find((k) => k.key === r.kind) || null : null
    const list = curArea && curKind ? (curArea.kinds?.[curKind.key] ?? []) : []
    const pages = Math.max(1, Math.ceil(list.length / limit))
    const clampedPage = Math.min(Math.max(page || 1, 1), pages)
    const itemIdx = r.depth >= 3 ? list.findIndex((it) => it.id === r.item) : -1
    const curItem = itemIdx >= 0 ? list[itemIdx] : null
    return { r, limit, areaIdx, curArea, curKind, list, pages, page: clampedPage, itemIdx, curItem }
  }

  return {
    id: 'areas',
    title: 'Areas',
    scheme: 'area',
    badge: 'AREA',
    rootUri: 'area://root',
    seatPolicy: { strategy: 'pinned' },

    flower(uri, ctx) {
      const { r, limit, curArea, curKind, list, pages, page, curItem } = resolveState(uri, ctx.page)
      const crumbs = [{ label: 'Areas', uri: 'area://root' }]
      if (curArea) crumbs.push({ label: curArea.title, uri: `area://${curArea.name}` })
      if (curArea && curKind) {
        crumbs.push({
          label: pages > 1 ? `${curKind.title} (${page}/${pages})` : curKind.title,
          uri: `area://${curArea.name}/${curKind.key}`,
          page,
        })
      }
      if (curArea && curKind && curItem) {
        crumbs.push({ label: curItem.title, uri: `area://${curArea.name}/${curKind.key}/${curItem.id}`, page })
      }

      const ring = {}
      let centre
      let pagination

      if (r.depth === 0) {
        const home = data.areas.find((a) => a.cell === 'centre') || data.areas[0]
        centre = {
          id: home.name,
          uri: `area://${home.name}`,
          label: home.title,
          sub: plural(home.kinds.sessions.length, 'session'),
          sub2: home.folder,
          over: areaOverSix(home, limit),
          detail: `${home.title} (${home.folder}) · ${home.kinds.sessions.length} sessions, ${home.kinds.tasks.length} tasks`,
        }
        for (const a of data.areas) {
          if (a.cell === 'centre') continue
          const sc = a.kinds.sessions.length
          const tc = a.kinds.tasks.length
          ring[a.cell] = {
            id: a.name,
            uri: `area://${a.name}`,
            label: a.title,
            sub: plural(sc, 'session'),
            sub2: tc ? plural(tc, 'task') : a.folder,
            over: areaOverSix(a, limit),
            detail: `${a.title} (${a.folder}) · ${plural(sc, 'session')}, ${plural(tc, 'task')}${areaOverSix(a, limit) ? ' · OVER SIX' : ''}`,
          }
        }
      } else if (r.depth === 1 && curArea) {
        const firstNonEmpty = KINDS.find((k) => (curArea.kinds?.[k.key]?.length ?? 0) > 0)
        centre = {
          id: curArea.name,
          uri: firstNonEmpty ? `area://${curArea.name}/${firstNonEmpty.key}` : `area://${curArea.name}`,
          label: curArea.title,
          sub: curArea.folder,
          sub2: areaOverSix(curArea, limit) ? 'over six' : 'within six',
          over: areaOverSix(curArea, limit),
          detail: `${curArea.title} · pick a kind (h/l/y/u/n/m) or toggle 3D Cube to glide across areas`,
        }
        for (const k of KINDS) {
          const klist = curArea.kinds?.[k.key] ?? []
          const n = klist.length
          ring[k.cell] = {
            id: k.key,
            uri: `area://${curArea.name}/${k.key}`,
            label: k.title,
            sub: n ? String(n) : 'empty',
            sub2: n > limit ? `${Math.ceil(n / limit)} pages` : '',
            over: k.key !== 'notes' && n > limit,
            dim: n === 0,
            detail: `${curArea.title} › ${k.title}: ${n} ${k.one}${n === 1 ? '' : 's'}${n > limit ? ' (over six — use j/k to page)' : ''}`,
          }
        }
      } else if (r.depth === 2 && curArea && curKind) {
        const slice = list.slice((page - 1) * limit, page * limit)
        pagination = { page, pages, total: list.length }
        centre = {
          id: curKind.key,
          uri: slice[0] ? (slice[0].portalUri || `area://${curArea.name}/${curKind.key}/${slice[0].id}`) : uri,
          label: curKind.title,
          sub: pages > 1 ? `page ${page}/${pages}` : `${list.length} total`,
          sub2: curArea.title,
          over: curKind.key !== 'notes' && list.length > limit,
          detail: `${curArea.title} › ${curKind.title} · ${list.length} in all${pages > 1 ? ' · j/k pages' : ''}`,
        }
        slice.forEach((it, idx) => {
          const itemUri = it.portalUri && curKind.key === 'windows'
            ? it.portalUri
            : `area://${curArea.name}/${curKind.key}/${it.id}`
          ring[COMPASS[idx]] = {
            id: it.id,
            uri: itemUri,
            label: it.title,
            sub: it.sub || '',
            sub2: it.status === 'stale' ? 'ready to archive' : (it.branch || ''),
            over: it.status === 'stale',
            status: it.status,
            detail: it.detail || it.title,
            meta: { itemId: it.id },
          }
        })
      } else if (r.depth === 3 && curArea && curKind && curItem) {
        const files = curItem.files ?? []
        centre = {
          id: curItem.id,
          uri: curItem.portalUri || uri,
          label: curItem.title,
          sub: curItem.sub || curKind.one,
          sub2: curItem.branch || curArea.title,
          over: curItem.status === 'stale',
          status: curItem.status,
          detail: curItem.detail || curItem.title,
          isLeaf: !curItem.portalUri && files.length === 0,
          meta: { itemId: curItem.id },
        }
        files.slice(0, curItem.portalUri ? limit - 1 : limit).forEach((f, idx) => {
          ring[COMPASS[idx]] = {
            id: f.id,
            uri: f.portalUri || `${uri}/${f.id}`,
            label: f.title,
            sub: f.sub,
            sub2: f.portalUri ? '↗ lsp://' : 'changed file',
            detail: `${f.title} (${f.sub}) · ${f.detail}`,
            isLeaf: !f.portalUri,
          }
        })
        if (curItem.portalUri) {
          ring.ne = {
            id: 'portal-jj',
            uri: curItem.portalUri,
            label: 'JJ Stack',
            sub: curItem.branch || 'commit DAG',
            sub2: 'cross-domain portal',
            detail: `Step across portal into ${curItem.portalUri} (press o to return here)`,
          }
        }
      } else {
        centre = { id: 'root', uri: 'area://root', label: 'Areas', sub: 'home' }
      }

      return { centre, ring, pagination, crumbs }
    },

    axes(uri, ctx) {
      const { r, limit, curArea, curKind, list, pages, page, itemIdx, curItem } = resolveState(uri, ctx.page)
      const aObj = curArea || data.areas[0]
      const aIdx = Math.max(0, data.areas.findIndex((a) => a.name === aObj.name))

      const x = { name: 'Lateral', short: 'LAT', plusLabel: 'Next', minusLabel: 'Prev', plus: null, minus: null }
      const y = { name: 'Stack',   short: 'STK', plusLabel: 'Up',   minusLabel: 'Down', plus: null, minus: null }
      const z = { name: 'Depth',   short: 'DEP', plusLabel: 'In',   minusLabel: 'Out',  plus: null, minus: null }

      if (r.depth <= 1) {
        const prevA = data.areas[(aIdx - 1 + data.areas.length) % data.areas.length]
        const nextA = data.areas[(aIdx + 1) % data.areas.length]
        x.minus = { label: prevA.title, sub: 'prev area', over: areaOverSix(prevA, limit), uri: `area://${prevA.name}` }
        x.plus = { label: nextA.title, sub: 'next area', over: areaOverSix(nextA, limit), uri: `area://${nextA.name}` }

        if (r.depth === 1) {
          z.minus = { label: 'All Areas', sub: 'parent root', uri: 'area://root' }
        }
        const firstK = KINDS.find((k) => (aObj.kinds?.[k.key]?.length ?? 0) > 0)
        if (firstK) {
          z.plus = {
            label: firstK.title,
            sub: `${aObj.kinds[firstK.key].length} items`,
            over: firstK.key !== 'notes' && aObj.kinds[firstK.key].length > limit,
            uri: `area://${aObj.name}/${firstK.key}`,
          }
        }
        const overAreas = data.areas.filter((a) => areaOverSix(a, limit))
        if (overAreas.length && !areaOverSix(aObj, limit)) {
          y.minus = { label: overAreas[0].title, sub: 'over six!', over: true, uri: `area://${overAreas[0].name}` }
        }
        if (aObj.name !== 'home') {
          y.plus = { label: 'Home', sub: 'top anchor', uri: 'area://home' }
        }
      } else if (r.depth === 2 && curKind) {
        const availKinds = KINDS.filter((k) => (aObj.kinds?.[k.key]?.length ?? 0) > 0)
        const ki = Math.max(0, availKinds.findIndex((k) => k.key === curKind.key))
        if (availKinds.length > 1) {
          const prevK = availKinds[(ki - 1 + availKinds.length) % availKinds.length]
          const nextK = availKinds[(ki + 1) % availKinds.length]
          x.minus = { label: prevK.title, sub: `${aObj.kinds[prevK.key].length} · prev`, over: prevK.key !== 'notes' && aObj.kinds[prevK.key].length > limit, uri: `area://${aObj.name}/${prevK.key}` }
          x.plus = { label: nextK.title, sub: `${aObj.kinds[nextK.key].length} · next`, over: nextK.key !== 'notes' && aObj.kinds[nextK.key].length > limit, uri: `area://${aObj.name}/${nextK.key}` }
        }
        if (page > 1) y.plus = { label: `Page ${page - 1}/${pages}`, sub: 'prev six', uri, page: page - 1 }
        if (page < pages) y.minus = { label: `Page ${page + 1}/${pages}`, sub: 'next six', over: true, uri, page: page + 1 }
        z.minus = { label: aObj.title, sub: 'parent area', uri: `area://${aObj.name}` }
        const firstOnPage = list[(page - 1) * limit]
        if (firstOnPage) {
          z.plus = { label: firstOnPage.title, sub: 'enter item', uri: `area://${aObj.name}/${curKind.key}/${firstOnPage.id}`, page }
        }
      } else if (r.depth === 3 && curKind && curItem) {
        if (list.length > 1) {
          const prevIdx = (itemIdx - 1 + list.length) % list.length
          const nextIdx = (itemIdx + 1) % list.length
          const prevIt = list[prevIdx]
          const nextIt = list[nextIdx]
          x.minus = { label: prevIt.title, sub: `prev ${curKind.one}`, uri: `area://${aObj.name}/${curKind.key}/${prevIt.id}`, page: Math.floor(prevIdx / limit) + 1 }
          x.plus = { label: nextIt.title, sub: `next ${curKind.one}`, uri: `area://${aObj.name}/${curKind.key}/${nextIt.id}`, page: Math.floor(nextIdx / limit) + 1 }
        }
        if (itemIdx > 0) {
          y.plus = { label: list[0].title, sub: 'most recent', uri: `area://${aObj.name}/${curKind.key}/${list[0].id}`, page: 1 }
        }
        if (itemIdx < list.length - 1) {
          const oldIt = list[list.length - 1]
          y.minus = { label: oldIt.title, sub: 'oldest', over: oldIt.status === 'stale', uri: `area://${aObj.name}/${curKind.key}/${oldIt.id}`, page: pages }
        }
        z.minus = { label: curKind.title, sub: 'parent list', uri: `area://${aObj.name}/${curKind.key}`, page }
        z.plus = curItem.portalUri
          ? { label: 'JJ Stack', sub: '↗ jj:// portal', uri: curItem.portalUri, portalScheme: 'jj' }
          : { label: 'Actions', sub: 'verb ring', openAct: true }
      }

      const anchor = this.flower(uri, ctx).centre
      return { anchor, x, y, z }
    },

    verbs(_targets, uri, ctx) {
      const r = parseAreaRoute(uri)
      const canEdit = r.depth >= 2
      return [
        { seat: 'e',  id: 'open',    label: 'Open',     sub: 'primary',   tone: 'primary' },
        { seat: 'se', id: 'file',    label: 'File in…', sub: 'next area', tone: 'normal', disabled: !canEdit },
        { seat: 'sw', id: 'archive', label: 'Archive',  sub: 'remove',    tone: 'danger', disabled: !canEdit },
        { seat: 'w',  id: 'undo',    label: 'Undo',     sub: 'last edit', tone: 'normal', disabled: !ctx.canUndo },
        { seat: 'nw', id: 'inspect', label: 'Inspect',  sub: 'metadata',  tone: 'normal' },
        { seat: 'ne', id: 'copy',    label: 'Copy URI', sub: 'address',   tone: 'normal' },
      ]
    },

    execute(verbId, targets, uri, ctx) {
      const r = parseAreaRoute(uri)
      const limit = data.limit || LIMIT
      if (verbId === 'open') {
        return { message: `Opened ${targets.map((t) => t.label).join(', ')}` }
      }
      if ((verbId === 'archive' || verbId === 'file') && r.depth >= 2 && r.area && r.kind) {
        const ids = new Set(targets.map((t) => t.meta?.itemId || t.id).filter(Boolean))
        const aIdx = data.areas.findIndex((a) => a.name === r.area)
        const src = data.areas[aIdx]
        const list = src?.kinds?.[r.kind]
        const matched = list ? list.filter((it) => ids.has(it.id)) : []
        if (!list || !matched.length) {
          return { message: `Focus or multi-select (v) an item to ${verbId}` }
        }
        const snapshot = cloneJson(data)
        if (verbId === 'archive') {
          src.kinds[r.kind] = list.filter((it) => !ids.has(it.id))
          const rem = src.kinds[r.kind].length
          const maxPage = Math.max(1, Math.ceil(rem / limit))
          const nowClean = rem <= limit ? ` · ${src.title} ${r.kind} now ${rem}/${limit} ✓` : ` · ${rem}/${limit}`
          return {
            message: `Archived ${matched.length} item${matched.length === 1 ? '' : 's'}${nowClean}`,
            navigateTo: r.depth === 3 ? `area://${r.area}/${r.kind}` : uri,
            page: Math.min(ctx.page, maxPage),
            undoLabel: `Archive ${matched.length}`,
            undo: () => { data = snapshot },
          }
        }
        const dst = data.areas[(aIdx + 1) % data.areas.length]
        src.kinds[r.kind] = list.filter((it) => !ids.has(it.id))
        dst.kinds[r.kind] = [...matched, ...(dst.kinds[r.kind] ?? [])]
        const rem = src.kinds[r.kind].length
        const maxPage = Math.max(1, Math.ceil(rem / limit))
        return {
          message: `Filed ${matched.length} item${matched.length === 1 ? '' : 's'} → ${dst.title}`,
          navigateTo: r.depth === 3 ? `area://${r.area}/${r.kind}` : uri,
          page: Math.min(ctx.page, maxPage),
          undoLabel: `File into ${dst.title}`,
          undo: () => { data = snapshot },
        }
      }
      return { message: `Executed ${verbId}` }
    },

    census() {
      const limit = data.limit || LIMIT
      const out = []
      for (const a of data.areas) {
        for (const k of KINDS) {
          if (k.key === 'notes') continue
          const count = a.kinds?.[k.key]?.length ?? 0
          out.push({ collection: `${a.name}/${k.key}`, count, limit, over: count > limit })
        }
      }
      return out
    },

    reset() {
      data = cloneJson(initialSeed)
    },
  }
}
