// Honeycomb Reference Plugin 5: Multi-Agent Orchestration (agent://)
// ≤6 concurrent agent threads with peripheral status halos (active / waiting / error / idle),
// 3D axes (X=Threads, Y=Turns, Z=Supervision Depth), and batch multi-select Approve/Pause/Cancel.

import { LIMIT, COMPASS, parseUri, cloneJson } from '../core.js'

const SEED_THREADS = [
  {
    id: 't-triage',
    title: 'Incident triage',
    model: 'sonnet',
    status: 'waiting',
    sub: 'needs approval',
    detail: 'Waiting for approval to scale billing-pg connection pool from 64 → 96',
    portalUri: 'trace://prod/trace-9f2a',
    turns: [
      { id: 'turn-3', title: 'Turn 3 · Patch', sub: 'waiting', status: 'waiting', detail: 'Proposed Helm pool increase + canary alert rule' },
      { id: 'turn-2', title: 'Turn 2 · Query', sub: 'done',    status: 'ready',   detail: 'Correlated 503 burst with invoices_pkey lock wait' },
      { id: 'turn-1', title: 'Turn 1 · Scan',  sub: 'done',    status: 'ready',   detail: 'Pulled last 15m traces from prod cluster' },
    ],
  },
  {
    id: 't-sdk',
    title: 'Plugin SDK tests',
    model: 'opus',
    status: 'active',
    sub: 'running · 4/5',
    detail: 'Writing unit + CDP integration tests for HoneycombEngine & 5 plugins',
    portalUri: 'jj://honeycomb/kqz1',
    turns: [
      { id: 'turn-2', title: 'Turn 2 · CDP',  sub: 'active', status: 'active', detail: 'Verifying 3D cube face labels across viewports' },
      { id: 'turn-1', title: 'Turn 1 · Core', sub: 'done',   status: 'ready',  detail: 'Verified project/lift/rotate parity with nix/default.nix' },
    ],
  },
  {
    id: 't-nix',
    title: 'Flake lock sync',
    model: 'haiku',
    status: 'error',
    over: true,
    sub: 'hash mismatch',
    detail: 'Failed verifying sha256 on nixpkgs overlay — ready to retry',
    turns: [
      { id: 'turn-1', title: 'Turn 1 · Fetch', sub: 'error', status: 'error', over: true, detail: 'Expected sha256-9kL... got sha256-3xM...' },
    ],
  },
  {
    id: 't-docs',
    title: 'SDK README',
    model: 'sonnet',
    status: 'waiting',
    sub: 'needs approval',
    detail: 'Drafted sdk/README.md with http-nu plugin contract & portal examples',
    turns: [
      { id: 'turn-1', title: 'Turn 1 · Draft', sub: 'waiting', status: 'waiting', detail: 'Ready to write sdk/README.md' },
    ],
  },
  {
    id: 't-census',
    title: 'Rule-of-6 audit',
    model: 'haiku',
    status: 'ready',
    sub: 'clean 6/6 ✓',
    detail: 'Verified every directory in honeycomb satisfies census limit ≤ 6',
    turns: [
      { id: 'turn-1', title: 'Turn 1 · Check', sub: 'done', status: 'ready', detail: 'root=6/6, sdk=6/6, sdk/plugins=5/6' },
    ],
  },
]


export function createAgentsPlugin() {
  let threads = cloneJson(SEED_THREADS)

  const parseAgent = (uri) => {
    const { segments } = parseUri(uri)
    // agent://fleet -> fleet hub
    // agent://fleet/t-triage -> thread turns
    // agent://fleet/t-triage/turn-3 -> turn detail
    return {
      fleet: segments[0] || 'fleet',
      threadId: segments[1] || null,
      turnId: segments[2] || null,
    }
  }

  return {
    id: 'agents',
    title: 'Agents',
    scheme: 'agent',
    badge: 'AGT',
    rootUri: 'agent://fleet',
    seatPolicy: { strategy: 'pinned' },

    flower(uri) {
      const { fleet, threadId, turnId } = parseAgent(uri)
      const crumbs = [{ label: `agent:${fleet}`, uri: `agent://${fleet}` }]

      if (!threadId) {
        const waiting = threads.filter((t) => t.status === 'waiting').length
        const active = threads.filter((t) => t.status === 'active').length
        const errors = threads.filter((t) => t.status === 'error').length
        const ring = {}
        threads.slice(0, LIMIT).forEach((th, idx) => {
          ring[COMPASS[idx]] = {
            id: th.id,
            uri: `agent://${fleet}/${th.id}`,
            label: th.title,
            sub: th.sub,
            sub2: th.model,
            over: !!th.over || th.status === 'error',
            status: th.status,
            detail: th.detail,
            meta: { threadId: th.id },
          }
        })
        return {
          centre: {
            id: fleet,
            uri: threads[0] ? `agent://${fleet}/${threads[0].id}` : uri,
            label: 'Agent Fleet',
            sub: `${active} run · ${waiting} wait`,
            sub2: errors ? `${errors} error` : `${threads.length}/6 threads`,
            over: errors > 0,
            status: errors > 0 ? 'error' : (waiting > 0 ? 'waiting' : 'active'),
            detail: 'Press v to multi-select waiting threads, then Space → Approve in one batch!',
          },
          ring,
          crumbs,
        }
      }

      const th = threads.find((t) => t.id === threadId) || threads[0]
      crumbs.push({ label: th.title, uri: `agent://${fleet}/${th.id}` })

      if (turnId) {
        const turn = th.turns.find((x) => x.id === turnId) || th.turns[0]
        crumbs.push({ label: turn.title, uri: `agent://${fleet}/${th.id}/${turn.id}` })
        const ring = {}
        if (th.portalUri) {
          ring.e = {
            id: 'portal-ctx',
            uri: th.portalUri,
            label: 'Open Context',
            sub: th.portalUri.split('://')[0] + '://',
            detail: `Portal into linked context ${th.portalUri}`,
          }
        }
        ring.w = {
          id: 'back-thread',
          uri: `agent://${fleet}/${th.id}`,
          label: th.title,
          sub: 'all turns',
          detail: `Back to ${th.title}`,
        }
        return {
          centre: {
            id: turn.id,
            uri,
            label: turn.title,
            sub: turn.sub,
            sub2: th.model,
            over: turn.over,
            status: turn.status,
            detail: turn.detail,
            isLeaf: true,
            meta: { threadId: th.id },
          },
          ring,
          crumbs,
        }
      }

      const ring = {}
      th.turns.slice(0, 5).forEach((turn, idx) => {
        ring[COMPASS[idx]] = {
          id: turn.id,
          uri: `agent://${fleet}/${th.id}/${turn.id}`,
          label: turn.title,
          sub: turn.sub,
          over: turn.over,
          status: turn.status,
          detail: turn.detail,
          meta: { threadId: th.id },
        }
      })
      if (th.portalUri) {
        const pScheme = th.portalUri.split('://')[0]
        ring.ne = {
          id: 'thread-portal',
          uri: th.portalUri,
          label: pScheme === 'trace' ? 'Prod Trace' : 'JJ Stack',
          sub: `↗ ${pScheme}://`,
          detail: `Jump from agent thread to ${th.portalUri}`,
        }
      }

      return {
        centre: {
          id: th.id,
          uri: th.turns[0] ? `agent://${fleet}/${th.id}/${th.turns[0].id}` : uri,
          label: th.title,
          sub: th.sub,
          sub2: th.model,
          over: th.over || th.status === 'error',
          status: th.status,
          detail: th.detail,
          meta: { threadId: th.id },
        },
        ring,
        crumbs,
      }
    },

    axes(uri) {
      const { fleet, threadId, turnId } = parseAgent(uri)
      const tIdx = Math.max(0, threads.findIndex((t) => t.id === threadId))
      const th = threads[tIdx] || threads[0]
      const prevTh = threads[(tIdx - 1 + threads.length) % threads.length]
      const nextTh = threads[(tIdx + 1) % threads.length]
      const curTurnIdx = turnId ? th.turns.findIndex((x) => x.id === turnId) : 0
      const newerTurn = curTurnIdx > 0 ? th.turns[curTurnIdx - 1] : null
      const olderTurn = curTurnIdx < th.turns.length - 1 ? th.turns[curTurnIdx + 1] : null

      return {
        anchor: this.flower(uri).centre,
        x: {
          name: 'Threads',
          short: 'THR',
          plusLabel: 'Next',
          minusLabel: 'Prev',
          minus: prevTh.id !== th.id ? { label: prevTh.title, sub: prevTh.sub, uri: `agent://${fleet}/${prevTh.id}`, over: prevTh.over } : null,
          plus: nextTh.id !== th.id ? { label: nextTh.title, sub: nextTh.sub, uri: `agent://${fleet}/${nextTh.id}`, over: nextTh.over } : null,
        },
        y: {
          name: 'Turns',
          short: 'TRN',
          plusLabel: 'Newer',
          minusLabel: 'Older',
          plus: threadId && newerTurn ? { label: newerTurn.title, sub: newerTurn.sub, uri: `agent://${fleet}/${th.id}/${newerTurn.id}` } : null,
          minus: threadId && olderTurn ? { label: olderTurn.title, sub: olderTurn.sub, uri: `agent://${fleet}/${th.id}/${olderTurn.id}` } : null,
        },
        z: {
          name: 'Supervision',
          short: 'SUP',
          plusLabel: 'Drill In',
          minusLabel: 'Fleet',
          minus: turnId
            ? { label: th.title, sub: 'thread', uri: `agent://${fleet}/${th.id}` }
            : (threadId ? { label: 'Agent Fleet', sub: 'all threads', uri: `agent://${fleet}` } : null),
          plus: turnId
            ? (th.portalUri
              ? { label: 'Linked Work', sub: `↗ ${th.portalUri.split('://')[0]}://`, uri: th.portalUri }
              : { label: 'Actions', sub: 'verb ring', openAct: true })
            : (threadId
              ? { label: th.turns[0].title, sub: th.turns[0].sub, uri: `agent://${fleet}/${th.id}/${th.turns[0].id}` }
              : { label: th.title, sub: th.sub, uri: `agent://${fleet}/${th.id}`, over: th.over }),
        },
      }
    },

    verbs(_targets, _uri, ctx) {
      return [
        { seat: 'e',  id: 'approve', label: 'Approve', sub: 'grant tool', tone: 'primary' },
        { seat: 'se', id: 'pause',   label: 'Pause',   sub: 'hold turn',  tone: 'normal' },
        { seat: 'sw', id: 'cancel',  label: 'Cancel',  sub: 'stop agent', tone: 'danger' },
        { seat: 'w',  id: 'undo',    label: 'Undo',    sub: 'revert',     tone: 'normal', disabled: !ctx.canUndo },
        { seat: 'nw', id: 'inspect', label: 'Inspect', sub: 'trace log',  tone: 'normal' },
        { seat: 'ne', id: 'retry',   label: 'Retry',   sub: 're-run',     tone: 'normal' },
      ]
    },

    execute(verbId, targets, uri) {
      const { threadId } = parseAgent(uri)
      const ids = new Set(targets.map((t) => t.meta?.threadId || t.id).filter(Boolean))
      if (threadId) ids.add(threadId)
      const matched = threads.filter((t) => ids.has(t.id))
      if (!matched.length) return { message: `Focus or multi-select (v) threads to ${verbId}` }

      const snapshot = cloneJson(threads)
      if (verbId === 'approve') {
        for (const t of matched) {
          t.status = 'active'
          t.over = false
          t.sub = 'approved · running'
        }
        return {
          message: `Approved ${matched.length} agent thread${matched.length === 1 ? '' : 's'}`,
          undoLabel: `Approve ${matched.length} threads`,
          undo: () => { threads = snapshot },
        }
      }
      if (verbId === 'pause') {
        for (const t of matched) {
          t.status = 'idle'
          t.sub = 'paused'
        }
        return {
          message: `Paused ${matched.length} thread${matched.length === 1 ? '' : 's'}`,
          undoLabel: `Pause ${matched.length}`,
          undo: () => { threads = snapshot },
        }
      }
      if (verbId === 'retry') {
        for (const t of matched) {
          t.status = 'active'
          t.over = false
          t.sub = 'retrying…'
        }
        return {
          message: `Retrying ${matched.length} thread${matched.length === 1 ? '' : 's'}`,
          undoLabel: `Retry ${matched.length}`,
          undo: () => { threads = snapshot },
        }
      }
      if (verbId === 'cancel') {
        for (const t of matched) {
          t.status = 'idle'
          t.over = false
          t.sub = 'cancelled'
        }
        return {
          message: `Cancelled ${matched.length} thread${matched.length === 1 ? '' : 's'}`,
          undoLabel: `Cancel ${matched.length}`,
          undo: () => { threads = snapshot },
        }
      }
      return { message: `Agent ${verbId}` }
    },

    census() {
      return [
        { collection: 'agents/fleet', count: threads.length, limit: LIMIT, over: threads.length > LIMIT },
      ]
    },

    reset() {
      threads = cloneJson(SEED_THREADS)
    },
  }
}
