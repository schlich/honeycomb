// Honeycomb Domain-Agnostic Rocket Web Component Shell
// Built on datastar-rocket.js v1.0.5 — renders any HoneycombPlugin registered in HoneycombEngine
// across 2D Hex Flower and 3D Cube Faces Overlay views.

import { rocket } from 'https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar-rocket.js'
import {
  COMPASS,
  DIR_KEY,
  KEY_DIR,
  AXIS_ENDS,
  hexCenter,
  hexPoints,
  RING2,
  cubeFaces,
  wrapText,
} from './core.js'
import { createHoneycombEngine } from './engine.js'
import { startHoneycombXR } from '../prototype/xr.js'
import { createAreasPlugin } from './plugins/areas.js'
import { createJjPlugin } from './plugins/jj.js'
import { createLspPlugin } from './plugins/lsp.js'
import { createTracesPlugin } from './plugins/traces.js'
import { createAgentsPlugin } from './plugins/agents.js'

const NAV_STYLES = `
  @layer base, theme;

  :host {
    display: block;
    container-type: inline-size;
    --_surface: var(--hc-surface, #1d1915);
    --_surface-2: var(--hc-surface-2, #27211b);
    --_ink: var(--hc-ink, #f1e9dc);
    --_muted: var(--hc-muted, #a69987);
    --_border: var(--hc-border, #3d3329);
    --_honey: var(--hc-honey, #ebb33c);
    --_honey-soft: var(--hc-honey-soft, #4f3b16);
    --_over: var(--hc-over, #ff7a59);
    --_ok: var(--hc-ok, #54c082);
    --_axis-x: var(--hc-axis-x, #f09a43);
    --_axis-y: var(--hc-axis-y, #49c5b6);
    --_axis-z: var(--hc-axis-z, #8c9bff);
    --_radius: var(--hc-radius, 10px);
    --_mono: var(--hc-mono, ui-monospace, monospace);
    color: var(--_ink);
  }

  * { box-sizing: border-box; }
  button {
    font: inherit;
    color: inherit;
    background: none;
    border: 0;
    cursor: pointer;
  }
  button:focus-visible {
    outline: 2px solid var(--_honey);
    outline-offset: 2px;
  }

  .wrap {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  /* Domain Plugin Switcher Bar */
  .plugin-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-radius: var(--_radius);
    background: var(--_surface);
    border: 1px solid var(--_border);
  }
  .plugin-tabs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
  }
  .plugin-tab {
    font-size: 12px;
    font-weight: 600;
    padding: 5px 9px;
    border-radius: 7px;
    color: var(--_muted);
    background: transparent;
    border: 1px solid transparent;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
  }
  .plugin-tab:hover {
    color: var(--_ink);
    background: var(--_surface-2);
  }
  .plugin-tab[aria-selected="true"] {
    background: var(--_honey-soft);
    color: var(--_ink);
    border-color: color-mix(in srgb, var(--_honey) 48%, transparent);
  }
  .plugin-tab .pk {
    font: 700 10px/1 var(--_mono);
    color: var(--_muted);
    opacity: 0.85;
  }
  .plugin-tab .over-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--_over);
    display: inline-block;
  }
  .census-pill {
    font: 600 11px/1 var(--_mono);
    padding: 4px 8px;
    border-radius: 999px;
    border: 1px solid var(--_border);
    background: var(--_surface-2);
    color: var(--_ok);
    white-space: nowrap;
  }
  .census-pill.is-over {
    color: var(--_over);
    border-color: color-mix(in srgb, var(--_over) 50%, var(--_border));
  }

  /* Header / Controls */
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 9px 12px;
    border-radius: var(--_radius);
    background: var(--_surface);
    border: 1px solid var(--_border);
  }
  .mode-chip {
    font: 700 11px/1 var(--_mono);
    letter-spacing: 0.07em;
    padding: 5px 8px;
    border-radius: 6px;
    background: var(--_ink);
    color: var(--_surface);
  }
  :host(:state(select)) .mode-chip {
    background: var(--_honey);
    color: #14110f;
  }
  :host(:state(act)) .mode-chip {
    background: var(--_over);
    color: #14110f;
  }

  .seg {
    display: inline-flex;
    padding: 2px;
    border-radius: 8px;
    background: var(--_surface-2);
    border: 1px solid var(--_border);
    gap: 2px;
  }
  .seg button {
    font-size: 12px;
    font-weight: 600;
    padding: 4px 10px;
    border-radius: 6px;
    color: var(--_muted);
    display: inline-flex;
    align-items: center;
    gap: 5px;
    transition: background-color 140ms ease, color 140ms ease;
  }
  .seg button[aria-pressed="true"] {
    background: var(--_honey-soft);
    color: var(--_ink);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--_honey) 45%, transparent);
  }
  .seg kbd {
    font: 600 10px/1 var(--_mono);
    padding: 2px 4px;
    border-radius: 4px;
    border: 1px solid var(--_border);
    color: var(--_muted);
  }

  .policy-toggle {
    margin-left: auto;
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: var(--_muted);
  }
  .mini-btn {
    font: 600 11px/1 var(--_mono);
    padding: 5px 8px;
    border-radius: 6px;
    border: 1px solid var(--_border);
    background: var(--_surface-2);
    color: var(--_ink);
  }
  .mini-btn:hover { border-color: var(--_honey); }
  .mini-btn.is-pulse {
    border-color: var(--_over);
    color: var(--_over);
    background: color-mix(in srgb, var(--_over) 14%, var(--_surface-2));
    animation: hcPulse 1.5s ease-in-out infinite;
  }
  @keyframes hcPulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.62; }
  }

  /* Breadcrumb + Policy Banner */
  .subbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 0 2px;
    font-size: 12px;
  }
  .crumbs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
  }
  .crumb {
    padding: 2px 6px;
    border-radius: 5px;
    color: var(--_muted);
  }
  .crumb:hover { background: var(--_surface-2); color: var(--_ink); }
  .crumb-cur { font-weight: 600; color: var(--_ink); padding: 2px 4px; }
  .sep { color: var(--_muted); opacity: 0.6; }
  .sep-portal { color: var(--_axis-z); font-weight: 700; }
  .uri-pill {
    font-family: var(--_mono);
    font-size: 11px;
    color: var(--_muted);
  }

  /* Main Split Grid (container-query responsive) */
  .grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 10px;
  }
  @container (min-width: 620px) {
    .grid {
      grid-template-columns: minmax(0, 1.35fr) minmax(240px, 0.9fr);
      align-items: stretch;
    }
  }

  /* Stage Panel */
  .stage-card {
    position: relative;
    border-radius: var(--_radius);
    background: var(--_surface);
    border: 1px solid var(--_border);
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }
  .stage-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 11px;
    color: var(--_muted);
    font-family: var(--_mono);
  }
  .axis-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .axis-dot {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .swatch {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    display: inline-block;
  }

  .svg-box {
    width: 100%;
    height: 360px;
    display: grid;
    place-items: center;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  :host(:state(cube)) .svg-box { cursor: grab; }
  :host(:state(cube)) .svg-box:active { cursor: grabbing; }
  svg.map {
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  /* 2D Hex Cells */
  .hex-ghost polygon {
    fill: none;
    stroke: var(--_border);
    stroke-width: 0.02;
    opacity: 0.25;
  }
  .hex-cell {
    cursor: pointer;
    transition: opacity 150ms ease;
  }
  .hex-cell polygon {
    fill: var(--_surface-2);
    stroke: var(--_border);
    stroke-width: 0.04;
    transition: fill 150ms ease, stroke 150ms ease, stroke-width 150ms ease;
  }
  .hex-cell.is-centre polygon {
    fill: var(--_honey-soft);
    stroke: var(--_honey);
    stroke-width: 0.06;
  }
  .hex-cell.is-empty { cursor: default; }
  .hex-cell.is-empty polygon {
    fill: none;
    stroke-dasharray: 0.08 0.08;
    opacity: 0.4;
  }
  .hex-cell.is-dim { opacity: 0.45; }
  .hex-cell.is-over polygon,
  .hex-cell.st-error polygon {
    stroke: var(--_over);
    stroke-width: 0.07;
  }
  .hex-cell.st-waiting polygon {
    stroke: var(--_honey);
    stroke-width: 0.065;
    stroke-dasharray: 0.14 0.06;
  }
  .hex-cell.st-active polygon,
  .hex-cell.st-ready polygon {
    stroke: color-mix(in srgb, var(--_ok) 70%, var(--_border));
    stroke-width: 0.055;
  }
  .hex-cell.is-portal polygon {
    stroke: var(--_axis-z);
    stroke-width: 0.065;
  }
  .hex-cell.is-focused polygon,
  .hex-cell:not(.is-empty):hover polygon {
    stroke: var(--_honey);
    stroke-width: 0.095;
    stroke-dasharray: none;
  }
  .hex-cell.is-selected polygon {
    fill: color-mix(in srgb, var(--_honey) 26%, var(--_surface-2));
    stroke: var(--_honey);
    stroke-width: 0.1;
    stroke-dasharray: none;
  }
  .hex-cell.is-danger polygon {
    fill: color-mix(in srgb, var(--_over) 18%, var(--_surface-2));
    stroke: var(--_over);
  }
  .hex-cell.is-primary polygon {
    fill: color-mix(in srgb, var(--_ok) 18%, var(--_surface-2));
    stroke: var(--_ok);
  }
  .cell-label {
    fill: var(--_ink);
    font-size: 0.205px;
    font-weight: 650;
    text-anchor: middle;
    pointer-events: none;
  }
  .cell-sub {
    fill: var(--_muted);
    font-size: 0.15px;
    text-anchor: middle;
    pointer-events: none;
  }
  .cell-key {
    fill: var(--_muted);
    font-family: var(--_mono);
    font-size: 0.15px;
    font-weight: 700;
    text-anchor: middle;
    pointer-events: none;
  }
  .hex-cell.is-focused .cell-key,
  .hex-cell.is-selected .cell-key {
    fill: var(--_honey);
  }
  .cell-flag {
    fill: var(--_over);
    font-family: var(--_mono);
    font-size: 0.135px;
    font-weight: 700;
    text-anchor: middle;
    pointer-events: none;
  }
  .cell-portal {
    fill: var(--_axis-z);
    font-family: var(--_mono);
    font-size: 0.135px;
    font-weight: 700;
    text-anchor: middle;
    pointer-events: none;
  }

  /* 3D Cube Overlay on Centre Hexagon + 6 Face Labels & Arrows */
  .hero-cube { cursor: pointer; }
  .hero-face {
    stroke: none;
    transition: opacity 140ms ease;
  }
  .hero-edge-back {
    fill: none;
    stroke: var(--_muted);
    stroke-width: 0.032;
    stroke-dasharray: 0.07 0.065;
    stroke-linecap: round;
    opacity: 0.55;
    pointer-events: none;
  }
  .hero-edge-front {
    fill: none;
    stroke: var(--_honey);
    stroke-width: 0.055;
    stroke-linecap: round;
    pointer-events: none;
  }
  .hero-outline {
    fill: none;
    stroke: var(--_honey);
    stroke-width: 0.065;
    stroke-linejoin: round;
    transition: stroke-width 140ms ease;
  }
  .hero-cube:hover .hero-outline { stroke-width: 0.09; }
  .hero-vertex { fill: var(--_honey); pointer-events: none; }

  .face-group { cursor: pointer; }
  .face-group.is-empty { cursor: default; opacity: 0.42; }

  .face-arrow-line {
    fill: none;
    stroke-width: 0.048;
    stroke-linecap: round;
    transition: stroke-width 120ms ease;
  }
  .face-arrow-line.is-back {
    stroke-dasharray: 0.085 0.065;
    stroke-width: 0.04;
    opacity: 0.82;
  }
  .face-group:not(.is-empty):hover .face-arrow-line { stroke-width: 0.07; }
  .face-arrow-head { pointer-events: none; }

  .face-badge-front {
    fill: color-mix(in srgb, var(--_surface) 84%, transparent);
    stroke: none;
    pointer-events: none;
  }
  .face-badge-back {
    fill: var(--_surface);
    stroke-width: 0.028;
    stroke-dasharray: 0.06 0.05;
    pointer-events: none;
  }
  .face-name {
    font-family: var(--_mono);
    font-size: 0.145px;
    font-weight: 800;
    text-anchor: middle;
    pointer-events: none;
  }
  .face-side {
    fill: var(--_muted);
    font-family: var(--_mono);
    font-size: 0.105px;
    font-weight: 600;
    text-anchor: middle;
    pointer-events: none;
  }

  .neighbor-hex polygon {
    fill: var(--_surface-2);
    stroke: var(--_border);
    stroke-width: 0.042;
    transition: fill 140ms ease, stroke 140ms ease, stroke-width 140ms ease;
  }
  .face-group.is-empty .neighbor-hex polygon {
    fill: none;
    stroke-dasharray: 0.075 0.075;
    opacity: 0.65;
  }
  .face-group.is-over .neighbor-hex polygon {
    stroke: var(--_over);
    stroke-width: 0.065;
  }
  .face-group:not(.is-empty):hover .neighbor-hex polygon {
    fill: color-mix(in srgb, var(--_honey) 16%, var(--_surface-2));
    stroke-width: 0.08;
  }
  .nb-key {
    font-family: var(--_mono);
    font-size: 0.13px;
    font-weight: 750;
    text-anchor: middle;
    pointer-events: none;
  }
  .nb-title {
    fill: var(--_ink);
    font-size: 0.17px;
    font-weight: 650;
    text-anchor: middle;
    pointer-events: none;
  }
  .nb-sub {
    fill: var(--_muted);
    font-family: var(--_mono);
    font-size: 0.12px;
    text-anchor: middle;
    pointer-events: none;
  }

  /* Inspector & Live Keyboard Side Panel */
  .side {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
  }
  .panel {
    border-radius: var(--_radius);
    background: var(--_surface);
    border: 1px solid var(--_border);
    padding: 11px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .panel-title {
    font: 700 11px/1 var(--_mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--_muted);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
  }
  .inspect-name {
    font-size: 14px;
    font-weight: 650;
    color: var(--_ink);
  }
  .inspect-detail {
    font-size: 12px;
    color: var(--_muted);
    line-height: 1.4;
  }
  .quick-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .qa {
    font: 600 11px/1 var(--_mono);
    padding: 6px 9px;
    border-radius: 6px;
    background: var(--_surface-2);
    border: 1px solid var(--_border);
    color: var(--_ink);
  }
  .qa:hover { border-color: var(--_honey); }
  .qa.primary {
    background: var(--_honey-soft);
    border-color: var(--_honey);
  }
  .qa.accent {
    border-color: var(--_over);
    color: var(--_over);
  }

  /* Staggered Physical Keycap Deck */
  .kbd-deck {
    display: flex;
    flex-direction: column;
    gap: 5px;
    font-family: var(--_mono);
  }
  .kbd-row { display: flex; gap: 5px; }
  .kbd-row.r1 { padding-left: 16px; }
  .kbd-row.r2 { padding-left: 0; }
  .kbd-row.r3 { padding-left: 28px; }

  .keycap {
    flex: 1;
    min-width: 48px;
    padding: 5px 4px;
    border-radius: 7px;
    background: var(--_surface-2);
    border: 1px solid var(--_border);
    border-bottom-width: 2px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    transition: transform 90ms ease, border-color 120ms ease, background-color 120ms ease;
  }
  .keycap:hover { border-color: var(--_honey); }
  .keycap.is-hit {
    transform: translateY(1px);
    background: var(--_honey-soft);
    border-color: var(--_honey);
  }
  .keycap.is-dim { opacity: 0.42; }
  .keycap .k { font-size: 12px; font-weight: 750; color: var(--_ink); }
  .keycap .r {
    font-size: 9.5px;
    color: var(--_muted);
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .keycap.ax-x { border-top: 2px solid var(--_axis-x); }
  .keycap.ax-y { border-top: 2px solid var(--_axis-y); }
  .keycap.ax-z { border-top: 2px solid var(--_axis-z); }

  .mod-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 5px;
    margin-top: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      transition: none !important;
      animation: none !important;
    }
  }
`

let registered = false

export function registerHoneycombRocket(options = {}) {
  if (registered) return
  registered = true

  rocket('honeycomb-toast', {
    mode: 'open',
    props: ({ string }) => ({
      message: string.default('Ready · h l y u n m navigate, Tab for 3D Cube, 1–5 switch plugins'),
      serverCount: string.default('0'),
    }),
    setup({ internals }) {
      internals.role = 'status'
      internals.ariaLive = 'polite'
    },
    render: ({ html, props: { message, serverCount } }) => html`
      <style>
        :host { display: block; }
        .bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 7px 12px;
          border-radius: var(--hc-radius, 10px);
          background: var(--hc-surface-2, #27211b);
          border: 1px solid var(--hc-border, #3d3329);
          font-size: 12px;
          color: var(--hc-muted, #a69987);
        }
        .msg {
          color: var(--hc-ink, #f1e9dc);
          font-family: var(--hc-mono, monospace);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .pill {
          flex: none;
          font-family: var(--hc-mono, monospace);
          font-size: 11px;
          padding: 2px 7px;
          border-radius: 999px;
          border: 1px solid var(--hc-border, #3d3329);
          color: var(--hc-muted, #a69987);
        }
      </style>
      <div class="bar" part="bar">
        <span class="msg">${message}</span>
        <span class="pill" data-show="${Number(serverCount) > 0 ? 'true' : 'false'}">http-nu SSE · ${serverCount}</span>
      </div>
    `,
  })

  rocket('honeycomb-nav', {
    mode: 'open',
    delegatesFocus: true,
    props: ({ oneOf, json, bool, string }) => ({
      topology: oneOf('hex', 'cube').default('hex'),
      stepPolicy: oneOf('focus', 'instant').default('focus'),
      initialUri: string.default('area://root'),
      liveServer: bool,
      dataset: json.default(() => null),
    }),
    manifest: {
      events: [
        { name: 'honeycomb-action', kind: 'custom-event', bubbles: true, composed: true, description: 'Emitted when the user navigates, crosses a portal, or executes a verb.' },
      ],
    },
    setup({ $$, $, props, host, internals, action, cleanup, render }) {
      const plugins = typeof options.createPlugins === 'function'
        ? options.createPlugins(props.dataset)
        : [
            createAreasPlugin(props.dataset || undefined),
            createJjPlugin(),
            createLspPlugin(),
            createTracesPlugin(),
            createAgentsPlugin(),
          ]

      let hitKey = ''
      let hitTimer = 0
      let drag = null

      const pushServerEvent = (ev) => {
        host.dispatchEvent(new CustomEvent('honeycomb-action', { bubbles: true, composed: true, detail: ev }))
        if (!props.liveServer) return
        fetch('/api/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(ev),
        }).catch(() => {})
      }

      const engine = createHoneycombEngine({
        plugins,
        initialUri: props.initialUri || plugins[0]?.rootUri || 'area://root',
        topology: props.topology,
        stepPolicy: props.stepPolicy,
        onEvent: pushServerEvent,
      })

      // Expose engine instance on host element for programmatic plugin registration & inspection
      host.engine = engine
      let xrModes = [], xrMessage = '', xrBusy = false, xrSession = null, disposed = false

      const syncAndPaint = (f) => {
        const cur = f || engine.frame()
        $$.topology = cur.topology
        $$.mode = cur.mode
        $$.plugin = cur.plugin.scheme
        $$.uri = cur.uri
        $$.status = cur.status
        $$.pendingUpdates = cur.pendingUpdates

        if (cur.topology === 'cube') internals.states.add('cube')
        else internals.states.delete('cube')
        if (cur.mode === 'SELECT') internals.states.add('select')
        else internals.states.delete('select')
        if (cur.mode === 'ACT') internals.states.add('act')
        else internals.states.delete('act')

        $.toast = cur.status
        render({}, { frame: cur, hitKey, xrModes, xrMessage, xrBusy })
      }

      const flashKey = (k) => {
        hitKey = String(k || '').toLowerCase()
        clearTimeout(hitTimer)
        hitTimer = window.setTimeout(() => {
          hitKey = ''
          syncAndPaint(engine.frame())
        }, 210)
      }

      const unsub = engine.subscribe((f) => syncAndPaint(f))
      if (navigator.xr) {
        Promise.all(['immersive-vr', 'immersive-ar'].map(async mode =>
          await navigator.xr.isSessionSupported(mode).catch(() => false) ? mode : null
        )).then(modes => {
          xrModes = modes.filter(Boolean)
          if (!disposed) syncAndPaint()
        })
      }
      action('enterXR', async (_, mode) => {
        if (xrBusy || !xrModes.includes(mode)) return
        xrBusy = true
        xrMessage = ''
        try {
          xrSession = await startHoneycombXR(mode, engine, () => {
            xrBusy = false
            xrSession = null
            if (!disposed) syncAndPaint()
          })
          if (disposed) await xrSession.end()
        } catch (error) {
          xrBusy = false
          xrMessage = 'XR unavailable · ' + error.message
        }
        if (!disposed) syncAndPaint()
      })

      action('dir', (_, d) => { flashKey(DIR_KEY[d]); engine.dir(d) })
      action('inward', () => { flashKey('i'); engine.inward() })
      action('outward', () => { flashKey('o'); engine.outward(false) })
      action('page', (_, d) => { flashKey(Number(d) > 0 ? 'j' : 'k'); engine.stack(Number(d)) })
      action('topology', (_, t) => { flashKey('tab'); engine.setTopology(t || undefined) })
      action('rotate', (_, d) => { flashKey(Number(d) > 0 ? '.' : ','); engine.rotate(Number(d)) })
      action('toggleSelect', () => { flashKey('v'); engine.toggleSelect() })
      action('toggleAct', () => { flashKey(' '); engine.toggleAct() })
      action('policy', (_, p) => { engine.setStepPolicy(p) })
      action('crumb', (_, idx) => { engine.jumpCrumb(Number(idx)) })
      action('plugin', (_, scheme) => { engine.switchPlugin(scheme) })
      action('simulateLive', () => { engine.simulateLiveEvent() })
      action('flushPending', () => { flashKey('r'); engine.flushPending() })
      action('resetTilt', () => { engine.resetTilt() })
      action('resetDemo', () => { engine.reset() })
      action('dragStart', (_, evt) => {
        const f = engine.frame()
        if (f.topology !== 'cube') return
        drag = { x: evt.clientX, y: evt.clientY, yaw: f.yaw, pitch: f.pitch }
      })
      action('dragMove', (_, evt) => {
        if (!drag) return
        engine.setTilt(drag.yaw + (evt.clientX - drag.x) * 0.22, drag.pitch - (evt.clientY - drag.y) * 0.22)
      })
      action('dragEnd', () => { drag = null })

      const onKeyDown = (evt) => {
        if (xrBusy) return
        if (evt.ctrlKey || evt.metaKey || evt.altKey) return
        const tag = evt.target?.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
        const k = evt.key
        const kl = k.toLowerCase()

        if (KEY_DIR[kl]) {
          evt.preventDefault()
          flashKey(kl)
          engine.dir(KEY_DIR[kl])
        } else if (kl === 'i' || k === 'Enter') {
          evt.preventDefault()
          flashKey('i')
          engine.inward()
        } else if (kl === 'o' || k === 'Escape' || k === 'Backspace') {
          evt.preventDefault()
          flashKey('o')
          engine.outward(k === 'Escape')
        } else if (kl === 'j') {
          evt.preventDefault()
          flashKey('j')
          engine.stack(1)
        } else if (kl === 'k') {
          evt.preventDefault()
          flashKey('k')
          engine.stack(-1)
        } else if (k === 'Tab') {
          evt.preventDefault()
          flashKey('tab')
          engine.setTopology()
        } else if (kl === 'v') {
          evt.preventDefault()
          flashKey('v')
          engine.toggleSelect()
        } else if (k === ' ') {
          evt.preventDefault()
          flashKey(' ')
          engine.toggleAct()
        } else if (k === '.') {
          evt.preventDefault()
          flashKey('.')
          engine.rotate(1)
        } else if (k === ',') {
          evt.preventDefault()
          flashKey(',')
          engine.rotate(-1)
        } else if (kl === 'r') {
          evt.preventDefault()
          flashKey('r')
          engine.flushPending()
        } else if (k === '0') {
          evt.preventDefault()
          engine.resetTilt()
        } else if (k >= '1' && k <= '9') {
          const list = engine.listPlugins()
          const target = list[Number(k) - 1]
          if (target) {
            evt.preventDefault()
            engine.switchPlugin(target.scheme)
          }
        }
      }

      window.addEventListener('keydown', onKeyDown)
      cleanup(() => {
        window.removeEventListener('keydown', onKeyDown)
        clearTimeout(hitTimer)
        unsub()
        disposed = true
        xrSession?.end()
        engine.destroy()
      })

      syncAndPaint(engine.frame())
    },

    render({ html, svg, props }, live) {
      let frame = live?.frame
      const hitKey = live?.hitKey || ''
      if (!frame) {
        const bootEngine = createHoneycombEngine({
          plugins: [createAreasPlugin(props.dataset || undefined), createJjPlugin(), createLspPlugin(), createTracesPlugin(), createAgentsPlugin()],
          initialUri: props.initialUri || 'area://root',
          topology: props.topology,
          stepPolicy: props.stepPolicy,
        })
        frame = bootEngine.frame()
        bootEngine.destroy()
      }

      const isCube = frame.topology === 'cube'
      const isAct = frame.mode === 'ACT'
      const selectedSet = new Set(frame.selectedDirs)
      const modeLabel = frame.mode === 'SELECT' ? `SELECT (${frame.selectedDirs.length})` : frame.mode

      const roleForDir = (dir) => {
        if (isAct) return frame.flowerRing[dir]?.label || '—'
        if (isCube) {
          const n = frame.cubeDirMap[dir]
          return n ? `${n.roleShort} ${n.roleVerb}` : '—'
        }
        return frame.flowerRing[dir]?.label || 'empty'
      }
      const axisClassForDir = (dir) => {
        if (!isCube || isAct) return ''
        const n = frame.cubeDirMap[dir]
        if (!n) return ''
        return `ax-${n.roleAxis}`
      }

      const renderHexSvg = () => {
        const renderCell = (dir, cell, isCentre) => {
          const [cx, cy] = hexCenter(dir)
          const focused = !isCentre && frame.focusDir === dir
          const selected = !isCentre && selectedSet.has(dir)
          const statusCls = !isAct && cell?.status ? `st-${cell.status}` : ''
          const classes = [
            'hex-cell',
            isCentre ? 'is-centre' : '',
            !cell ? 'is-empty' : '',
            cell?.dim ? 'is-dim' : '',
            cell?.over ? 'is-over' : '',
            cell?.portalScheme && !isAct ? 'is-portal' : '',
            statusCls,
            focused ? 'is-focused' : '',
            selected ? 'is-selected' : '',
            cell?.tone === 'danger' ? 'is-danger' : '',
            cell?.tone === 'primary' ? 'is-primary' : '',
          ].filter(Boolean).join(' ')
          const lines = cell ? wrapText(cell.label, 12, 2) : []
          const keyBadge = isCentre ? 'I' : DIR_KEY[dir].toUpperCase()
          const onClickExpr = isCentre ? '@inward()' : `@dir('${dir}')`

          return svg`
            <g class="${classes}" data-on:click="${onClickExpr}" role="button" tabindex="-1" aria-label="${cell ? cell.label : 'empty'}">
              <polygon points="${hexPoints(cx, cy, 0.92)}"></polygon>
              ${cell ? svg`
                <text class="cell-key" x="${cx.toFixed(3)}" y="${(cy - 0.56).toFixed(3)}">${selected ? '✓ ' + keyBadge : keyBadge}</text>
                ${lines.map((line, i) => svg`
                  <text class="cell-label" x="${cx.toFixed(3)}" y="${(cy - (lines.length - 1) * 0.11 + i * 0.23 - 0.04).toFixed(3)}">${line}</text>
                `)}
                ${cell.sub ? svg`<text class="cell-sub" x="${cx.toFixed(3)}" y="${(cy + 0.37).toFixed(3)}">${wrapText(cell.sub, 16, 1)[0]}</text>` : ''}
                ${cell.portalScheme && !isAct
                  ? svg`<text class="cell-portal" x="${cx.toFixed(3)}" y="${(cy + 0.58).toFixed(3)}">↗ ${cell.portalScheme}://</text>`
                  : (cell.over && !isAct ? svg`<text class="cell-flag" x="${cx.toFixed(3)}" y="${(cy + 0.58).toFixed(3)}">${cell.status === 'error' ? 'ALERT' : 'OVER 6'}</text>` : '')}
              ` : svg`
                <text class="cell-key" x="${cx.toFixed(3)}" y="${(cy + 0.05).toFixed(3)}">${keyBadge}</text>
              `}
            </g>
          `
        }

        return svg`
          <svg class="map" viewBox="-2.95 -2.75 5.9 5.5" role="group" aria-label="2D Hexagonal Flower">
            <g class="hex-ghost" aria-hidden="true">
              ${RING2.map(([gx, gy]) => svg`<polygon points="${hexPoints(gx, gy, 0.92)}"></polygon>`)}
            </g>
            ${COMPASS.map((d) => renderCell(d, frame.flowerRing[d] ?? null, false))}
            ${renderCell(null, frame.flowerCentre, true)}
          </svg>
        `
      }

      const renderCubeSvg = () => {
        const HALF = 0.50
        const DIST = 2.38
        const NEIGHBOR_R = 0.68
        const geom = cubeFaces(0, 0, 0, HALF, frame.yaw, frame.pitch)

        const roleColorX = AXIS_ENDS[frame.axisRoles.x].colorVar
        const roleColorY = AXIS_ENDS[frame.axisRoles.y].colorVar
        const roleColorZ = AXIS_ENDS[frame.axisRoles.z].colorVar

        const arrowHead = (tipX, tipY, ux, uy, len = 0.16, spread = 0.085) => {
          const bx = tipX - ux * len
          const by = tipY - uy * len
          const px = -uy * spread
          const py = ux * spread
          return `${tipX.toFixed(3)},${tipY.toFixed(3)} ${(bx + px).toFixed(3)},${(by + py).toFixed(3)} ${(bx - px).toFixed(3)},${(by - py).toFixed(3)}`
        }

        const faces = frame.cubeNodes.map((n) => {
          const faceKey = `${n.sign > 0 ? '+' : '-'}${n.axis}`
          const fc = geom.faceCenters[faceKey]
          const len = Math.hypot(fc.x, fc.y) || 1
          const ux = fc.x / len
          const uy = fc.y / len
          const isFront = n.sign > 0
          const tipR = 1.72
          const shaftEndR = tipR - 0.12
          const startR = isFront ? 0.84 : 0.48
          return {
            ...n,
            isFront,
            faceTag: `${isFront ? '+' : '−'}${n.roleShort}`,
            sideTag: isFront ? 'front' : 'back',
            ux,
            uy,
            startX: isFront ? ux * startR : fc.x,
            startY: isFront ? uy * startR : fc.y,
            endX: ux * shaftEndR,
            endY: uy * shaftEndR,
            tipX: ux * tipR,
            tipY: uy * tipR,
            badgeX: isFront ? fc.x * 1.02 : ux * 1.24,
            badgeY: isFront ? fc.y * 1.02 : uy * 1.24,
            tx: ux * DIST,
            ty: uy * DIST,
            label: n.cell ? n.cell.label : '—',
            sub: n.cell ? (n.cell.portalScheme ? `↗ ${n.cell.portalScheme}://` : (n.cell.sub || '')) : 'boundary',
            keyTag: `${DIR_KEY[n.dir].toUpperCase()} · ${n.roleVerb}`,
            empty: !n.cell,
            over: !!n.cell?.over,
          }
        })

        const backFaces = faces.filter((f) => !f.isFront)
        const frontFaces = faces.filter((f) => f.isFront)

        const renderArrow = (f) => svg`
          <line class="face-arrow-line ${f.isFront ? '' : 'is-back'}"
            x1="${f.startX.toFixed(3)}" y1="${f.startY.toFixed(3)}"
            x2="${f.endX.toFixed(3)}" y2="${f.endY.toFixed(3)}"
            style="stroke: var(${f.colorVar});"></line>
          <polygon class="face-arrow-head"
            points="${arrowHead(f.tipX, f.tipY, f.ux, f.uy)}"
            style="fill: var(${f.colorVar});"></polygon>
        `

        const renderFaceBadge = (f) => svg`
          <rect class="${f.isFront ? 'face-badge-front' : 'face-badge-back'}"
            x="${(f.badgeX - 0.27).toFixed(3)}" y="${(f.badgeY - 0.165).toFixed(3)}"
            width="0.54" height="0.33" rx="0.075"
            style="${!f.isFront ? `stroke: var(${f.colorVar});` : ''}"></rect>
          <text class="face-name" x="${f.badgeX.toFixed(3)}" y="${(f.badgeY - 0.01).toFixed(3)}" style="fill: var(${f.colorVar});">${f.faceTag}</text>
          <text class="face-side" x="${f.badgeX.toFixed(3)}" y="${(f.badgeY + 0.12).toFixed(3)}">${f.sideTag}</text>
        `

        const renderNeighborHex = (f) => {
          const lines = f.empty ? ['—'] : wrapText(f.label, 9, 2)
          return svg`
            <g class="neighbor-hex">
              <polygon points="${hexPoints(f.tx, f.ty, NEIGHBOR_R)}"
                style="${!f.empty && !f.over ? `stroke: color-mix(in srgb, var(${f.colorVar}) 55%, var(--_border));` : ''}"></polygon>
              <text class="nb-key" x="${f.tx.toFixed(3)}" y="${(f.ty - 0.36).toFixed(3)}" style="fill: var(${f.colorVar});">${f.keyTag}</text>
              ${lines.map((line, i) => svg`
                <text class="nb-title" x="${f.tx.toFixed(3)}" y="${(f.ty - (lines.length - 1) * 0.10 + i * 0.21 + 0.02).toFixed(3)}">${line}</text>
              `)}
              <text class="nb-sub" x="${f.tx.toFixed(3)}" y="${(f.ty + 0.38).toFixed(3)}">${wrapText(f.sub, 12, 1)[0]}</text>
            </g>
          `
        }

        return svg`
          <svg class="map" viewBox="-3.3 -3.05 6.6 6.1" role="group" aria-label="3D Cube Faces Overlay"
            data-on:pointerdown="@dragStart(evt)"
            data-on:pointermove="@dragMove(evt)"
            data-on:pointerup="@dragEnd()"
            data-on:pointercancel="@dragEnd()">

            ${backFaces.map((f) => svg`
              <g class="face-group ${f.empty ? 'is-empty' : ''} ${f.over ? 'is-over' : ''}"
                data-on:click="@dir('${f.dir}')" role="button" tabindex="-1" aria-label="${f.faceTag} ${f.label}">
                ${renderArrow(f)}
                ${renderNeighborHex(f)}
              </g>
            `)}

            <g class="hero-cube" data-on:click="@toggleAct()" role="button" tabindex="-1" aria-label="Active cube ${frame.cubeAnchor.label}">
              <polygon class="hero-face" points="${geom.faceY}" style="fill: color-mix(in srgb, var(${roleColorY}) 26%, var(--_surface-2));"></polygon>
              <polygon class="hero-face" points="${geom.faceX}" style="fill: color-mix(in srgb, var(${roleColorX}) 18%, var(--_surface-2));"></polygon>
              <polygon class="hero-face" points="${geom.faceZ}" style="fill: color-mix(in srgb, var(${roleColorZ}) 12%, var(--_surface));"></polygon>
              ${geom.backEdges.map(([a, b]) => svg`
                <line class="hero-edge-back" x1="${a.x.toFixed(3)}" y1="${a.y.toFixed(3)}" x2="${b.x.toFixed(3)}" y2="${b.y.toFixed(3)}"></line>
              `)}
              <polygon class="hero-outline" points="${geom.outline}"></polygon>
              ${geom.frontEdges.map(([a, b]) => svg`
                <line class="hero-edge-front" x1="${a.x.toFixed(3)}" y1="${a.y.toFixed(3)}" x2="${b.x.toFixed(3)}" y2="${b.y.toFixed(3)}"></line>
              `)}
              <circle class="hero-vertex" cx="${geom.frontCorner.x.toFixed(3)}" cy="${geom.frontCorner.y.toFixed(3)}" r="0.065"></circle>
            </g>

            ${backFaces.map((f) => svg`
              <g class="face-group ${f.empty ? 'is-empty' : ''}" data-on:click="@dir('${f.dir}')" aria-hidden="true">
                ${renderFaceBadge(f)}
              </g>
            `)}

            ${frontFaces.map((f) => svg`
              <g class="face-group ${f.empty ? 'is-empty' : ''} ${f.over ? 'is-over' : ''}"
                data-on:click="@dir('${f.dir}')" role="button" tabindex="-1" aria-label="${f.faceTag} ${f.label}">
                ${renderFaceBadge(f)}
                ${renderArrow(f)}
                ${renderNeighborHex(f)}
              </g>
            `)}
          </svg>
        `
      }

      const inspectTitle = isCube ? frame.cubeAnchor.label : (frame.focusedCell?.label || frame.plugin.title)
      const inspectDetail = isCube ? (frame.cubeAnchor.detail || '') : (frame.focusedCell?.detail || '')
      const xSpec = frame.axisSpecs.x
      const ySpec = frame.axisSpecs.y
      const zSpec = frame.axisSpecs.z

      const keycap = (k, label, expr, extraCls = '') => html`
        <button type="button" class="keycap ${extraCls} ${hitKey === k.toLowerCase() ? 'is-hit' : ''}" data-on:click="${expr}">
          <span class="k">${k}</span>
          <span class="r">${label}</span>
        </button>
      `

      return html`
        <style>${NAV_STYLES}</style>
        <div class="wrap">
          <div class="plugin-bar" part="plugins">
            <div class="plugin-tabs" role="tablist" aria-label="Domain Plugins">
              ${frame.plugins.map((p, idx) => html`
                <button type="button" role="tab" class="plugin-tab" aria-selected="${p.active ? 'true' : 'false'}" data-on:click="@plugin('${p.scheme}')">
                  <span class="pk">${idx + 1}</span>
                  <span>${p.title}</span>
                  ${p.overCount > 0 ? html`<span class="over-dot" title="${p.overCount} over six"></span>` : ''}
                </button>
              `)}
            </div>
            ${(live?.xrModes || []).map(mode => html`<button type="button" class="mini-btn" data-on:click="@enterXR('${mode}')">Enter ${mode === 'immersive-ar' ? 'AR' : 'VR'}</button>`)}
            ${live?.xrMessage ? html`<span role="status">${live.xrMessage}</span>` : ''}
            <span class="census-pill ${frame.census.totalOver > 0 ? 'is-over' : ''}">
              ${frame.census.totalOver > 0 ? `Census · ${frame.census.totalOver} over 6` : 'Census · all ≤ 6 ✓'}
            </span>
          </div>

          <div class="top" part="hud">
            <span class="mode-chip">${modeLabel}</span>

            <div class="seg" role="group" aria-label="Topology">
              <button type="button" aria-pressed="${!isCube ? 'true' : 'false'}" data-on:click="@topology('hex')">
                2D Hex · Flower
              </button>
              <button type="button" aria-pressed="${isCube ? 'true' : 'false'}" data-on:click="@topology('cube')">
                3D Cube · 3-Axis <kbd>Tab</kbd>
              </button>
            </div>

            <div class="policy-toggle">
              ${frame.plugin.canSimulateLive ? html`
                <button type="button" class="mini-btn" data-on:click="@simulateLive()">+ Live spike</button>
              ` : ''}
              ${frame.pendingUpdates > 0 ? html`
                <button type="button" class="mini-btn is-pulse" data-on:click="@flushPending()">⚡ ${frame.pendingUpdates} buffered · r</button>
              ` : ''}
              ${!isCube ? html`
                <div class="seg" role="group" aria-label="2D step policy">
                  <button type="button" aria-pressed="${frame.stepPolicy === 'focus' ? 'true' : 'false'}" data-on:click="@policy('focus')">Focus→Enter</button>
                  <button type="button" aria-pressed="${frame.stepPolicy === 'instant' ? 'true' : 'false'}" data-on:click="@policy('instant')">Direct</button>
                </div>
              ` : html`
                <button type="button" class="mini-btn" data-on:click="@rotate(-1)">, −120°</button>
                <button type="button" class="mini-btn" data-on:click="@rotate(1)">. +120°</button>
                ${(frame.yaw !== 0 || frame.pitch !== 0) ? html`<button type="button" class="mini-btn" data-on:click="@resetTilt()">0 snap</button>` : ''}
              `}
            </div>
          </div>

          <div class="subbar">
            <nav class="crumbs" aria-label="Breadcrumb">
              ${frame.crumbs.map((c, idx) => html`
                ${idx > 0 ? html`<span class="${c.isPortal ? 'sep-portal' : 'sep'}">${c.isPortal ? '↗' : '›'}</span>` : ''}
                ${idx < frame.crumbs.length - 1
                  ? html`<button type="button" class="crumb" data-on:click="@crumb(${idx})">${c.label}</button>`
                  : html`<span class="crumb-cur" aria-current="location">${c.label}</span>`}
              `)}
            </nav>
            <span class="uri-pill">${frame.uri}</span>
          </div>

          <div class="grid">
            <section class="stage-card" part="stage" aria-label="Interactive map">
              <div class="stage-meta">
                <span>${isCube ? `CUBE: ${frame.cubeAnchor.label.toUpperCase()} (drag tilt)` : `${frame.plugin.badge} · 1+6 HEX FLOWER`}</span>
                ${isCube ? html`
                  <span class="axis-legend">
                    <span class="axis-dot"><i class="swatch" style="background: var(--_axis-x);"></i>${xSpec.name}</span>
                    <span class="axis-dot"><i class="swatch" style="background: var(--_axis-y);"></i>${ySpec.name}</span>
                    <span class="axis-dot"><i class="swatch" style="background: var(--_axis-z);"></i>${zSpec.name}</span>
                  </span>
                ` : html`
                  <span>${frame.canPage ? `page ${frame.page}/${frame.pages} · j/k` : (frame.plugin.freezeWhileFocused ? 'freeze-on-focus' : 'limit ≤ 6')}</span>
                `}
              </div>
              <div class="svg-box">
                ${isCube && !isAct ? renderCubeSvg() : renderHexSvg()}
              </div>
            </section>

            <aside class="side">
              <section class="panel">
                <div class="panel-title">
                  <span>${isAct ? 'Verb Target' : (isCube ? 'Active Cube' : (frame.focusDir ? 'Focused Seat' : 'Active Centre'))}</span>
                  <span>${frame.plugin.scheme}://</span>
                </div>
                <div class="inspect-name">${inspectTitle}</div>
                <div class="inspect-detail">${inspectDetail}</div>
                <div class="quick-actions">
                  <button type="button" class="qa primary" data-on:click="@inward()">i · Enter</button>
                  <button type="button" class="qa" data-on:click="@outward()">o · Out</button>
                  <button type="button" class="qa" data-on:click="@toggleAct()">Space · ${isAct ? 'Cancel' : 'Verbs'}</button>
                  ${!isCube ? html`<button type="button" class="qa" data-on:click="@toggleSelect()">v · Select</button>` : ''}
                  ${frame.pendingUpdates > 0 ? html`<button type="button" class="qa accent" data-on:click="@flushPending()">r · Refresh</button>` : ''}
                  <button type="button" class="qa" data-on:click="@resetDemo()">Reset</button>
                </div>
              </section>

              <section class="panel" part="keys">
                <div class="panel-title">
                  <span>Live Keymap</span>
                  <span>${isAct ? 'VERBS' : (isCube ? `ROT ${frame.rotation * 120}°` : 'RADIAL')}</span>
                </div>
                <div class="kbd-deck">
                  <div class="kbd-row r1">
                    ${keycap('Y', roleForDir('nw'), "@dir('nw')", axisClassForDir('nw'))}
                    ${keycap('U', roleForDir('ne'), "@dir('ne')", axisClassForDir('ne'))}
                    ${keycap('I', isAct ? 'exec' : 'in', '@inward()')}
                    ${keycap('O', isAct ? 'norm' : 'out', '@outward()')}
                  </div>
                  <div class="kbd-row r2">
                    ${keycap('H', roleForDir('w'), "@dir('w')", axisClassForDir('w'))}
                    ${keycap('J', isCube ? `${ySpec.short} −` : 'page ↓', '@page(1)', frame.canPage || isCube ? '' : 'is-dim')}
                    ${keycap('K', isCube ? `${ySpec.short} +` : 'page ↑', '@page(-1)', frame.canPage || isCube ? '' : 'is-dim')}
                    ${keycap('L', roleForDir('e'), "@dir('e')", axisClassForDir('e'))}
                  </div>
                  <div class="kbd-row r3">
                    ${keycap('N', roleForDir('sw'), "@dir('sw')", axisClassForDir('sw'))}
                    ${keycap('M', roleForDir('se'), "@dir('se')", axisClassForDir('se'))}
                  </div>
                  <div class="mod-row">
                    ${keycap('Tab', isCube ? '→ 2D' : '→ 3D', '@topology()')}
                    ${keycap('Space', isAct ? 'norm' : 'verbs', '@toggleAct()')}
                    ${keycap('V', 'multi', '@toggleSelect()', isCube ? 'is-dim' : '')}
                    ${keycap('.', 'rot 120°', '@rotate(1)', isCube ? '' : 'is-dim')}
                  </div>
                </div>
              </section>
            </aside>
          </div>
        </div>
      `
    },
  })
}

if (typeof window !== 'undefined' && !window.__HONEYCOMB_NO_AUTO_REGISTER__) {
  registerHoneycombRocket()
}
