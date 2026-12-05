# Honeycomb

Working memory holds about six things. Honeycomb makes that a rule: **no
collection a person navigates holds more than six members.** When a seventh
arrives, the collection gains a level instead: its members are grouped under
a new, named abstraction, or one of them is retired.

This flake holds the model and the tools that keep it:

| Output                 | What it is                                                  |
| ---------------------- | ----------------------------------------------------------- |
| `lib`                  | the arithmetic, keys, areas and audit (`nix/default.nix`)   |
| `lib.comb`             | counters for a repository's collections (`nix/comb.nix`)    |
| `packages.honeycomb`      | the `honeycomb` command and its MCP server (`runtime`)            |
| `packages.opencode-plugin`| the OpenCode 2 plugin and desktop GUI (`.opencode/plugins/honeycomb`) |
| `overlays.default`        | the same command, built from the consumer's `pkgs`                |
| `nixosModules.hub`        | the phone's hub on loopback (`runtime/hub`)                       |
| `checks`                  | the arithmetic's tests, runtime tests, OpenCode plugin, own comb  |

The [dotfiles](https://github.com/schlich/dotfiles) are its main consumer:
niri's binds, the input stack and the flake's input groups are built on it.

## The cell

A hexagon has six neighbours, so a collection is a cell with its members
seated around it. Members can be cells themselves, which makes every domain a
tree that is six wide at most:

| Levels | Leaves it can hold |
| ------ | ------------------ |
| 1      | 6                  |
| 2      | 36                 |
| 3      | 216                |

Three levels are enough for anything a desktop holds, including niri's 169
binds.

## Six directions, a stack and two depths

The same ten keys move through every tree. On a staggered keyboard the six
direction keys ring `J` and `K`, the way a cell's neighbours ring it, with
`I` and `O` just above:

```text
   Y   U  I  O        nw  ne  in  out
 H  J K  L           w  down up  e
   N   M              sw  se
```

- `H` `L` `Y` `U` `N` `M` select the member in that direction.
- `J` and `K` step down and up whatever is stacked.
- `I` goes into the selected member; `O` goes back out to its parent.

A path of directions is an address: `se`, then `e`, names one leaf for good,
so a place can be learned by hand, not by reading a list.

## Three axes

Three axes cross a cell, a third of a turn apart, and each is a pair of
opposite keys. A context puts one independent way of moving on each, so its
dimensions never share a key:

```text
        y+   z-            Y   U
     x-    ·    x+       H   ·   L
        z+   y-            N   M
```

| Axis | On the ring | Reads as       | Said plainly | In niri   | In a repository             |
| ---- | ----------- | -------------- | ------------ | --------- | --------------------------- |
| x    | `H`, `L`    | left and right | `H`, `L`     | window    | the topics beside this one  |
| y    | `Y`, `M`    | up and down    | `K`, `J`     | workspace | the changes of one topic    |
| z    | `N`, `U`    | in and out     | `I`, `O`     | monitor   | a change's files, or out to |
|      |             |                |              |           | the other working copies    |

Each axis has two spellings: its pair on the ring, and the plain pair for
left and right, up and down, in and out. The niri column is the example the
axes were drawn from; niri's binds do not follow it yet.

In a repository the three never mix. Topics sit side by side on trunk, so
moving between them is left and right. A topic's changes stack on one
another, child above parent as `jj log` draws them, so `jj next` is up and
`jj prev` is down. In goes from a change to what it touches; out goes from a
working copy to the others, one per task. Each of the three holds six at
most: six open topics, six changes to a topic, six working copies. The
limits are per project: each repository has its own six topics, six tasks
and six workspaces, whatever the others hold.

## While work is under way

A comb in a flake counts what is written down. What accumulates while
work is under way is counted by the `honeycomb` command, in any Git
repository:

- `honeycomb comb` counts the open topics (branches trunk does not hold
  yet), the stray changes (in a Jujutsu repository, changes off trunk that no
  bookmark or workspace leads to, which no other count sees), the task
  worktrees, this repository's open luvus tasks and the luvus workspaces open
  in any of its checkouts, and Claude's live sessions in each area, and says
  which pass six. Another project's tasks and workspaces count only there.
- `honeycomb prune` lists what trunk already holds: the delivered branches
  with their worktrees, worktrees left on no branch at a delivered commit,
  and leases that finished luvus tasks still hold. `--yes` removes them and
  closes the luvus workspaces open on them. It leaves a worktree with
  uncommitted work, or one luvus says is in use. A delivery tool can run it
  last, so nothing it delivered stays behind.
- `jj topics` lists the same open topics in a Jujutsu repository.

`honeycomb-mcp` (`runtime/mcp.nu`) offers the same command to agents as an
MCP server over stdio, so an agent can check the counts before it starts
another topic. Its five tools are `comb`, `prune`, `sessions`, `sidebar` and
`flower`. Each runs the command in its own process, in the project the client
opened or in a `directory` the call names. Only `prune` can change anything,
and only when it is called with `yes`. Writing the sidebar and archiving
sessions stay in the terminal, since the Claude desktop app has to be closed
for both. To register it with Claude Code:

```nu
claude mcp add --scope user honeycomb -- honeycomb-mcp
```

### OpenCode

The OpenCode 2 plugin in `.opencode/plugins/honeycomb` gives the agent the
same five tools (`honeycomb_comb`, `honeycomb_prune`, `honeycomb_sessions`,
`honeycomb_sidebar`, `honeycomb_flower`, skipped if a `honeycomb` MCP server
is already configured) and adds a **Honeycomb** desktop GUI panel (`mod+shift+h`,
`/honeycomb`) and an over-six composer pill:

- **Comb** (`1`): seats this repository's six collections (open topics,
  stray changes, worktrees, open tasks, luvus workspaces, and prunable
  delivered items) around the repo centre; drill in with `h l y u n m` / `i`,
  back out with `o` / `Esc`, page with `j` / `k`, and prune delivered items
  with `p`.
- **Areas** (`2`): the seven-area flower (Home at the centre and the six areas
  around it) with each area's sessions, tasks, windows and notes.
- **Composer pill**: appears above the composer only when a repository
  collection passes six, listing the over-six counts and opening the panel.

Install globally from the flake (with `honeycomb` baked in, so nothing is
needed on `PATH`):

```sh
nix build github:schlich/honeycomb#opencode-plugin -o ~/.config/opencode/plugins/honeycomb
```

Or build from a checkout (`npm ci && npm run build` in `opencode-gui/`) and
list `.opencode/plugins/honeycomb` under `plugins` in
`~/.config/opencode/opencode.json`.

## Seven areas

Work is filed under seven areas, `areas` in `default.nix`: home at the
centre and six around it, the same flower as one cell and its neighbours.
Every tool that groups work groups it by these, so one map serves them all:

| Area        | Cell   | niri (Mod+Alt) | Knowledge base hub | Claude sidebar |
| ----------- | ------ | -------------- | ------------------ | -------------- |
| Home        | centre | I              | `index`            | Home           |
| Work        | e      | L              | `work`             | Work           |
| Research    | se     | M              | `research`         | Research       |
| Nix         | sw     | N              | `nix`              | Nix            |
| AI & agents | w      | H              | `ai`               | AI & agents    |
| XR          | nw     | Y              | `xr`               | XR             |
| Life        | ne     | U              | `personal`         | Life           |

Each area but home has one folder at the top of `~` (`~/Work`, `~/Research`,
`~/Nix`, `~/AI`, `~/XR`, `~/Life`), holding its projects at `~/AREA/NAME`
and parked ones in `~/AREA/.parked`; home is `~` itself. In the dotfiles,
niri seats each area on its direction (`niri/binds.nix`) and opens it in the
area's folder (`niri/session.nu`). Claude's sidebar mirrors the
flower on the in-out axis: pinned sessions, then the seven areas, then the
unfiled list, which is the outward side where new sessions arrive.

- `honeycomb sidebar` shows the sidebar refiled by area, and `--apply`
  writes it, keeping a copy of the old file, while the Claude desktop app is
  closed. The sections an area `absorbs` merge into it. An unfiled session
  joins the area whose folder holds its directory, else the area most of its
  project's filed sessions are in, so dragging one session into a section
  files its project from then on.
- `honeycomb sessions` lists each area's live sessions and the ones to
  archive: those whose directory is gone, and those past the sixth most
  recently active in their area. `--archive` archives them, also with the
  app closed.

## On the phone

The hub (`runtime/hub`, `nixosModules.hub`) shows the flower on a phone: a
page served on loopback, which the host publishes to its tailnet with
Tailscale Serve, that installs to the home screen. A workstation sends it a
snapshot every minute (`honeycomb hub sync` with `HONEYCOMB_HUB` set, from a
user timer); `honeycomb flower` prints one.

Each screen is one cell and up to six around it. Areas hold their kinds of
things (sessions, tasks, windows on the area's niri workspace, the hub's
notes), and each kind holds its items, six at a time, most recent first. The
phone's own gestures are the three axes:

| Axis       | Gesture                                            | Keys        |
| ---------- | -------------------------------------------------- | ----------- |
| in / out   | tap, a flick from the centre, spread / back, pinch | I / O Esc   |
| left/right | swipe sideways: the next area, kind or item        | ← →         |
| up / down  | swipe up or down: the next six of a long list      | J / K       |
| the six    | flick from the centre toward a neighbour           | H L Y U N M |

Selecting an item is the SELECT mode, shown in the mode chip, with its
actions around it; back returns to NORMAL. Each direction's destination is
named on the screen edge it points to. A session can be opened in Claude
(when it runs under Remote Control), filed into another area or archived.
Filing and archiving queue on the hub and the workstation applies them at its next
sync while the Claude desktop app is closed; until then the phone shows
them as waiting and can cancel them.

The tiling is that three-dimensional space seen along its diagonal. One step
along each of the three axes together returns to where it started, which is
why three dimensions fit on a flat ring of six keys. So the same move can be
made two ways: as a direction on the tiling, or as a signed step along
left-right, up-down or in-out. `project` turns a point of space into a cell
and `lift` turns a cell back into the nearest point.

`rotate` turns the view by a third: what moved along x now moves along z,
and so on round, and the same keys reach another dimension. A context with
more than three ways to move rotates between them, three at a time, and
never grows a fourth axis.

## Select first, then act

Borrowed from Helix. A motion moves the selection or, in `SELECT`, extends
it; a verb then applies to whatever is selected. So a key is either a motion
or a verb, never both, and every verb works on every selection. The base mode
is `NORMAL` in every tool, and `Esc` returns to it.

Because a level never offers more than six members and a handful of verbs, a
tool's own hint line can always show all of them.

## Moving over the tiling

`nix/default.nix` holds the arithmetic, in axial coordinates on pointy-top
hexagons:

- `neighbors`, `distance`, `opposite`, and `turn` for single steps.
- `ring` and `spiral` for cycling outward from a cell, clockwise from east:
  the order "next" and "previous" follow.
- `route` for the shortest walk between two cells, as directions.
- `flower` and `resolve` for seating members and following an address.
- `crowded` and `depth` for finding cells over six and sizing their split.

## The comb

`lib.comb` (`nix/comb.nix`) counts a repository's collections, each as
`"kind:name" = count`:

- `directories { root; }` every directory's members, as `dir:PATH`;
- `flakeInputs ./flake.lock` the flake's inputs and each input group's, as
  `flake:PATH`;
- `cells PREFIX tree` each cell's members in a tree of cells;
- `matching PATTERN FILE` the lines of a file that match.

A directory is a cell too, and what it holds for itself is its centre, not
a member: what describes it, its manifest and lock, and what a forge or an
agent looks for at that path (`centre`: `README.md`, `AGENTS.md`,
`CLAUDE.md`, `flake.nix`, `flake.lock`, `default.nix`, `devenv.nix`,
`devenv.yaml`, `devenv.lock`, `.github`, `.agents`). The centre takes no
seat, the way home sits inside the six areas, but a directory in it is still
counted in turn. Other hidden entries are left out. A repository changes
either list with `directories { root; centre = comb.centre ++ [ "LICENSE" ]; }`,
or seats a hidden entry with `hiddenButCounted`; `seating` shows how one
directory's entries are sorted.

A repository merges the counts that apply to it and compares them with its
baseline of debts, using `audit`, `clean`, `report` and `growth`:

```nix
let
  honeycomb = inputs.honeycomb.lib;
  result = honeycomb.audit {
    comb =
      honeycomb.comb.directories { root = ./.; } // honeycomb.comb.flakeInputs ./flake.lock;
    baseline = import ./baseline.nix;
  };
in
assert lib.assertMsg (honeycomb.clean result) (honeycomb.report result);
lib.warnIf (result.grown != { }) "grew: ${honeycomb.growth result}" result
```

The check fails when:

- a collection passes six without an entry in the baseline; or
- a recorded collection shrinks or is paid off and its entry was not updated.

A recorded collection that grows only prints an evaluation warning, so work
elsewhere is not blocked while that collection waits for its regrouping.
Once a collection is regrouped and its entry removed, the limit is firm.

The baseline is therefore the list of debts. Pay one off by grouping its
members under names a person would look for, not by splitting files
alphabetically. This repository's own comb has no debts.

Collections that only exist at runtime (branches, worktrees, agent sessions,
luvus tasks, windows in a workspace) are not in a flake, so a static comb
cannot see them; the `honeycomb` command counts those.
