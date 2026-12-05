# `honeycomb sidebar` and `honeycomb sessions` on a fixture of the Claude
# desktop app's sidebar and sessions:
#   nu --no-config-file runtime/tests.nu runtime/honeycomb.nu AREAS.json runtime/hub/server.nu HTTP-NU --mcp runtime/mcp.nu
# `nix flake check` runs it with the areas from nix/default.nix.

def expect [name: string, actual: any, expected: any] {
  if $actual == $expected {
    print $"ok   ($name)"
    []
  } else {
    print $"FAIL ($name)\n     got      ($actual | to nuon)\n     expected ($expected | to nuon)"
    [$name]
  }
}

# The hub's handler, run with `http-nu eval` on requests as Tailscale Serve
# passes them on.
def hub-tests [server: path, http_nu: path, home: path] {
  let state = ($home | path join hub)
  mkdir $state
  let probe = ($home | path join hub-probe.nu)
  r#'
    let handler = source SERVER
    let who = { tailscale-user-login: owner }
    let anon = (do $handler { method: GET, path: /api/flower, headers: {} })
    let queued = ('{"kind":"archive","target":"code:local_x"}' | do $handler { method: POST, path: /api/actions, headers: $who })
    let other = ('{"kind":"file","target":"code:local_y","area":"xr"}' | do $handler { method: POST, path: /api/actions, headers: $who })
    let refused = ('{"kind":"delete","target":"x"}' | do $handler { method: POST, path: /api/actions, headers: $who })
    let unfiled = ('{"kind":"file","target":"x"}' | do $handler { method: POST, path: /api/actions, headers: $who })
    do $handler { method: DELETE, path: $"/api/actions/($other.id)", headers: $who } | ignore
    let before = (do $handler { method: GET, path: /api/flower, headers: $who })
    let results = { flower: { version: 1 }, results: [{ id: $queued.id, ok: false, note: busy }] }
    let sync = ($results | to json | do $handler { method: POST, path: /api/sync, headers: $who })
    let after = (do $handler { method: GET, path: /api/flower, headers: $who })
    {
      anon: $anon
      queued: $queued.by
      refused: ($refused.error? != null)
      unfiled: ($unfiled.error? != null)
      before: ($before.pending | length)
      sync: ($sync.pending | length)
      flower: $after.flower.version
      failed: ($after.failed | get note)
    } | to json
  '# | str replace SERVER ($server | path expand | to nuon) | save --force $probe
  let run = (with-env { HUB_STATE: $state } { ^$http_nu eval $probe | complete })
  if $run.exit_code != 0 { print $run.stderr; return ["the hub's handler runs"] }
  let got = ($run.stdout | from json)
  [
    (expect "the hub refuses a request that did not come through Serve" $got.anon "Reach the hub through Tailscale Serve.")
    (expect "the hub records who queued an action" $got.queued owner)
    (expect "the hub refuses an unknown action" $got.refused true)
    (expect "the hub refuses filing without an area" $got.unfiled true)
    (expect "a dropped action leaves the queue" $got.before 1)
    (expect "a sync settles the actions it reports" $got.sync 0)
    (expect "a sync stores the snapshot" $got.flower 1)
    (expect "a failed action is kept with its reason" $got.failed [busy])
  ] | flatten
}

# honeycomb-mcp on a session's worth of requests, with the fixture in the
# app's own place so its tools find it.
def mcp-tests [mcp: path, script: path, areas: path, home: path, expected_sessions: list] {
  let requests = [
    { jsonrpc: "2.0", id: 1, method: initialize, params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: test, version: "0" } } }
    { jsonrpc: "2.0", method: "notifications/initialized" }
    { jsonrpc: "2.0", id: 2, method: "tools/list" }
    { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: sessions, arguments: {} } }
    { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: comb, arguments: { directory: ($home | path join nowhere) } } }
    { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: nope } }
    { jsonrpc: "2.0", id: 6, method: bogus }
  ] | each { to json --raw } | append "not json" | str join "\n"
  let run = (with-env { HONEYCOMB_SCRIPT: $script, HONEYCOMB_AREAS: $areas } { $requests | ^nu --no-config-file $mcp | complete })
  if $run.exit_code != 0 { print $run.stderr; return ["honeycomb-mcp runs"] }
  let replies = ($run.stdout | lines | each { from json })
  let by_id = {|id| $replies | where id == $id | get 0? }
  let sessions = (do $by_id 3).result
  [
    (expect "each request gets one reply, a notification none" ($replies | get id) [1 2 3 4 5 6 null])
    (expect "initialize answers in the client's protocol version" (do $by_id 1).result.protocolVersion "2025-03-26")
    (expect "the server offers five tools" ((do $by_id 2).result.tools | get name) [comb prune sessions sidebar flower])
    (expect "only prune can change anything" ((do $by_id 2).result.tools | where not annotations.readOnlyHint | get name) [prune])
    (expect "the sessions tool returns what `honeycomb sessions --json` prints" [$sessions.isError ($sessions.content.0.text | from json)] [false $expected_sessions])
    (expect "a missing directory is a tool error" [(do $by_id 4).result.isError ((do $by_id 4).result.content.0.text | str starts-with "no such directory")] [true true])
    (expect "an unknown tool is a protocol error" (do $by_id 5).error.code (-32602))
    (expect "an unknown method is a protocol error" (do $by_id 6).error.code (-32601))
    (expect "a line that is not JSON is a parse error" ($replies | last | get error.code) (-32700))
  ] | flatten
}

# `comb` and `prune` on a Git repository colocated with Jujutsu: a
# delivered branch with its worktree, an open branch, worktrees left on no
# branch at a delivered commit (one of them with uncommitted work), and a
# change nothing points at.
def prune-tests [script: path, home: path] {
  if (which git | is-empty) or (which jj | is-empty) { return [] }
  let base = ($home | path join prune)
  let repo = ($base | path join repo)
  let origin = ($base | path join origin.git)
  let tree = {|name| $base | path join $name }
  mkdir $repo
  with-env {
    GIT_AUTHOR_NAME: test, GIT_AUTHOR_EMAIL: test@example.invalid
    GIT_COMMITTER_NAME: test, GIT_COMMITTER_EMAIL: test@example.invalid
    JJ_USER: test, JJ_EMAIL: test@example.invalid
  } {
    let commit = {|file: string|
      $file | save --force ($repo | path join $file)
      ^git -C $repo add $file
      ^git -C $repo commit --quiet -m $file
    }
    ^git init --quiet --bare $origin
    ^git -C $repo init --quiet -b main
    do $commit base
    ^git -C $repo switch --quiet -c done
    do $commit delivered
    ^git -C $repo switch --quiet main
    ^git -C $repo merge --quiet --ff-only done
    ^git -C $repo switch --quiet -c wip
    do $commit open
    ^git -C $repo switch --quiet main
    ^git -C $repo remote add origin $origin
    ^git -C $repo push --quiet origin main
    ^git -C $repo fetch --quiet origin
    ^git -C $repo worktree add --quiet (do $tree wt-done) done
    ^git -C $repo worktree add --quiet (do $tree wt-wip) wip
    ^git -C $repo worktree add --quiet --detach (do $tree wt-left) main
    ^git -C $repo worktree add --quiet --detach (do $tree wt-dirty) main
    "kept" | save ((do $tree wt-dirty) | path join notes)
    do { cd $repo; ^jj git init --quiet --colocate o+e>| ignore }
    do { cd $repo; ^jj new --quiet 'trunk()' -m stray o+e>| ignore }
    "stray" | save ($repo | path join stray)
    do { cd $repo; ^jj new --quiet 'trunk()' o+e>| ignore }
  }
  # A luvus that knows tasks and workspaces in this project and others: the
  # limit holds per project, so only this one's count here.
  let common = (^git -C $repo rev-parse --path-format=absolute --git-common-dir | str trim)
  let checkouts = (^git -C $repo worktree list --porcelain | lines | parse --regex '^worktree (?<path>.+)$' | get path)
  let main_checkout = ($checkouts | first)
  let wip_checkout = ($checkouts | where {|path| ($path | path basename) == wt-wip } | first)
  let elsewhere = ($base | path join elsewhere .git)
  {
    result: {
      tasks: [
        { id: t1, status: running, project: { root: $common } }
        { id: t2, status: queued, project: { root: $elsewhere } }
        { id: t3, status: queued }
        { id: t4, status: done, project: { root: $common } }
      ]
    }
  } | to json | save --force ($base | path join tasks.json)
  {
    result: {
      workspaces: [
        { name: here, workspace: "0", cwd: $main_checkout }
        { name: inside, workspace: "1", cwd: ($main_checkout | path join sub) }
        { name: wip, workspace: "2", cwd: $wip_checkout }
        { name: sibling, workspace: "3", cwd: $"($main_checkout)-other" }
        { name: home, workspace: "4", cwd: $home }
      ]
    }
  } | to json | save --force ($base | path join workspaces.json)
  let bin = ($base | path join bin)
  mkdir $bin
  let luvus = ($bin | path join luvus)
  [
    $"#!($nu.current-exe) --no-config-file"
    "def main [...args: string] {"
    "  let file = match ($args | str join ' ') {"
    $"    'task list' => (($base | path join tasks.json | to nuon))"
    $"    'workspace list' => (($base | path join workspaces.json | to nuon))"
    "    _ => { exit 1 }"
    "  }"
    "  print (open --raw $file)"
    "}"
  ] | str join "\n" | save --force $luvus
  ^chmod +x $luvus
  let with_luvus = ($env.PATH | each {|p| $p | split row (char esep) } | flatten | prepend $bin)
  let honeycomb = {|args: list<string>| do { cd $repo; ^nu --no-config-file $script ...$args | complete } }
  let comb = (with-env { PATH: $with_luvus } { do $honeycomb [comb --json] })
  if $comb.exit_code != 0 { print $comb.stderr; return ["comb runs in a jj repository"] }
  let counted = ($comb.stdout | from json)
  let count_of = {|name| $counted.collections | where collection == $name | get 0.count }
  let members_of = {|name| $counted.collections | where collection == $name | get 0.members }
  let pruned = (do $honeycomb [prune --yes])
  if $pruned.exit_code != 0 { print $pruned.stderr; return ["prune --yes runs"] }
  let branches = (^git -C $repo branch --format "%(refname:short)" | lines)
  [
    (expect "comb counts the open branch as a topic" (do $count_of "open topics") 1)
    (expect "comb counts a change nothing points at" [(do $count_of "stray changes") ($counted.collections | where collection == "stray changes" | get 0.members.0 | str ends-with " stray")] [1 true])
    (expect "comb lists worktrees left on no branch at a delivered commit" ($counted.leftover_worktrees | each { path basename } | sort) [wt-dirty wt-left])
    (expect "comb counts only this project's open tasks" (do $members_of "open tasks") ["t1 running"])
    (expect "comb counts only the workspaces open in this project's checkouts" (do $members_of "luvus workspaces") [here inside wip])
    (expect "prune removes the delivered branch and keeps the open one" ($branches | sort) [main wip])
    (expect "prune removes the delivered worktrees, and only those" ([wt-done wt-left wt-wip wt-dirty] | each {|name| do $tree $name | path exists }) [false false true true])
    (expect "prune says why it kept a worktree" ($pruned.stdout | str contains "uncommitted work") true)
  ] | flatten
}

def section [id: string, kind: string, name: string] {
  {
    id: $id, kind: $kind, v: 2, name: $name, order: 0, sortBy: recency, ascending: false
    show: { metadata: false, emptyGroups: false, sideChats: false, slack: true }
    collapsed: false, shown: true
  }
}

def main [
  script: path # honeycomb.nu
  areas: path # The areas as JSON.
  server?: path # hub/server.nu, to test the hub as well
  http_nu?: path # The http-nu binary that runs it.
  --mcp: path # mcp.nu, to test the MCP server as well
] {
  let script = ($script | path expand)
  let areas = ($areas | path expand)
  let home = ($env.HOME | path expand)
  # Not the app's own directory, so the commands write without checking that
  # the app is closed.
  let root = ($home | path join fixture Claude)
  let scope = "acct/org"
  let store = ($root | path join claude-code-sessions acct org)
  mkdir $store
  for folder in [Nix/dotfiles Research/kb .luvus/worktrees/kb/luvus-t1 elsewhere game] { mkdir ($home | path join $folder) }

  # key, directory under $HOME, archived, last activity, section. A luvus
  # worktree of ~/Research/kb belongs to Research too.
  let sessions = [
    [id folder archived active group];
    [a Nix/dotfiles false 100 cg-hosts]
    [b .luvus/worktrees/kb/luvus-t1 false 100 null]
    [c elsewhere false 100 null]
    [d Nix/dotfiles false 100 cg-ci]
    [e Nix/dotfiles false 100 cg-friends]
    [f Nix/dotfiles false 100 cg-mystery]
    [g gone false 100 cg-desktop]
    [h game true 50 cg-agents]
    [i game false 60 null]
  ] | append (1..7 | each {|n| { id: $"n($n)", folder: Nix/dotfiles, archived: false, active: $n, group: null } })
  for session in $sessions {
    {
      sessionId: $"local_($session.id)"
      cwd: ($home | path join $session.folder)
      isArchived: $session.archived
      lastActivityAt: $session.active
      title: $"session ($session.id)"
      bridgeSessionIds: (if $session.id == "a" { [session_old session_a] } else { [] })
    } | to json | save --force ($store | path join $"local_($session.id).json")
  }
  let groups = [
    { id: cg-hosts, name: "Hosts & Nix", mode: code }
    { id: cg-ci, name: "CI & landing", mode: code }
    { id: cg-friends, name: "Stuff for friends", mode: code }
    { id: cg-mystery, name: "Mystery", mode: code }
    { id: cg-desktop, name: "Desktop & terminal", mode: code }
    { id: cg-agents, name: "Agent tooling", mode: code }
  ]
  let assigned = ($sessions | where group != null | each {|session| { $"code:local_($session.id)": $session.group } } | reduce --fold {} {|it, acc| $acc | merge $it })
  let config = ($root | path join claude_desktop_config.json)
  {
    keep: "untouched"
    preferences: {
      other: 1
      epitaxyPrefs: {
        "dframe-code-sections": { $scope: { sections: (
          [(section pinned pinned "") (section routines routines "")]
          | append ($groups | each {|group| section $group.id manual $group.name | insert members [] })
          | append [(section sessions sessions "")]
        ) } }
        "dframe-group-scopes": { $scope: { groups: $groups, assignments: $assigned, order: { cg-ci: ["code:local_d"], cg-hosts: ["code:local_a"] } } }
      }
    }
  } | to json | save --force $config

  let planned = (^nu --no-config-file $script sidebar --json --config $config --root $root --areas $areas | complete)
  if $planned.exit_code != 0 { print $planned.stderr; exit 1 }
  let plan = ($planned.stdout | from json)
  let sections = ($plan.sections | get $scope | get sections)
  let scope_plan = ($plan.scopes | get $scope)
  let id_of = {|name| $scope_plan.groups | where name == $name | get 0.id }
  let group_of = {|session| $scope_plan.assignments | get --optional $"code:local_($session)" }
  let failures = [
    (expect "the sidebar is pinned, routines, the seven areas, kept sections, then the unfiled list" ($sections | get name) ["" "" Home Work Research Nix "AI & agents" XR Life Mystery ""])
    (expect "sections are numbered in order" ($sections | get order) (0..10 | each { $in }))
    (expect "an area reuses the first section it absorbs" (do $id_of Nix) cg-hosts)
    (expect "a section an area absorbs moves into it" (do $group_of d) cg-hosts)
    (expect "the absorbed section's order carries over" ($scope_plan.order | get cg-hosts | first 2) ["code:local_a" "code:local_d"])
    (expect "a section no area absorbs keeps its sessions" (do $group_of f) cg-mystery)
    (expect "an unfiled session joins its folder's area" (do $group_of b) (do $id_of Research))
    (expect "an unfiled session joins the area its project's sessions are in" (do $group_of i) cg-agents)
    (expect "a session with no area stays unfiled" (do $group_of c) null)
    (expect "a new area gets a section of its own" ((do $id_of Work) | str starts-with "cg-") true)
    (expect "absorbed sections are gone" ($scope_plan.groups | get name | where $it in ["Hosts & Nix" "CI & landing"]) [])
  ] | flatten

  let listed = (^nu --no-config-file $script sessions --json --config $config --root $root --areas $areas | complete)
  if $listed.exit_code != 0 { print $listed.stderr; exit 1 }
  let live = ($listed.stdout | from json)
  let nix = ($live | where area == nix | sort-by active --reverse)
  let failures = $failures | append ([
    (expect "archived sessions are not counted" ($live | where title == "session h") [])
    (expect "a session whose directory is gone is marked" ($live | where gone | get title) ["session g"])
    (expect "nix keeps its six most recently active" ($nix | where not beyond | length) 6)
    (expect "the rest of nix is past six" ($nix | where beyond | get title) ["session n3" "session n2" "session n1"])
  ] | flatten)

  # Applying writes the plan and keeps everything else in the file.
  let applied = (^nu --no-config-file $script sidebar --apply --config $config --root $root --areas $areas | complete)
  let written = (open $config)
  let failures = $failures | append ([
    (expect "--apply writes a config that is not the app's own" $applied.exit_code 0)
    (expect "--apply keeps the rest of the file" [$written.keep $written.preferences.other] ["untouched" 1])
    (expect "--apply writes the sections" ($written.preferences.epitaxyPrefs."dframe-code-sections" | get $scope | get sections | get name) ($sections | get name))
    (expect "--apply keeps a backup" (glob $"($config).*.honeycomb" | length) 1)
  ] | flatten)

  let archived = (^nu --no-config-file $script sessions --archive --config $config --root $root --areas $areas | complete)
  let failures = $failures | append ([
    (expect "--archive archives the marked sessions" (["g" "n1" "n2" "n3"] | each {|id| open ($store | path join $"local_($id).json") | get isArchived }) [true true true true])
    (expect "--archive leaves the rest" (open ($store | path join local_a.json) | get isArchived) false)
  ] | flatten)

  # The phone's snapshot: live sessions and hub notes by area.
  let kb = ($home | path join Research kb)
  "# Nix\n\n- [Alpha](alpha.md) — the first\n- plain `code` — the second\n  - nested, not listed\n" | save --force ($kb | path join 40-49-nix.md)
  let snapshot = (^nu --no-config-file $script flower --config $config --root $root --areas $areas --kb $kb | complete)
  if $snapshot.exit_code != 0 { print $snapshot.stderr; exit 1 }
  let flower = ($snapshot.stdout | from json)
  let nix_area = ($flower.areas | where name == nix | get 0)
  let failures = $failures | append ([
    (expect "the snapshot lists the seven areas in order" ($flower.areas | get name) [home work research nix ai xr life])
    (expect "an area counts its live sessions" $nix_area.kinds.sessions.total 6)
    (expect "a Remote Control session links to claude.ai" ($nix_area.kinds.sessions.items | where id == "code:local_a" | get 0.link) "https://claude.ai/code/session_a")
    (expect "an area lists its hub's top-level notes" ($nix_area.kinds.notes.items | get title) ["Alpha" "plain code"])
    (expect "sessions with no area are unfiled" ($flower.unfiled.sessions.items | get id | sort) ["code:local_c" "code:local_f"])
  ] | flatten)

  # Actions queued on the phone.
  let actions = ($home | path join actions.json)
  [
    { id: "1", kind: archive, target: "code:local_d" }
    { id: "2", kind: file, target: "code:local_c", area: xr }
    { id: "3", kind: file, target: "code:local_missing", area: xr }
    { id: "4", kind: file, target: "code:local_a", area: nowhere }
  ] | to json | save --force $actions
  let applied = (^nu --no-config-file $script hub apply $actions --config $config --root $root --areas $areas | complete)
  if $applied.exit_code != 0 { print $applied.stderr; exit 1 }
  let outcomes = ($applied.stdout | from json)
  let scope_now = (open $config | get preferences.epitaxyPrefs."dframe-group-scopes" | get $scope)
  let xr = ($scope_now.groups | where name == XR | get 0.id)
  let failures = $failures | append ([
    (expect "each action has an outcome" ($outcomes | get ok) [true true false false])
    (expect "a missing session is reported" ($outcomes | get 2.note) "no such session")
    (expect "archiving archives the session" (open ($store | path join local_d.json) | get isArchived) true)
    (expect "filing assigns the session to the area" ($scope_now.assignments | get "code:local_c") $xr)
    (expect "filing puts the session first in its section" ($scope_now.order | get $xr | first) "code:local_c")
  ] | flatten)

  let failures = $failures | append (if $server == null { [] } else { hub-tests $server $http_nu $home })
  let failures = $failures | append (prune-tests $script $home)

  let failures = $failures | append (if $mcp == null { [] } else {
    let expected = (^nu --no-config-file $script sessions --json --config $config --root $root --areas $areas | complete | get stdout | from json)
    mkdir ($home | path join .config)
    cp -r $root ($home | path join .config Claude)
    mcp-tests ($mcp | path expand) $script $areas $home $expected
  })

  if ($failures | is-not-empty) {
    print $"\n($failures | length) failed"
    exit 1
  }
}
