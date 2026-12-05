# Example `opencode-http-nu` plugin: Honeycomb in pure Nushell + http-nu + Datastar.
#
# Run standalone to preview in any browser:
#   http-nu --datastar --watch 127.0.0.1:8791 opencode-http-nu/example/honeycomb.nu
#
# Or point OpenCode Desktop at `opencode-http-nu` with:
#   {
#     "package": "/path/to/opencode-http-nu",
#     "options": {
#       "title": "Honeycomb (http-nu)",
#       "icon": "dot-grid",
#       "bind": "mod+shift+g",
#       "script": "/path/to/opencode-http-nu/example/honeycomb.nu"
#     }
#   }
#
# Demonstrates the entire `opencode-http-nu` convention:
#   GET  /                     HTML shell with http-nu's embedded Datastar bundle
#   GET  /events?dir=...       Datastar SSE stream driven by `.bus sub refresh`
#   GET  /view?dir=...         Hypermedia fragment updates for Comb / Areas / drill-in
#   POST /prune?dir=...        Runs `honeycomb prune --yes` and pushes live patches
#   POST /_opencode/event      Receives OpenCode `tool.execute.after` notifications
#   GET  /_opencode/pill       Drives OpenCode's native ComposerPill when over six
#   GET  /_opencode/tools      Optional agent tool manifest
#   POST /_opencode/tools/:id  Optional agent tool execution

use http-nu/datastar *
use http-nu/html *

const LIMIT = 6
const COMPASS = [e se sw w nw ne]
const DIR_KEY = { e: L, se: M, sw: N, w: H, nw: Y, ne: U }
const AXIAL = {
  e: [1 0]
  se: [0 1]
  sw: [-1 1]
  w: [-1 0]
  nw: [0 -1]
  ne: [1 -1]
}
const SLOTS = [
  { slot: topics, cell: e, collection: "open topics", title: Topics }
  { slot: strays, cell: se, collection: "stray changes", title: Strays }
  { slot: worktrees, cell: sw, collection: "worktrees", title: Worktrees }
  { slot: tasks, cell: w, collection: "open tasks", title: Tasks }
  { slot: workspaces, cell: nw, collection: "luvus workspaces", title: Workspaces }
  { slot: prunable, cell: ne, collection: prunable, title: Prunable }
]

def honeycomb-bin [] { $env.HONEYCOMB_BIN? | default "honeycomb" }

def run-honeycomb [dir: string, args: list<string>] {
  let cwd = if ($dir != "" and ($dir | path exists)) { $dir } else { $env.PWD }
  do { cd $cwd; ^(honeycomb-bin) ...$args | complete }
}

def read-comb [dir: string] {
  let res = (run-honeycomb $dir [comb --json])
  if $res.exit_code != 0 { return null }
  try { $res.stdout | from json } catch { null }
}

def read-flower [dir: string] {
  let res = (run-honeycomb $dir [flower])
  if $res.exit_code != 0 { return null }
  try { $res.stdout | from json } catch { null }
}

def prunable-of [comb] {
  if $comb == null { return [] }
  ($comb.delivered? | default [] | each {|b| { label: $b, detail: "delivered branch" } })
  | append ($comb.leftover_worktrees? | default [] | each {|w| { label: ($w | path basename), detail: $w } })
  | append ($comb.stale_leases? | default [] | each {|l| { label: $l, detail: "stale lease" } })
}

def hex-points [cx: float, cy: float, size: float = 0.93] {
  0..5 | each {|i|
    let rad = ((60 * $i - 90) * 3.141592653589793 / 180.0)
    let x = ($cx + $size * ($rad | math cos) | math round --precision 3)
    let y = ($cy + $size * ($rad | math sin) | math round --precision 3)
    $"($x),($y)"
  } | str join " "
}

def centre-of [dir] {
  if $dir == null { return [0.0 0.0] }
  let qr = ($AXIAL | get $dir)
  let q = ($qr.0 | into float)
  let r = ($qr.1 | into float)
  [(1.7320508 * ($q + $r / 2.0)) (1.5 * $r)]
}

def hex-cell [dir, cell, click_url] {
  let pos = (centre-of $dir)
  let cx = $pos.0
  let cy = $pos.1
  let is_centre = ($dir == null)
  let c = ($cell | default {})
  let over = ($c.over? | default false)
  let dim = ($c.dim? | default false)
  let active = ($click_url != null)
  let classes = ([
    "hc-cell"
    (if $is_centre { "hc-centre" } else { "" })
    (if $cell == null { "hc-empty" } else { "" })
    (if $over { "hc-over" } else { "" })
    (if $dim { "hc-dim" } else { "" })
    (if $active { "hc-active" } else { "" })
  ] | where $it != "" | str join " ")
  let key_label = if $dir != null { $DIR_KEY | get $dir } else if $active { "I" } else { "" }
  let attrs = if $active {
    { class: $classes, "data-on:click": $"@get\('($click_url)'\)" }
  } else {
    { class: $classes }
  }
  let label = ($c.label? | default "" | str substring 0..14)
  let sub = ($c.sub? | default "" | str substring 0..16)
  let sx = ($cx | into string)
  G $attrs [
    (POLYGON { points: (hex-points $cx $cy) })
    (if $over { TEXT { x: $sx, y: (($cy - 0.52) | into string), class: "hc-flag", "dominant-baseline": middle } "over six" } else { "" })
    (if $label != "" { TEXT { x: $sx, y: (($cy - 0.08) | into string), class: "hc-label", "dominant-baseline": middle } $label } else { "" })
    (if $sub != "" { TEXT { x: $sx, y: (($cy + 0.18) | into string), class: "hc-sub", "dominant-baseline": middle } $sub } else { "" })
    (if $key_label != "" and $cell != null { TEXT { x: $sx, y: (($cy + 0.58) | into string), class: "hc-key", "dominant-baseline": middle } $key_label } else { "" })
  ]
}

def render-view [dir: string, tab: string, slot: string, notice: string = ""] {
  let enc_dir = ($dir | url encode)
  let comb = (read-comb $dir)
  let flower = (read-flower $dir)
  let active_tab = if $tab == "areas" or ($tab == "" and $comb == null) { "areas" } else { "comb" }
  let repo_name = if $dir != "" { $dir | path basename } else { "Honeycomb" }
  let prunable = (prunable-of $comb)
  let over_rows = if $comb != null {
    $comb.collections | where {|c| $c.over and not ($c.collection | str starts-with "Claude") }
  } else { [] }

  let cells = if $active_tab == "comb" and $comb != null and $slot == "" {
    let ring = ($SLOTS | each {|s|
      if $s.slot == "prunable" {
        let n = ($prunable | length)
        let url = if $n > 0 { $"/view?dir=($enc_dir)&tab=comb&slot=prunable" } else { null }
        hex-cell $s.cell { label: $s.title, sub: (if $n > 0 { $"($n) on trunk" } else { "clean" }), dim: ($n == 0) } $url
      } else {
        let row = ($comb.collections | where collection == $s.collection | get -o 0 | default {})
        let n = ($row.count? | default 0)
        let over = ($row.over? | default false)
        let url = if $n > 0 { $"/view?dir=($enc_dir)&tab=comb&slot=($s.slot)" } else { null }
        hex-cell $s.cell { label: $s.title, sub: $"($n) of ($LIMIT)", over: $over, dim: ($n == 0) } $url
      }
    })
    let centre = (hex-cell null {
      label: $repo_name
      sub: (if ($over_rows | is-not-empty) { $"($over_rows | length) over ($LIMIT)" } else { $"all <= ($LIMIT)" })
      over: ($over_rows | is-not-empty)
    } null)
    $ring | append $centre
  } else if $active_tab == "comb" and $comb != null and $slot != "" {
    let def = ($SLOTS | where slot == $slot | get -o 0 | default $SLOTS.0)
    let items = if $slot == "prunable" {
      $prunable
    } else {
      let row = ($comb.collections | where collection == $def.collection | get -o 0 | default {})
      $row.members? | default [] | each {|m| { label: $m, detail: "" } }
    }
    let ring = ($COMPASS | enumerate | each {|e|
      let item = ($items | get -o $e.index)
      if $item == null {
        hex-cell $e.item null null
      } else {
        hex-cell $e.item { label: $item.label, sub: $item.detail } null
      }
    })
    let back = $"/view?dir=($enc_dir)&tab=comb"
    let centre = (hex-cell null { label: $def.title, sub: $"($items | length) items" } $back)
    $ring | append $centre
  } else if $flower != null {
    let areas = ($flower.areas? | default [])
    let ring = ($COMPASS | each {|d|
      let a = ($areas | where cell == $d | get -o 0)
      if $a == null {
        hex-cell $d null null
      } else {
        let kinds = ($a.kinds? | default {})
        let s = (($kinds.sessions? | default {}).total? | default 0)
        let t = (($kinds.tasks? | default {}).total? | default 0)
        let over = ($s > $LIMIT or $t > $LIMIT)
        hex-cell $d { label: $a.title, sub: $"($s)s · ($t)t", over: $over } null
      }
    })
    let home = ($areas | where cell == "centre" | get -o 0 | default {})
    let centre = (hex-cell null { label: ($home.title? | default "Home"), sub: ($flower.host? | default "") } null)
    $ring | append $centre
  } else {
    [(hex-cell null { label: "Unavailable", sub: "honeycomb", dim: true } null)]
  }

  let list_items = if $active_tab == "comb" and $comb != null and $slot != "" {
    let def = ($SLOTS | where slot == $slot | get -o 0 | default $SLOTS.0)
    if $slot == "prunable" {
      $prunable
    } else {
      $comb.collections | where collection == $def.collection | get -o 0 | default {} | get -o members | default [] | each {|m| { label: $m, detail: "" } }
    }
  } else { [] }

  DIV { id: "hc-view", class: "hc-root" } [
    (HEADER { class: "hc-head" } [
      (STRONG {} "Honeycomb")
      (SPAN { class: "hc-muted" } $repo_name)
      (SPAN { class: (if ($over_rows | is-not-empty) { "hc-status hc-err" } else { "hc-status hc-ok" }) } (
        if ($over_rows | is-not-empty) { $"($over_rows | length) over ($LIMIT)" } else { $"all <= ($LIMIT)" }
      ))
      (BUTTON { class: "hc-btn", "data-on:click": $"@get\('/view?dir=($enc_dir)&tab=($active_tab)&slot=($slot)'\)" } "↻")
    ])
    (NAV { class: "hc-tabs" } [
      (BUTTON {
        class: (if $active_tab == "comb" { "hc-tab on" } else { "hc-tab" })
        "data-on:click": $"@get\('/view?dir=($enc_dir)&tab=comb'\)"
      } "1 Comb")
      (BUTTON {
        class: (if $active_tab == "areas" { "hc-tab on" } else { "hc-tab" })
        "data-on:click": $"@get\('/view?dir=($enc_dir)&tab=areas'\)"
      } "2 Areas")
      (if ($prunable | is-not-empty) {
        BUTTON {
          class: "hc-tab hc-prune"
          "data-on:click": $"@post\('/prune?dir=($enc_dir)'\)"
        } $"Prune (($prunable | length))"
      } else { "" })
    ])
    (DIV { class: "hc-flower-wrap" } [
      (SVG { class: "hc-flower", viewBox: "-2.75 -2.65 5.5 5.3", role: group } $cells)
    ])
    (if $notice != "" { P { id: "hc-notice", class: "hc-note" } $notice } else { P { id: "hc-notice", class: "hc-note" } "Powered by Nushell + http-nu + Datastar" })
    (if ($list_items | is-not-empty) {
      DIV { class: "hc-list" } (
        $list_items | each {|it|
          DIV { class: "hc-row" } [
            (SPAN {} $it.label)
            (if $it.detail != "" { SPAN { class: "hc-muted" } $it.detail } else { "" })
          ]
        }
      )
    } else { "" })
  ]
}

const CSS = "
:root {
  color-scheme: light dark;
  --bg: var(--opencode-bg, light-dark(#faf6ef, #14110f));
  --raised: var(--opencode-raised, light-dark(#f1e6d2, #221d18));
  --text: var(--opencode-text, light-dark(#231d16, #f1e9dc));
  --muted: var(--opencode-muted, light-dark(#6f6355, #a99c8a));
  --border: var(--opencode-border, light-dark(#d9c7a6, #3d332a));
  --ok: var(--opencode-ok, #3fa46a);
  --warn: var(--opencode-warn, #d29922);
  --err: var(--opencode-error, #d64545);
  --mono: var(--opencode-mono, ui-monospace, monospace);
}
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; background: var(--bg); color: var(--text); font: 13px/1.35 system-ui, sans-serif; }
.hc-root { display: flex; flex-direction: column; height: 100%; }
.hc-head { display: flex; gap: 8px; align-items: center; padding: 10px 12px 4px; }
.hc-status { margin-left: auto; font-size: 12px; }
.hc-ok { color: var(--ok); }
.hc-err { color: var(--err); font-weight: 600; }
.hc-muted { color: var(--muted); }
.hc-btn { border: 0; background: none; color: var(--muted); cursor: pointer; padding: 2px 6px; border-radius: 4px; }
.hc-btn:hover { color: var(--text); background: var(--raised); }
.hc-tabs { display: flex; gap: 4px; padding: 2px 8px 6px; border-bottom: 1px solid var(--border); }
.hc-tab { border: 0; background: none; color: var(--muted); padding: 2px 8px; border-radius: 4px; cursor: pointer; font: inherit; }
.hc-tab.on { color: var(--text); background: var(--raised); font-weight: 600; }
.hc-prune { margin-left: auto; color: var(--warn); }
.hc-flower-wrap { display: grid; place-items: center; padding: 10px 12px 4px; }
.hc-flower { width: 100%; max-width: 300px; aspect-ratio: 5.5 / 5.3; overflow: visible; user-select: none; }
.hc-cell polygon { fill: color-mix(in srgb, var(--text) 6%, var(--bg)); stroke: var(--border); stroke-width: 0.04; }
.hc-centre polygon { fill: color-mix(in srgb, var(--warn) 18%, var(--bg)); stroke: color-mix(in srgb, var(--warn) 50%, transparent); }
.hc-empty polygon { fill: none; stroke-dasharray: 0.07 0.07; opacity: 0.35; }
.hc-over polygon { stroke: var(--err); stroke-width: 0.08; }
.hc-dim { opacity: 0.48; }
.hc-active { cursor: pointer; }
.hc-active:hover polygon { stroke: var(--warn); stroke-width: 0.08; }
.hc-cell text { fill: var(--text); text-anchor: middle; pointer-events: none; }
.hc-label { font-size: 0.2px; font-weight: 600; }
.hc-sub { font-size: 0.15px; fill: var(--muted); }
.hc-flag { font-size: 0.15px; font-weight: 700; fill: var(--err); }
.hc-key { font-family: var(--mono); font-size: 0.135px; fill: var(--muted); opacity: 0.7; }
.hc-note { margin: 4px 12px 6px; font-size: 12px; color: var(--muted); }
.hc-list { display: flex; flex-direction: column; gap: 2px; padding: 4px 12px 10px; font-family: var(--mono); font-size: 12px; overflow: auto; }
.hc-row { display: flex; justify-content: space-between; gap: 8px; padding: 2px 0; }
"

def render-page [dir: string] {
  let enc_dir = ($dir | url encode)
  HTML { lang: en } [
    (HEAD {} [
      (META { charset: "utf-8" })
      (META { name: viewport, content: "width=device-width, initial-scale=1" })
      (TITLE {} "Honeycomb")
      (STYLE {} $CSS)
      (SCRIPT-DATASTAR)
    ])
    (BODY { "data-init": $"@get\('/events?dir=($enc_dir)'\)" } [
      (render-view $dir "" "")
    ])
  ]
}

def respond [status: int] {
  metadata set { merge { 'http.response': { status: $status } } }
}

{|req|
  let q = ($req.query? | default {})
  let dir = ($q.dir? | default $q.directory? | default ($req.headers? | get -o "x-opencode-directory" | default $env.PWD))
  let tab = ($q.tab? | default "")
  let slot = ($q.slot? | default "")

  match $"($req.method) ($req.path)" {
    "GET /" => { render-page $dir }
    "GET /view" => {
      [(render-view $dir $tab $slot | to datastar-patch-elements)] | to sse
    }
    "GET /events" => {
      # Stream live Datastar patches on every `.bus pub refresh` event.
      # (`GET /` already rendered the initial view; keep the pipeline lazy so
      # frames flush immediately over SSE.)
      .bus sub refresh
      | each {|_| render-view $dir $tab $slot | to datastar-patch-elements }
      | to sse
    }
    "POST /prune" => {
      let res = (run-honeycomb $dir [prune --yes])
      let trimmed = ($res.stdout | str trim)
      let msg = if $trimmed != "" { $trimmed } else { "Pruned." }
      { dir: $dir, kind: "prune" } | .bus pub refresh
      [(render-view $dir "comb" "" $msg | to datastar-patch-elements)] | to sse
    }
    "POST /_opencode/event" => {
      let raw = $in
      { dir: $dir, event: $raw } | .bus pub refresh
      { ok: true }
    }
    "GET /_opencode/pill" => {
      let comb = (read-comb $dir)
      let over = if $comb == null {
        []
      } else {
        $comb.collections | where {|c| $c.over and not ($c.collection | str starts-with "Claude") }
      }
      if ($over | is-empty) {
        "" | respond 204
      } else {
        let prunable = (prunable-of $comb | length)
        let rows = (
          $over | each {|c| { id: $"over:($c.collection)", label: $c.collection, detail: $"($c.count) / ($LIMIT)", icon: "outline-hexagonal-warning", tone: "warning" } }
          | append (if $prunable > 0 { [{ id: "prune", label: "Prune delivered", detail: $"($prunable)", icon: "trash", action: "/prune" }] } else { [] })
        )
        {
          label: (if ($over | length) == 1 { $"($over.0.collection) ($over.0.count)/($LIMIT)" } else { $"($over | length) over ($LIMIT)" })
          title: "Honeycomb — over six"
          icon: "outline-hexagonal-warning"
          tone: "warning"
          rows: $rows
        }
      }
    }
    "GET /_opencode/tools" => {
      {
        instructions: "Honeycomb keeps every collection within six. Call comb before starting a topic or worktree."
        tools: [
          {
            name: "comb"
            description: "Count open topics, stray changes, worktrees, tasks and workspaces against six."
            inputSchema: { type: object, properties: {}, additionalProperties: false }
          }
        ]
      }
    }
    "POST /_opencode/tools/comb" => {
      let res = (run-honeycomb $dir [comb --json])
      if $res.exit_code == 0 { $res.stdout | from json } else { $res.stderr | respond 500 }
    }
    _ => { "Not found" | respond 404 }
  }
}
