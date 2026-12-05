// Honeycomb Reference Plugin 4: Observability & Live Incident Triage (trace://)
// Demonstrates seatPolicy.freezeWhileFocused: live telemetry spikes buffer onto a pulsing
// indicator instead of shuffling seats under the user's fingers while triaging!

import { LIMIT, COMPASS, parseUri, cloneJson } from '../core.js'

const WINDOWS = ['−15m', '−5m', 'now']

const SEED_TRACES = [
  {
    id: 'trace-9f2a',
    title: 'checkout · 503',
    service: 'checkout-api',
    p99: '940ms',
    status: 'error',
    over: true,
    windowIdx: 2,
    detail: 'Spike on POST /v2/checkout — DB pool exhaustion in billing-ledger',
    agentPortal: 'agent://fleet/t-triage',
    spans: [
      { id: 'span-edge',   title: 'edge-proxy',     sub: '18ms',  status: 'active', detail: 'TLS termination + JWT validation' },
      { id: 'span-auth',   title: 'auth-refresh',   sub: '42ms',  status: 'active', detail: 'Single-flight OAuth lock check' },
      { id: 'span-render', title: 'render-summary', sub: '310ms', status: 'waiting', detail: 'Hot path inside computeViews (portal → lsp://)', portalUri: 'lsp://honeycomb/fn:computeViews' },
      { id: 'span-db',     title: 'pg · ledger',    sub: '570ms', status: 'error', over: true, detail: 'Lock wait on invoices_pkey (connection pool 64/64)' },
    ],
  },
  {
    id: 'trace-4c1b',
    title: 'auth · 200',
    service: 'auth-worker',
    p99: '64ms',
    status: 'ready',
    over: false,
    windowIdx: 1,
    detail: 'Nominal token exchange latency after single-flight lock patch',
    spans: [
      { id: 'span-a1', title: 'token-verify', sub: '12ms', status: 'ready', detail: 'Ed25519 signature check' },
      { id: 'span-a2', title: 'redis-fetch',  sub: '52ms', status: 'ready', detail: 'Session cache hit' },
    ],
  },
  {
    id: 'trace-7e8d',
    title: 'ingest · 429',
    service: 'event-ingest',
    p99: '410ms',
    status: 'waiting',
    over: false,
    windowIdx: 2,
    detail: 'Elevated burst rate from webhook replay queue',
    spans: [
      { id: 'span-i1', title: 'rate-limiter', sub: '220ms', status: 'waiting', detail: 'Token bucket backpressure' },
      { id: 'span-i2', title: 'kafka-ack',    sub: '190ms', status: 'active', detail: 'Partition 3 leader sync' },
    ],
  },
  {
    id: 'trace-1b5f',
    title: 'search · 200',
    service: 'search-index',
    p99: '88ms',
    status: 'idle',
    over: false,
    windowIdx: 0,
    detail: 'Healthy full-text shard fanout',
    spans: [
      { id: 'span-s1', title: 'shard-fanout', sub: '88ms', status: 'idle', detail: '6 shards responded within budget' },
    ],
  },
]

const LIVE_SPIKES = [
  { id: 'trace-live-1', title: 'pay · 504 LIVE', service: 'payments-gw', p99: '1840ms', status: 'error', over: true, windowIdx: 2, detail: 'LIVE SPIKE: Upstream Stripe timeout burst (p99 1.84s)' },
  { id: 'trace-live-2', title: 'db · LOCK LIVE', service: 'billing-pg',  p99: '2120ms', status: 'error', over: true, windowIdx: 2, detail: 'LIVE SPIKE: Deadlock detected on ledger_entries' },
  { id: 'trace-live-3', title: 'cdn · 502 LIVE', service: 'edge-pop',    p99: '790ms',  status: 'waiting', over: true, windowIdx: 2, detail: 'LIVE SPIKE: Origin reset on us-east edge POP' },
]


export function createTracesPlugin() {
  let traces = cloneJson(SEED_TRACES)
  let liveIdx = 0
  const subscribers = new Set()

  const emitChange = (summary) => {
    for (const fn of subscribers) fn(summary)
  }

  const parseTrace = (uri) => {
    const { segments } = parseUri(uri)
    // trace://prod -> cluster overview
    // trace://prod/trace-9f2a -> trace spans
    // trace://prod/trace-9f2a/span-db -> span detail
    return {
      cluster: segments[0] || 'prod',
      traceId: segments[1] || null,
      spanId: segments[2] || null,
    }
  }

  return {
    id: 'traces',
    title: 'Traces',
    scheme: 'trace',
    badge: 'OBS',
    rootUri: 'trace://prod',
    seatPolicy: { strategy: 'ranked', freezeWhileFocused: true },

    flower(uri, ctx) {
      const { cluster, traceId, spanId } = parseTrace(uri)
      const crumbs = [{ label: `trace:${cluster}`, uri: `trace://${cluster}` }]

      if (!traceId) {
        const pages = Math.max(1, Math.ceil(traces.length / LIMIT))
        const page = Math.min(Math.max(ctx.page || 1, 1), pages)
        const slice = traces.slice((page - 1) * LIMIT, page * LIMIT)
        const ring = {}
        slice.forEach((tr, idx) => {
          ring[COMPASS[idx]] = {
            id: tr.id,
            uri: `trace://${cluster}/${tr.id}`,
            label: tr.title,
            sub: `${tr.service} · ${tr.p99}`,
            sub2: WINDOWS[tr.windowIdx] || 'now',
            over: tr.over,
            status: tr.status,
            detail: tr.detail,
            meta: { traceId: tr.id },
          }
        })
        const errs = traces.filter((t) => t.status === 'error').length
        return {
          centre: {
            id: cluster,
            uri: slice[0] ? `trace://${cluster}/${slice[0].id}` : uri,
            label: `${cluster} cluster`,
            sub: errs ? `${errs} firing` : 'healthy',
            sub2: 'freeze-on-focus',
            over: errs > 0,
            status: errs > 0 ? 'error' : 'ready',
            detail: 'Live trace triage · focus a seat and click "Live spike" to see freezeWhileFocused hold seats steady',
          },
          ring,
          pagination: { page, pages, total: traces.length },
          crumbs,
        }
      }

      const tr = traces.find((t) => t.id === traceId) || traces[0]
      crumbs.push({ label: tr.title, uri: `trace://${cluster}/${tr.id}` })

      if (spanId) {
        const sp = tr.spans.find((s) => s.id === spanId) || tr.spans[0]
        crumbs.push({ label: sp.title, uri: `trace://${cluster}/${tr.id}/${sp.id}` })
        const ring = {}
        if (sp.portalUri) {
          ring.e = {
            id: 'portal-lsp',
            uri: sp.portalUri,
            label: 'Inspect Code',
            sub: 'computeViews',
            sub2: '↗ lsp://',
            detail: `Jump from slow span directly to LSP symbol (${sp.portalUri})`,
          }
        }
        if (tr.agentPortal) {
          ring.ne = {
            id: 'portal-agent',
            uri: tr.agentPortal,
            label: 'Triage Agent',
            sub: 'investigate',
            sub2: '↗ agent://',
            detail: `Hand span context to ${tr.agentPortal}`,
          }
        }
        ring.w = {
          id: 'back-trace',
          uri: `trace://${cluster}/${tr.id}`,
          label: tr.title,
          sub: 'parent trace',
          detail: 'Back to trace span ring',
        }
        return {
          centre: {
            id: sp.id,
            uri: sp.portalUri || uri,
            label: sp.title,
            sub: sp.sub,
            sub2: tr.service,
            over: sp.over,
            status: sp.status,
            detail: sp.detail,
            isLeaf: !sp.portalUri,
          },
          ring,
          crumbs,
        }
      }

      const ring = {}
      tr.spans.slice(0, 5).forEach((sp, idx) => {
        ring[COMPASS[idx]] = {
          id: sp.id,
          uri: `trace://${cluster}/${tr.id}/${sp.id}`,
          label: sp.title,
          sub: sp.sub,
          sub2: sp.portalUri ? '↗ lsp://' : 'span',
          over: sp.over,
          status: sp.status,
          detail: sp.detail,
        }
      })
      if (tr.agentPortal) {
        ring.ne = {
          id: 'triage-agent',
          uri: tr.agentPortal,
          label: 'Triage Agent',
          sub: 'auto-diagnose',
          sub2: '↗ agent://',
          detail: `Portal into ${tr.agentPortal} to review live root-cause analysis`,
        }
      }

      return {
        centre: {
          id: tr.id,
          uri: tr.spans[0] ? `trace://${cluster}/${tr.id}/${tr.spans[0].id}` : uri,
          label: tr.title,
          sub: `${tr.service} · ${tr.p99}`,
          sub2: 'seats frozen',
          over: tr.over,
          status: tr.status,
          detail: tr.detail,
          meta: { traceId: tr.id },
        },
        ring,
        crumbs,
      }
    },

    axes(uri) {
      const { cluster, traceId, spanId } = parseTrace(uri)
      const tIdx = Math.max(0, traces.findIndex((t) => t.id === traceId))
      const tr = traces[tIdx] || traces[0]
      const prevT = traces[(tIdx - 1 + traces.length) % traces.length]
      const nextT = traces[(tIdx + 1) % traces.length]

      const spIdx = spanId ? tr.spans.findIndex((s) => s.id === spanId) : 0
      const upSpan = spIdx > 0 ? tr.spans[spIdx - 1] : null
      const downSpan = spIdx < tr.spans.length - 1 ? tr.spans[spIdx + 1] : null

      return {
        anchor: this.flower(uri, { page: 1 }).centre,
        x: {
          name: 'Time',
          short: 'TIM',
          plusLabel: 'Later',
          minusLabel: 'Earlier',
          minus: prevT && prevT.id !== tr.id ? { label: prevT.title, sub: WINDOWS[prevT.windowIdx], uri: `trace://${cluster}/${prevT.id}`, over: prevT.over } : null,
          plus: nextT && nextT.id !== tr.id ? { label: nextT.title, sub: WINDOWS[nextT.windowIdx], uri: `trace://${cluster}/${nextT.id}`, over: nextT.over } : null,
        },
        y: {
          name: 'Service Hop',
          short: 'HOP',
          plusLabel: 'Upstream',
          minusLabel: 'Downstream',
          plus: traceId && upSpan ? { label: upSpan.title, sub: upSpan.sub, uri: `trace://${cluster}/${tr.id}/${upSpan.id}` } : null,
          minus: traceId && downSpan ? { label: downSpan.title, sub: downSpan.sub, uri: `trace://${cluster}/${tr.id}/${downSpan.id}`, over: downSpan.over } : null,
        },
        z: {
          name: 'Depth',
          short: 'DEP',
          plusLabel: 'Zoom In',
          minusLabel: 'Zoom Out',
          minus: spanId
            ? { label: tr.title, sub: 'trace', uri: `trace://${cluster}/${tr.id}` }
            : (traceId ? { label: `${cluster} cluster`, sub: 'all traces', uri: `trace://${cluster}` } : null),
          plus: spanId
            ? (tr.spans[spIdx]?.portalUri
              ? { label: 'LSP Source', sub: '↗ lsp://', uri: tr.spans[spIdx].portalUri, portalScheme: 'lsp' }
              : { label: 'Actions', sub: 'verb ring', openAct: true })
            : (traceId
              ? { label: tr.spans[0].title, sub: tr.spans[0].sub, uri: `trace://${cluster}/${tr.id}/${tr.spans[0].id}` }
              : { label: tr.title, sub: tr.p99, uri: `trace://${cluster}/${tr.id}`, over: tr.over }),
        },
      }
    },

    verbs(_targets, _uri, ctx) {
      return [
        { seat: 'e',  id: 'ack',      label: 'Ack Alert', sub: 'silence',   tone: 'primary' },
        { seat: 'se', id: 'escalate', label: 'Escalate',  sub: '→ agent',   tone: 'normal' },
        { seat: 'sw', id: 'mute',     label: 'Mute 15m',  sub: 'suppress',  tone: 'danger' },
        { seat: 'w',  id: 'undo',     label: 'Undo',      sub: 'restore',   tone: 'normal', disabled: !ctx.canUndo },
        { seat: 'nw', id: 'inspect',  label: 'Inspect',   sub: 'span tags', tone: 'normal' },
        { seat: 'ne', id: 'copy',     label: 'Copy URI',  sub: 'trace://',  tone: 'normal' },
      ]
    },

    execute(verbId, targets, uri) {
      const { cluster, traceId } = parseTrace(uri)
      const targetId = traceId || targets[0]?.meta?.traceId || targets[0]?.id
      const tr = traces.find((t) => t.id === targetId)
      const snapshot = cloneJson(traces)

      if (verbId === 'ack' && tr) {
        tr.status = 'ready'
        tr.over = false
        return {
          message: `Acknowledged alert on ${tr.title}`,
          undoLabel: `Ack ${tr.title}`,
          undo: () => { traces = snapshot },
        }
      }
      if (verbId === 'escalate') {
        return {
          message: `Escalated ${tr?.title || 'incident'} → Triage Agent`,
          navigateTo: 'agent://fleet/t-triage',
        }
      }
      if (verbId === 'mute' && tr) {
        traces = traces.filter((t) => t.id !== tr.id)
        return {
          message: `Muted ${tr.title} for 15m`,
          navigateTo: `trace://${cluster}`,
          undoLabel: `Mute ${tr.title}`,
          undo: () => { traces = snapshot },
        }
      }
      return { message: `Trace ${verbId}` }
    },

    simulateLiveEvent() {
      const next = cloneJson(LIVE_SPIKES[liveIdx % LIVE_SPIKES.length])
      liveIdx += 1
      next.id = `${next.id}-${liveIdx}`
      next.spans = [
        { id: 'span-burst', title: next.service, sub: next.p99, status: 'error', over: true, detail: next.detail },
      ]
      traces = [next, ...traces]
      const summary = `New spike: ${next.title} (${next.p99})`
      emitChange(summary)
      return summary
    },

    subscribe(onChange) {
      subscribers.add(onChange)
      return () => subscribers.delete(onChange)
    },

    census() {
      return [
        { collection: 'traces/active', count: traces.length, limit: LIMIT, over: traces.length > LIMIT },
      ]
    },

    reset() {
      traces = cloneJson(SEED_TRACES)
      liveIdx = 0
    },
  }
}
