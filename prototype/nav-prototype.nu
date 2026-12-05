# Honeycomb Dual-Topology Plugin Workbench
# Powered by sdk/ (core.js + engine.js + 5 reference plugins + rocket.js) + http-nu + Datastar + Rocket v1.0.5
#
# Run live with http-nu (Datastar SSE + live plugin endpoints):
#   .devenv/profile/bin/http-nu --watch 127.0.0.1:8792 prototype/nav-prototype.nu
#
# Export standalone HTML (used for file preview / T3 html_render):
#   .devenv/profile/bin/http-nu eval --datastar -c 'source prototype/nav-prototype.nu; render-page false | get __html | save -f -r prototype/nav-prototype.html'

use http-nu/html *
use http-nu/datastar *

def HONEYCOMB-NAV [attrs: record, children: list = []] {
  render-tag "honeycomb-nav" $attrs $children
}

def HONEYCOMB-TOAST [attrs: record, children: list = []] {
  render-tag "honeycomb-toast" $attrs $children
}

def sample-dataset [] {
  {
    host: "asus"
    limit: 6
    areas: [
      {
        cell: "centre", name: "home", title: "Home", folder: "~"
        kinds: {
          sessions: [
            { id: "s-home-1", title: "Weekly triage", sub: "12m ago", status: "active", detail: "Reviewing over-six areas and inbox notes" }
            { id: "s-home-2", title: "Dotfiles sync", sub: "2h ago", status: "idle", detail: "Checking host drift across asus and homelab" }
          ]
          tasks: [
            { id: "t-home-1", title: "Archive old scratch", sub: "open", status: "open", branch: "chore/scratch", files: [
              { id: "f-h1", title: "README.md", sub: "+14 −3", detail: "Updated navigation table" }
              { id: "f-h2", title: "notes.md", sub: "+8 −21", detail: "Trimmed resolved items" }
            ] }
          ]
          windows: [
            { id: "w-home-1", title: "Ghostty · ~", sub: "terminal", detail: "niri workspace 1 · home" }
          ]
          notes: [
            { id: "n-home-1", title: "Rule of six manifesto", sub: "hub/index", detail: "No collection navigated by hand passes six" }
          ]
        }
      }
      {
        cell: "e", name: "work", title: "Work", folder: "~/Work"
        kinds: {
          sessions: [
            { id: "s-work-1", title: "Auth token refresh", sub: "8m ago", status: "active", detail: "OAuth rotation edge case in refresh worker" }
            { id: "s-work-2", title: "Query planner trace", sub: "41m ago", status: "active", detail: "Reducing p99 join latency on billing ledger", portalUri: "trace://prod/trace-9f2a" }
            { id: "s-work-3", title: "RFC: event schema v3", sub: "3h ago", status: "idle", detail: "Drafting backward-compatible payload union" }
            { id: "s-work-4", title: "Release checklist", sub: "1d ago", status: "idle", detail: "Canary rollout verification steps" }
          ]
          tasks: [
            { id: "t-work-1", title: "Fix token race", sub: "in progress", status: "active", branch: "fix/token-race", files: [
              { id: "f-w1", title: "refresh.ts", sub: "+42 −18", detail: "Single-flight lock around token exchange" }
              { id: "f-w2", title: "refresh.test.ts", sub: "+67 −0", detail: "Concurrent refresh contention test" }
              { id: "f-w3", title: "metrics.ts", sub: "+9 −2", detail: "Track lock wait histogram" }
            ] }
            { id: "t-work-2", title: "Add canary alerts", sub: "review", status: "review", branch: "ops/canary", files: [
              { id: "f-w4", title: "alerts.yaml", sub: "+31 −4", detail: "Error budget burn rate rule" }
            ] }
          ]
          windows: [
            { id: "w-work-1", title: "Helix · api-core", sub: "editor", detail: "niri workspace work · e" }
            { id: "w-work-2", title: "Prod Traces", sub: "↗ trace://", detail: "Live latency & saturation telemetry (portal to trace://prod)", portalUri: "trace://prod" }
          ]
          notes: [
            { id: "n-work-1", title: "Q4 architecture notes", sub: "hub/work", detail: "Service boundaries and SLA targets" }
          ]
        }
      }
      {
        cell: "se", name: "research", title: "Research", folder: "~/Research"
        kinds: {
          sessions: [
            { id: "s-res-1", title: "Hex / cube duality", sub: "4m ago", status: "active", detail: "Projecting Z^3 along (1,1,1) onto axial hexes" }
            { id: "s-res-2", title: "IWE graph queries", sub: "5h ago", status: "idle", detail: "Transitive backlink pruning experiments" }
            { id: "s-res-3", title: "Spatial memory paper", sub: "2d ago", status: "idle", detail: "Radial constancy vs list scanning speed" }
          ]
          tasks: [
            { id: "t-res-1", title: "Sketch 3-axis rot", sub: "open", status: "open", branch: "exp/rotate", files: [
              { id: "f-r1", title: "lattice.md", sub: "+54 −6", detail: "120-degree cyclic axis permutation proof" }
            ] }
          ]
          windows: []
          notes: [
            { id: "n-res-1", title: "Miller's law & 6", sub: "kb/research", detail: "Why 6 neighbors fits working memory" }
            { id: "n-res-2", title: "Helix select-act", sub: "kb/research", detail: "Noun-then-verb modal composition" }
            { id: "n-res-3", title: "Isometric cubes", sub: "kb/research", detail: "Von Neumann 6-neighborhood occlusion rules" }
          ]
        }
      }
      {
        cell: "sw", name: "nix", title: "Nix", folder: "~/Nix"
        kinds: {
          sessions: [
            { id: "s-nix-1", title: "Honeycomb nav UX", sub: "now", status: "active", detail: "Approach D dual-topology 2D hex + 3D cube" }
            { id: "s-nix-2", title: "OpenCode http-nu", sub: "2h ago", status: "active", detail: "Datastar SSE panel + ComposerPill bridge" }
            { id: "s-nix-3", title: "Niri axis binds", sub: "6h ago", status: "idle", detail: "Aligning Mod+H/L/Y/U/N/M across workspaces" }
            { id: "s-nix-4", title: "Flake comb audit", sub: "1d ago", status: "idle", detail: "Keeping directory entries within six" }
            { id: "s-nix-5", title: "Homelab spindle", sub: "2d ago", status: "idle", detail: "Nixbot CI runner cache tuning" }
            { id: "s-nix-6", title: "Tangled knot1 sync", sub: "3d ago", status: "idle", detail: "Avoiding concurrent fetch rate limits" }
            { id: "s-nix-7", title: "Home-activate path", sub: "4d ago", status: "stale", detail: "Folder gone · ready to archive" }
            { id: "s-nix-8", title: "Legacy jj revsets", sub: "6d ago", status: "stale", detail: "Delivered on main · ready to archive" }
          ]
          tasks: [
            { id: "t-nix-1", title: "Dual-topology spec", sub: "active", status: "active", branch: "feat/nav-controls", portalUri: "jj://honeycomb/kqz1", files: [
              { id: "f-n1", title: "default.nix", sub: "+28 −4", detail: "Policy metadata for 2D/3D duality" }
              { id: "f-n2", title: "hub.js", sub: "+95 −32", detail: "Focus-then-enter + Cube toggle (portal → lsp://)", portalUri: "lsp://honeycomb/fn:computeViews" }
              { id: "f-n3", title: "gui.tsx", sub: "+110 −40", detail: "OpenCode panel 3D cube projection" }
              { id: "f-n4", title: "model.ts", sub: "+64 −12", detail: "Shared dual-topology state machine" }
            ] }
            { id: "t-nix-2", title: "Prune old worktrees", sub: "ready", status: "ready", branch: "chore/prune", files: [
              { id: "f-n5", title: "honeycomb.nu", sub: "+18 −5", detail: "Stray change cleanup guard" }
            ] }
          ]
          windows: [
            { id: "w-nix-1", title: "OpenCode · honeycomb", sub: "desktop", detail: "niri workspace nix · sw" }
            { id: "w-nix-2", title: "JJ Stack · kqz1", sub: "↗ jj://", detail: "Jump into Honeycomb JJ commit graph", portalUri: "jj://honeycomb/kqz1" }
          ]
          notes: [
            { id: "n-nix-1", title: "Comb baseline", sub: "kb/nix", detail: "Zero debt on honeycomb repo" }
          ]
        }
      }
      {
        cell: "w", name: "ai", title: "AI & agents", folder: "~/AI"
        kinds: {
          sessions: [
            { id: "s-ai-1", title: "Agent skill router", sub: "25m ago", status: "active", detail: "Routing specialized MCP workflows" }
            { id: "s-ai-2", title: "Eval harness diff", sub: "4h ago", status: "idle", detail: "Comparing structured tool traces" }
            { id: "s-ai-3", title: "Context compaction", sub: "1d ago", status: "idle", detail: "Preserving key invariants across handoffs" }
          ]
          tasks: [
            { id: "t-ai-1", title: "MCP flower tool", sub: "open", status: "open", branch: "feat/mcp-flower", files: [
              { id: "f-a1", title: "mcp.nu", sub: "+36 −9", detail: "Expose current topology snapshot" }
            ] }
          ]
          windows: [
            { id: "w-ai-1", title: "Agent Fleet", sub: "↗ agent://", detail: "Monitor active subagents in agent://fleet", portalUri: "agent://fleet" }
          ]
          notes: [
            { id: "n-ai-1", title: "System One probes", sub: "kb/ai", detail: "Fast typed judgments in pipelines" }
          ]
        }
      }
      {
        cell: "nw", name: "xr", title: "XR", folder: "~/XR"
        kinds: {
          sessions: [
            { id: "s-xr-1", title: "jj-dojo 3D graph", sub: "19m ago", status: "active", detail: "Walking commit cubes in spatial view" }
            { id: "s-xr-2", title: "Hand-ray flower", sub: "1d ago", status: "idle", detail: "Six-sector flick selection in VR" }
          ]
          tasks: [
            { id: "t-xr-1", title: "Cube shader edges", sub: "active", status: "active", branch: "feat/cube-edges", files: [
              { id: "f-x1", title: "voxel.wgsl", sub: "+72 −14", detail: "Crisp beveled edges on Von Neumann cross" }
              { id: "f-x2", title: "camera.rs", sub: "+40 −11", detail: "Snap camera to (1,1,1) diagonal" }
            ] }
          ]
          windows: [
            { id: "w-xr-1", title: "Bevy · jj-dojo", sub: "viewport", detail: "niri workspace xr · nw" }
          ]
          notes: [
            { id: "n-xr-1", title: "Spatial anchors", sub: "kb/xr", detail: "1+6 horizon prevents 3D occlusion" }
          ]
        }
      }
      {
        cell: "ne", name: "life", title: "Life", folder: "~/Life"
        kinds: {
          sessions: [
            { id: "s-life-1", title: "Weekend trip plan", sub: "1d ago", status: "idle", detail: "Trail map and cabin checklist" }
          ]
          tasks: []
          windows: []
          notes: [
            { id: "n-life-1", title: "Espresso dial-in", sub: "kb/personal", detail: "18g in, 38g out in 29s" }
            { id: "n-life-2", title: "Reading queue", sub: "kb/personal", detail: "Capped strictly at 6 books" }
          ]
        }
      }
    ]
  }
}

const PAGE_CSS = r#'
:root {
  color-scheme: light dark;

  --hc-surface-light: #f4ecdf;
  --hc-surface-dark: #1d1915;
  --hc-surface-2-light: #ebe0cd;
  --hc-surface-2-dark: #27211b;
  --hc-ink-light: #231d16;
  --hc-ink-dark: #f1e9dc;
  --hc-muted-light: #6b5f50;
  --hc-muted-dark: #a69987;
  --hc-border-light: #d7c5a6;
  --hc-border-dark: #3d3329;
  --hc-honey-light: #b67809;
  --hc-honey-dark: #ebb33c;
  --hc-honey-soft-light: #f7df9d;
  --hc-honey-soft-dark: #4f3b16;
  --hc-over-light: #b8371c;
  --hc-over-dark: #ff7a59;
  --hc-ok-light: #2b7a4b;
  --hc-ok-dark: #54c082;
  --hc-axis-x-light: #c46818;
  --hc-axis-x-dark: #f09a43;
  --hc-axis-y-light: #1e7f74;
  --hc-axis-y-dark: #49c5b6;
  --hc-axis-z-light: #4e5db8;
  --hc-axis-z-dark: #8c9bff;

  --hc-surface: var(--card, var(--hc-surface-light));
  --hc-surface-2: var(--secondary, var(--hc-surface-2-light));
  --hc-ink: var(--foreground, var(--hc-ink-light));
  --hc-muted: var(--muted-foreground, var(--hc-muted-light));
  --hc-border: var(--border, var(--hc-border-light));
  --hc-honey: var(--warning, var(--hc-honey-light));
  --hc-honey-soft: var(--warning-surface, var(--hc-honey-soft-light));
  --hc-over: var(--destructive, var(--hc-over-light));
  --hc-ok: var(--success, var(--hc-ok-light));
  --hc-axis-x: var(--hc-axis-x-light);
  --hc-axis-y: var(--hc-axis-y-light);
  --hc-axis-z: var(--hc-axis-z-light);
  --hc-radius: var(--radius, 10px);
  --hc-font: var(--font-sans, system-ui, -apple-system, sans-serif);
  --hc-mono: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
}

@media (prefers-color-scheme: dark) {
  :root {
    --hc-surface: var(--card, var(--hc-surface-dark));
    --hc-surface-2: var(--secondary, var(--hc-surface-2-dark));
    --hc-ink: var(--foreground, var(--hc-ink-dark));
    --hc-muted: var(--muted-foreground, var(--hc-muted-dark));
    --hc-border: var(--border, var(--hc-border-dark));
    --hc-honey: var(--warning, var(--hc-honey-dark));
    --hc-honey-soft: var(--warning-surface, var(--hc-honey-soft-dark));
    --hc-over: var(--destructive, var(--hc-over-dark));
    --hc-ok: var(--success, var(--hc-ok-dark));
    --hc-axis-x: var(--hc-axis-x-dark);
    --hc-axis-y: var(--hc-axis-y-dark);
    --hc-axis-z: var(--hc-axis-z-dark);
  }
}

@supports (color: light-dark(white, black)) {
  :root {
    --hc-surface: var(--card, light-dark(var(--hc-surface-light), var(--hc-surface-dark)));
    --hc-surface-2: var(--secondary, light-dark(var(--hc-surface-2-light), var(--hc-surface-2-dark)));
    --hc-ink: var(--foreground, light-dark(var(--hc-ink-light), var(--hc-ink-dark)));
    --hc-muted: var(--muted-foreground, light-dark(var(--hc-muted-light), var(--hc-muted-dark)));
    --hc-border: var(--border, light-dark(var(--hc-border-light), var(--hc-border-dark)));
    --hc-honey: var(--warning, light-dark(var(--hc-honey-light), var(--hc-honey-dark)));
    --hc-honey-soft: var(--warning-surface, light-dark(var(--hc-honey-soft-light), var(--hc-honey-soft-dark)));
    --hc-over: var(--destructive, light-dark(var(--hc-over-light), var(--hc-over-dark)));
    --hc-ok: var(--success, light-dark(var(--hc-ok-light), var(--hc-ok-dark)));
    --hc-axis-x: light-dark(var(--hc-axis-x-light), var(--hc-axis-x-dark));
    --hc-axis-y: light-dark(var(--hc-axis-y-light), var(--hc-axis-y-dark));
    --hc-axis-z: light-dark(var(--hc-axis-z-light), var(--hc-axis-z-dark));
  }
}

* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  font-family: var(--hc-font);
  color: var(--hc-ink);
}
.proto-shell {
  width: 100%;
  max-width: 960px;
  margin-inline: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
'#

# Bundle sdk/ ESM modules into one zero-build standalone ES module for both http-nu and file:// export
def bundle-sdk [] {
  let files = [
    "sdk/core.js"
    "sdk/engine.js"
    "sdk/plugins/areas.js"
    "sdk/plugins/jj.js"
    "sdk/plugins/lsp.js"
    "sdk/plugins/traces.js"
    "sdk/plugins/agents.js"
    "prototype/xr.js"
    "sdk/rocket.js"
  ]

  let parts = ($files | each {|f|
    open --raw $f
    | str replace -a -r "(?ms)^import\\s+\\{\\s*rocket\\s*\\}\\s+from\\s+'[^']+'\\s*\\n?" ""
    | str replace -a -r "(?ms)^import\\s+[\\s\\S]*?from\\s+'\\.\\.?/[^']+'\\s*\\n?" ""
    | str replace -a -r "(?m)^export\\s+" ""
  })

  let header = "import { rocket } from 'https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar-rocket.js'\n"
  $header + ($parts | str join "\n")
}

def render-page [live_server: bool = true] {
  let dataset_json = (sample-dataset | to json -r)
  let sdk_bundle = (bundle-sdk)
  let initial_toast = "2D Hex Flower · h l y u n m focus a seat, i enters, Tab for 3D Cube, 1–5 switch plugins"
  let body_attrs = if $live_server {
    {
      "data-signals": ({ toast: $initial_toast, serverEvents: 0 } | to json -r)
      "data-init": "@get('/events')"
    }
  } else {
    {
      "data-signals": ({ toast: $initial_toast, serverEvents: 0 } | to json -r)
    }
  }
  let nav_attrs = if $live_server {
    { id: "hc-nav", topology: "hex", "step-policy": "focus", "live-server": "", dataset: $dataset_json }
  } else {
    { id: "hc-nav", topology: "hex", "step-policy": "focus", dataset: $dataset_json }
  }

  HTML { lang: "en" } [
    (HEAD {} [
      (META { charset: "utf-8" })
      (META { name: "viewport", content: "width=device-width, initial-scale=1" })
      (META { name: "color-scheme", content: "light dark" })
      (TITLE {} "Honeycomb · Dual-Topology Plugin Workbench")
      (STYLE {} { __html: $PAGE_CSS })
      (SCRIPT { type: "module" } { __html: $sdk_bundle })
    ])
    (BODY $body_attrs [
      (DIV { class: "proto-shell" } [
        (HONEYCOMB-NAV $nav_attrs [])
        (HONEYCOMB-TOAST {
          id: "hc-toast"
          "data-attr:message": "$toast"
          "data-attr:server-count": "String($serverEvents)"
        } [])
      ])
    ])
  ]
}

# Example server-side http-nu plugin response for createHttpNuPlugin()
def server-areas-flower [uri: string] {
  let ds = (sample-dataset)
  let areas = $ds.areas
  let home = ($areas | where cell == "centre" | first)
  let ring = ($areas | where cell != "centre" | reduce -f {} {|a, acc|
    $acc | insert $a.cell {
      id: $a.name
      uri: $"area://($a.name)"
      label: $a.title
      sub: $"($a.kinds.sessions | length) sessions"
      over: (($a.kinds.sessions | length) > $ds.limit)
    }
  })
  {
    centre: {
      id: $home.name
      uri: $uri
      label: $home.title
      sub: $"($home.kinds.sessions | length) sessions"
      detail: "Served live by http-nu GET /api/plugin/flower"
    }
    ring: $ring
  }
}

def server-census [] {
  let ds = (sample-dataset)
  $ds.areas | each {|a|
    let n = ($a.kinds.sessions | length)
    { collection: $"($a.name)/sessions", count: $n, limit: $ds.limit, over: ($n > $ds.limit) }
  }
}

def respond [status: int] {
  metadata set { merge { 'http.response': { status: $status } } }
}

{|req|
  match $"($req.method) ($req.path)" {
    "GET /" => { render-page true }
    "GET /events" => {
      .bus sub nav
      | enumerate
      | each {|row|
        { serverEvents: ($row.index + 1) } | to datastar-patch-signals
      }
      | to sse
    }
    "POST /api/event" => {
      let body = ($in | default "{}")
      $body | .bus pub nav
      { ok: true }
    }
    "GET /api/plugin/flower" => {
      let uri = ($req.query.uri? | default "area://root")
      server-areas-flower $uri
    }
    "GET /api/census" => {
      { entries: (server-census) }
    }
    _ => { "Not found" | respond 404 }
  }
}
