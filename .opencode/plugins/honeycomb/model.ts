// Pure data model, hex geometry, and view builders for the Honeycomb OpenCode
// plugin. Every direction, key, and limit matches `nix/default.nix` and the
// phone hub (`runtime/hub/hub.js`): six neighbours clockwise from east, the
// six direction keys h l y u n m, j/k for the stack, and i/o for in and out.

export const LIMIT = 6

export type Direction = "e" | "se" | "sw" | "w" | "nw" | "ne"
export const COMPASS: readonly Direction[] = ["e", "se", "sw", "w", "nw", "ne"]

export const AXIAL: Readonly<Record<Direction, readonly [number, number]>> = {
  e: [1, 0],
  se: [0, 1],
  sw: [-1, 1],
  w: [-1, 0],
  nw: [0, -1],
  ne: [1, -1],
}

/** Keyboard key for each direction, from `nix/default.nix`. */
export const DIR_KEY: Readonly<Record<Direction, string>> = {
  e: "l",
  se: "m",
  sw: "n",
  w: "h",
  nw: "y",
  ne: "u",
}

/** Reverse map: key pressed -> hex direction. */
export const KEY_DIR: Readonly<Record<string, Direction>> = {
  l: "e",
  m: "se",
  n: "sw",
  h: "w",
  y: "nw",
  u: "ne",
}

export const ARROW: Readonly<Record<Direction, string>> = {
  e: "→",
  se: "↘",
  sw: "↙",
  w: "←",
  nw: "↖",
  ne: "↗",
}

// ---- Data returned by `honeycomb` ------------------------------------------

export interface CombCollection {
  readonly collection: string
  readonly count: number
  readonly members: readonly string[]
  readonly over: boolean
}

export interface Comb {
  readonly limit: number
  readonly collections: readonly CombCollection[]
  readonly delivered: readonly string[]
  readonly leftover_worktrees: readonly string[]
  readonly stale_leases: readonly string[]
}

export interface FlowerSession {
  readonly id: string
  readonly title: string
  readonly active: number
  readonly gone: boolean
  readonly link: string | null
}

export interface FlowerFile {
  readonly added: string | number
  readonly removed: string | number
  readonly path: string
}

export interface FlowerTask {
  readonly id: string
  readonly title: string
  readonly status: string
  readonly branch: string
  readonly files: readonly FlowerFile[]
  readonly changed: number
}

export interface FlowerWindow {
  readonly id: number
  readonly title: string
  readonly app: string
}

export interface FlowerNote {
  readonly title: string
}

export interface FlowerKind<T> {
  readonly total: number
  readonly items: readonly T[]
}

export type KindKey = "sessions" | "tasks" | "windows" | "notes"

export interface FlowerArea {
  readonly name: string
  readonly title: string
  readonly cell: "centre" | Direction
  readonly kinds: Readonly<Partial<Record<KindKey, FlowerKind<unknown>>>>
}

export interface Flower {
  readonly version: number
  readonly limit: number
  readonly generated: string
  readonly host: string
  readonly areas: readonly FlowerArea[]
  readonly unfiled?: {
    readonly sessions?: FlowerKind<FlowerSession>
    readonly tasks?: FlowerKind<FlowerTask>
  }
}

export interface State {
  readonly directory: string
  readonly repoRoot: string | null
  readonly comb: Comb | null
  readonly combError: string | null
  readonly flower: Flower | null
  readonly flowerError: string | null
  readonly fetchedAt: number
}

export interface OverItem {
  readonly collection: string
  readonly count: number
  readonly limit: number
}

export interface Summary {
  readonly limit: number
  readonly hasComb: boolean
  readonly over: readonly OverItem[]
  readonly repoOver: readonly OverItem[]
  readonly prunable: number
  readonly areaOver: number
}

// ---- Navigation routes -----------------------------------------------------

export type Tab = "comb" | "areas"

export type CombSlot = "topics" | "strays" | "worktrees" | "tasks" | "workspaces" | "prunable"

export type Route =
  | { readonly tab: "comb"; readonly slot?: CombSlot; readonly page?: number; readonly item?: string }
  | {
      readonly tab: "areas"
      readonly area?: string
      readonly kind?: KindKey
      readonly page?: number
      readonly item?: string
      readonly sub?: "files"
    }

export type CellEffect =
  | { readonly kind: "navigate"; readonly route: Route }
  | { readonly kind: "copy"; readonly text: string; readonly label: string }
  | { readonly kind: "openExternal"; readonly url: string }
  | { readonly kind: "reveal"; readonly path: string }
  | { readonly kind: "prune" }

export interface Cell {
  readonly label: string
  readonly sub?: string
  readonly sub2?: string
  readonly over?: boolean
  readonly dim?: boolean
  readonly tone?: "ok" | "warn" | "error"
  readonly effect?: CellEffect
}

export interface Crumb {
  readonly label: string
  readonly route: Route
}

export interface DetailRow {
  readonly id: string
  readonly label: string
  readonly detail?: string
  readonly copy?: string
  readonly route?: Route
}

export interface View {
  readonly tab: Tab
  readonly mode: "NORMAL" | "SELECT"
  readonly title: string
  readonly crumbs: readonly Crumb[]
  readonly centre: Cell | null
  readonly ring: Readonly<Partial<Record<Direction, Cell>>>
  readonly sideways?: { readonly prev: Route; readonly next: Route; readonly what: string }
  readonly stack?: { readonly up?: Route; readonly down?: Route; readonly page: number; readonly pages: number }
  readonly details: readonly DetailRow[]
  readonly note?: string
  readonly outward?: { readonly label: string; readonly route: Route }
  readonly canPrune: boolean
}

// ---- Geometry & formatting -------------------------------------------------

const SQRT3 = Math.sqrt(3)

export function centreOf(direction: Direction | null): readonly [number, number] {
  if (!direction) return [0, 0]
  const [q, r] = AXIAL[direction]
  return [SQRT3 * (q + r / 2), 1.5 * r]
}

export function hexPoints(cx: number, cy: number, size = 0.94): string {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 180) * (60 * i - 90)
    return `${(cx + size * Math.cos(angle)).toFixed(3)},${(cy + size * Math.sin(angle)).toFixed(3)}`
  }).join(" ")
}

export function wrap(text: string, width = 12, lines = 2): string[] {
  const words = String(text).trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return [""]
  const out: string[] = [""]
  for (const word of words) {
    const line = out[out.length - 1]
    if (!line) out[out.length - 1] = word
    else if ((line + " " + word).length <= width) out[out.length - 1] = `${line} ${word}`
    else out.push(word)
  }
  const kept = out.slice(0, lines).map((line) => (line.length > width + 2 ? `${line.slice(0, width)}…` : line))
  if (out.length > lines) kept[lines - 1] = kept[lines - 1].replace(/…?$/, "…")
  return kept
}

export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`

export function ago(ms: number | undefined, now = Date.now()): string {
  if (!ms) return ""
  const minutes = Math.max(0, Math.round((now - ms) / 60_000))
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  return hours < 48 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`
}

// ---- Comb helpers --------------------------------------------------------

interface CombSlotDef {
  readonly slot: CombSlot
  readonly cell: Direction
  readonly collection: string
  readonly title: string
  readonly one: string
}

export const COMB_SLOTS: readonly CombSlotDef[] = [
  { slot: "topics", cell: "e", collection: "open topics", title: "Topics", one: "topic" },
  { slot: "strays", cell: "se", collection: "stray changes", title: "Strays", one: "stray" },
  { slot: "worktrees", cell: "sw", collection: "worktrees", title: "Worktrees", one: "worktree" },
  { slot: "tasks", cell: "w", collection: "open tasks", title: "Tasks", one: "task" },
  { slot: "workspaces", cell: "nw", collection: "luvus workspaces", title: "Workspaces", one: "workspace" },
  { slot: "prunable", cell: "ne", collection: "prunable", title: "Prunable", one: "item" },
]

export const KINDS: readonly { readonly key: KindKey; readonly title: string; readonly cell: Direction; readonly one: string }[] = [
  { key: "sessions", title: "Sessions", cell: "e", one: "session" },
  { key: "tasks", title: "Tasks", cell: "se", one: "task" },
  { key: "windows", title: "Windows", cell: "sw", one: "window" },
  { key: "notes", title: "Notes", cell: "w", one: "note" },
]

export function prunableItems(comb: Comb | null): DetailRow[] {
  if (!comb) return []
  return [
    ...comb.delivered.map((branch) => ({
      id: `branch:${branch}`,
      label: branch,
      detail: "delivered branch",
      copy: branch,
    })),
    ...comb.leftover_worktrees.map((wt) => ({
      id: `worktree:${wt}`,
      label: wt.split("/").filter(Boolean).at(-1) ?? wt,
      detail: `detached · ${wt}`,
      copy: wt,
    })),
    ...comb.stale_leases.map((lease) => ({
      id: `lease:${lease}`,
      label: lease,
      detail: "stale lease",
      copy: lease,
    })),
  ]
}

export function summarize(state: State): Summary {
  const limit = state.comb?.limit ?? state.flower?.limit ?? LIMIT
  const collections = state.comb?.collections ?? []
  const over = collections
    .filter((row) => row.over)
    .map((row) => ({ collection: row.collection, count: row.count, limit }))
  const repoOver = over.filter((row) => !row.collection.startsWith("Claude sessions"))
  const prunable = prunableItems(state.comb).length
  let areaOver = 0
  for (const area of state.flower?.areas ?? []) {
    for (const kind of KINDS) {
      if (kind.key === "notes") continue
      const total = area.kinds?.[kind.key]?.total ?? 0
      if (total > limit) areaOver += 1
    }
  }
  return {
    limit,
    hasComb: state.comb !== null,
    over,
    repoOver,
    prunable,
    areaOver,
  }
}

export function heading(summary: Summary): string {
  const parts: string[] = []
  if (summary.hasComb) {
    if (summary.repoOver.length > 0) parts.push(`${summary.repoOver.length} over ${summary.limit}`)
    else parts.push(`all ≤ ${summary.limit}`)
    if (summary.prunable > 0) parts.push(`${summary.prunable} prunable`)
  } else if (summary.areaOver > 0) {
    parts.push(`${summary.areaOver} area${summary.areaOver === 1 ? "" : "s"} over ${summary.limit}`)
  } else {
    parts.push("7 areas")
  }
  return parts.join(" · ")
}

export function depthOf(route: Route): number {
  if (route.tab === "comb") {
    if (!route.slot) return 0
    if (!route.item) return 1
    return 2
  }
  if (!route.area) return 0
  if (!route.kind) return 1
  if (!route.item) return 2
  if (route.sub) return 4
  return 3
}

export function parentOf(route: Route): Route | null {
  if (route.tab === "comb") {
    if (route.item) return { tab: "comb", slot: route.slot, page: route.page ?? 1 }
    if (route.slot) return { tab: "comb" }
    return null
  }
  if (route.sub) return { tab: "areas", area: route.area, kind: route.kind, page: route.page ?? 1, item: route.item }
  if (route.item) return { tab: "areas", area: route.area, kind: route.kind, page: route.page ?? 1 }
  if (route.kind) return { tab: "areas", area: route.area }
  if (route.area) return { tab: "areas" }
  return null
}

function stepList<T>(list: readonly T[], current: T, by: number): T | null {
  if (list.length <= 1) return null
  const idx = list.indexOf(current)
  if (idx < 0) return null
  return list[(idx + by + list.length) % list.length]
}

// ---- Comb view builder ---------------------------------------------------

function membersForSlot(comb: Comb, slot: CombSlot): DetailRow[] {
  if (slot === "prunable") return prunableItems(comb)
  const def = COMB_SLOTS.find((s) => s.slot === slot)
  const row = comb.collections.find((c) => c.collection === def?.collection)
  return (row?.members ?? []).map((member, index) => {
    const id = `${slot}:${index}:${member}`
    if (slot === "strays") {
      const space = member.indexOf(" ")
      const change = space > 0 ? member.slice(0, space) : member
      const desc = space > 0 ? member.slice(space + 1) : ""
      return { id, label: change, detail: desc || undefined, copy: change }
    }
    return { id, label: member, copy: member }
  })
}

function buildCombView(state: State, route: Extract<Route, { tab: "comb" }>): View {
  const repoName = (state.repoRoot ?? state.directory).split("/").filter(Boolean).at(-1) ?? state.directory
  const crumbs: Crumb[] = [{ label: "Comb", route: { tab: "comb" } }]
  const comb = state.comb

  if (!comb) {
    return {
      tab: "comb",
      mode: "NORMAL",
      title: "Comb",
      crumbs,
      centre: {
        label: repoName,
        sub: "no git repo",
        sub2: "switch to Areas (2)",
        dim: true,
        effect: { kind: "navigate", route: { tab: "areas" } },
      },
      ring: {},
      details: [],
      note: state.combError ?? "No Git repository with main or master here.",
      canPrune: false,
    }
  }

  const limit = comb.limit || LIMIT
  const prunable = prunableItems(comb)
  const summary = summarize(state)

  // Depth 0: the 6 repository collections ringing the repo centre.
  if (!route.slot) {
    const ring: Partial<Record<Direction, Cell>> = {}
    for (const def of COMB_SLOTS) {
      if (def.slot === "prunable") {
        const count = prunable.length
        ring[def.cell] = {
          label: def.title,
          sub: count ? `${count} on trunk` : "clean",
          dim: count === 0,
          tone: count > 0 ? "warn" : "ok",
          effect: count > 0 ? { kind: "navigate", route: { tab: "comb", slot: "prunable", page: 1 } } : undefined,
        }
        continue
      }
      const row = comb.collections.find((c) => c.collection === def.collection)
      const count = row?.count ?? 0
      const over = row?.over ?? count > limit
      ring[def.cell] = {
        label: def.title,
        sub: `${count} of ${limit}`,
        over,
        dim: count === 0,
        tone: over ? "error" : count > 0 ? "ok" : undefined,
        effect: count > 0 ? { kind: "navigate", route: { tab: "comb", slot: def.slot, page: 1 } } : undefined,
      }
    }

    const firstPopulated = COMB_SLOTS.find((def) => membersForSlot(comb, def.slot).length > 0)
    const claudeOver = summary.over.filter((item) => item.collection.startsWith("Claude sessions"))
    const details: DetailRow[] = [
      ...summary.repoOver.map((item) => ({
        id: `over:${item.collection}`,
        label: `${item.collection}: ${item.count} of ${item.limit}`,
        detail: "over six — finish, park or abandon one first",
      })),
      ...claudeOver.map((item) => ({
        id: `over:${item.collection}`,
        label: `${item.collection}: ${item.count} of ${item.limit}`,
        detail: "archive in `honeycomb sessions`",
        route: { tab: "areas" } as Route,
      })),
    ]

    return {
      tab: "comb",
      mode: "NORMAL",
      title: `Comb · ${repoName}`,
      crumbs,
      centre: {
        label: repoName,
        sub: summary.repoOver.length > 0 ? `${summary.repoOver.length} over ${limit}` : `all ≤ ${limit}`,
        sub2: prunable.length > 0 ? `${prunable.length} prunable` : undefined,
        over: summary.repoOver.length > 0,
        tone: summary.repoOver.length > 0 ? "error" : "ok",
        effect: firstPopulated ? { kind: "navigate", route: { tab: "comb", slot: firstPopulated.slot, page: 1 } } : undefined,
      },
      ring,
      details,
      note:
        summary.repoOver.length > 0
          ? "Over six: finish, park or abandon one before starting another."
          : prunable.length > 0
            ? `${plural(prunable.length, "item")} already on trunk — press p or open Prunable.`
            : "Every repository collection is within six.",
      canPrune: prunable.length > 0,
    }
  }

  const def = COMB_SLOTS.find((s) => s.slot === route.slot) ?? COMB_SLOTS[0]
  const list = membersForSlot(comb, def.slot)
  const pages = Math.max(1, Math.ceil(list.length / LIMIT))
  const page = Math.min(Math.max(route.page ?? 1, 1), pages)
  const slotRoute: Route = { tab: "comb", slot: def.slot, page }
  crumbs.push({ label: def.title, route: slotRoute })

  const activeSlots = COMB_SLOTS.filter((s) => membersForSlot(comb, s.slot).length > 0 || s.slot === def.slot).map(
    (s) => s.slot,
  )
  const prevSlot = stepList(activeSlots, def.slot, -1)
  const nextSlot = stepList(activeSlots, def.slot, 1)

  // Depth 1: up to 6 members of the chosen collection around the centre.
  if (!route.item) {
    const slice = list.slice((page - 1) * LIMIT, page * LIMIT)
    const ring: Partial<Record<Direction, Cell>> = {}
    slice.forEach((member, i) => {
      ring[COMPASS[i]] = {
        label: member.label,
        sub: member.detail,
        effect: { kind: "navigate", route: { tab: "comb", slot: def.slot, page, item: member.id } },
      }
    })
    const over = def.slot !== "prunable" && list.length > limit
    return {
      tab: "comb",
      mode: "NORMAL",
      title: `${def.title} · ${repoName}`,
      crumbs,
      centre: {
        label: def.title,
        sub: def.slot === "prunable" ? `${list.length} on trunk` : `${list.length} of ${limit}`,
        sub2: pages > 1 ? `page ${page} of ${pages}` : undefined,
        over,
        effect:
          def.slot === "prunable" && list.length > 0
            ? { kind: "prune" }
            : slice[0]
              ? { kind: "navigate", route: { tab: "comb", slot: def.slot, page, item: slice[0].id } }
              : undefined,
      },
      ring,
      sideways:
        prevSlot && nextSlot && prevSlot !== def.slot
          ? {
              prev: { tab: "comb", slot: prevSlot, page: 1 },
              next: { tab: "comb", slot: nextSlot, page: 1 },
              what: "collection",
            }
          : undefined,
      stack:
        pages > 1
          ? {
              up: page > 1 ? { tab: "comb", slot: def.slot, page: page - 1 } : undefined,
              down: page < pages ? { tab: "comb", slot: def.slot, page: page + 1 } : undefined,
              page,
              pages,
            }
          : undefined,
      details: slice.map((item) => ({
        ...item,
        route: { tab: "comb", slot: def.slot, page, item: item.id },
      })),
      note:
        def.slot === "prunable"
          ? "Press i or p to prune delivered branches, detached worktrees, and stale leases."
          : def.slot === "strays"
            ? "Stray changes sit on no bookmark or workspace: give each a task or abandon it."
            : undefined,
      canPrune: prunable.length > 0,
    }
  }

  // Depth 2: SELECT mode for one member — its verbs sit around it.
  const selected = list.find((m) => m.id === route.item)
  if (!selected) {
    return {
      tab: "comb",
      mode: "NORMAL",
      title: def.title,
      crumbs,
      centre: {
        label: "No longer here",
        sub: "pruned or finished",
        effect: { kind: "navigate", route: slotRoute },
      },
      ring: {},
      details: [],
      canPrune: prunable.length > 0,
    }
  }

  crumbs.push({ label: selected.label, route })
  const ring: Partial<Record<Direction, Cell>> = {}
  if (selected.copy) {
    ring.e = {
      label: "Copy",
      sub: def.one,
      effect: { kind: "copy", text: selected.copy, label: selected.label },
    }
  }
  if (def.slot === "prunable" && selected.id.startsWith("worktree:") && selected.copy) {
    ring.se = {
      label: "Reveal",
      sub: "folder",
      effect: { kind: "reveal", path: selected.copy },
    }
  }
  if (def.slot === "prunable") {
    ring.sw = {
      label: "Prune all",
      sub: `${prunable.length} on trunk`,
      tone: "warn",
      effect: { kind: "prune" },
    }
  }

  const index = list.indexOf(selected)
  const siblingRoute = (by: number): Route => {
    const next = list[(index + by + list.length) % list.length]
    const nextIdx = list.indexOf(next)
    return { tab: "comb", slot: def.slot, page: Math.floor(nextIdx / LIMIT) + 1, item: next.id }
  }

  return {
    tab: "comb",
    mode: "SELECT",
    title: selected.label,
    crumbs,
    centre: {
      label: selected.label,
      sub: selected.detail ?? def.title,
    },
    ring,
    sideways: list.length > 1 ? { prev: siblingRoute(-1), next: siblingRoute(1), what: def.one } : undefined,
    details: [selected],
    canPrune: prunable.length > 0,
  }
}

// ---- Areas (7-area flower) view builder ------------------------------------

function totalOf(area: FlowerArea | null, kind: KindKey): number {
  return area?.kinds?.[kind]?.total ?? 0
}

function itemsOf<T>(area: FlowerArea | null, kind: KindKey): readonly T[] {
  return (area?.kinds?.[kind]?.items as readonly T[] | undefined) ?? []
}

function findArea(flower: Flower, name: string): FlowerArea | null {
  if (name === "unfiled") {
    if (!flower.unfiled) return null
    return {
      name: "unfiled",
      title: "Unfiled",
      cell: "centre",
      kinds: flower.unfiled,
    }
  }
  return flower.areas.find((a) => a.name === name) ?? null
}

function areaCell(area: FlowerArea, limit: number): Cell {
  const sessions = totalOf(area, "sessions")
  const tasks = totalOf(area, "tasks")
  const windows = totalOf(area, "windows")
  const notes = totalOf(area, "notes")
  const rest = [
    tasks ? plural(tasks, "task") : "",
    windows ? plural(windows, "win") : "",
    !sessions && !tasks && !windows && notes ? plural(notes, "note") : "",
  ]
    .filter(Boolean)
    .join(" · ")
  const over = KINDS.some((k) => k.key !== "notes" && totalOf(area, k.key) > limit)
  return {
    label: area.title,
    sub: sessions ? plural(sessions, "session") : rest ? rest : "empty",
    sub2: sessions && rest ? rest : undefined,
    over,
    effect: { kind: "navigate", route: { tab: "areas", area: area.name } },
  }
}

function itemId(item: Record<string, unknown>): string {
  return String(item.id ?? item.title ?? "")
}

function itemTitle(item: Record<string, unknown>): string {
  return String(item.title || "(untitled)")
}

function flowerItemCell(
  area: FlowerArea,
  kind: KindKey,
  page: number,
  raw: Record<string, unknown>,
  now: number,
): Cell {
  const id = itemId(raw)
  const base: Cell = {
    label: itemTitle(raw),
    effect: { kind: "navigate", route: { tab: "areas", area: area.name, kind, page, item: id } },
  }
  if (kind === "sessions") {
    const s = raw as unknown as FlowerSession
    return { ...base, sub: ago(s.active, now), sub2: s.gone ? "folder gone" : s.link ? "remote" : undefined }
  }
  if (kind === "tasks") {
    const t = raw as unknown as FlowerTask
    return { ...base, sub: t.status, sub2: t.changed ? plural(t.changed, "file") : undefined }
  }
  if (kind === "windows") {
    const w = raw as unknown as FlowerWindow
    return { ...base, sub: w.app || undefined }
  }
  return base
}

function buildAreasView(state: State, route: Extract<Route, { tab: "areas" }>, now: number): View {
  const crumbs: Crumb[] = [{ label: "Areas", route: { tab: "areas" } }]
  const flower = state.flower
  const canPrune = prunableItems(state.comb).length > 0

  if (!flower) {
    return {
      tab: "areas",
      mode: "NORMAL",
      title: "Areas",
      crumbs,
      centre: { label: "Unavailable", sub: "flower failed", dim: true },
      ring: {},
      details: [],
      note: state.flowerError ?? "Could not read the seven-area flower.",
      canPrune,
    }
  }

  const limit = flower.limit || LIMIT

  // Depth 0: Home at centre + six areas around it.
  if (!route.area) {
    const ring: Partial<Record<Direction, Cell>> = {}
    let centre: Cell | null = null
    for (const area of flower.areas) {
      const cell = areaCell(area, limit)
      if (area.cell === "centre") centre = cell
      else ring[area.cell] = cell
    }
    const unfiled = findArea(flower, "unfiled")
    const unfiledTotal = totalOf(unfiled, "sessions") + totalOf(unfiled, "tasks")
    return {
      tab: "areas",
      mode: "NORMAL",
      title: "Areas",
      crumbs,
      centre,
      ring,
      details: [],
      outward:
        unfiledTotal > 0
          ? { label: `Unfiled: ${unfiledTotal}`, route: { tab: "areas", area: "unfiled" } }
          : undefined,
      note: flower.host ? `${flower.host} · ${ago(Date.parse(flower.generated), now)}` : undefined,
      canPrune,
    }
  }

  const area = findArea(flower, route.area)
  if (!area) {
    return {
      tab: "areas",
      mode: "NORMAL",
      title: "Not found",
      crumbs,
      centre: { label: "No such area", effect: { kind: "navigate", route: { tab: "areas" } } },
      ring: {},
      details: [],
      canPrune,
    }
  }

  crumbs.push({ label: area.title, route: { tab: "areas", area: area.name } })
  const areaNames = area.name === "unfiled" ? [] : flower.areas.map((a) => a.name)

  // Depth 1: an area's kinds (Sessions, Tasks, Windows, Notes) around it.
  if (!route.kind) {
    const ring: Partial<Record<Direction, Cell>> = {}
    for (const k of KINDS) {
      if (area.kinds?.[k.key] == null) continue
      const n = totalOf(area, k.key)
      ring[k.cell] = {
        label: k.title,
        sub: n ? String(n) : "none",
        over: k.key !== "notes" && n > limit,
        dim: n === 0,
        effect: n > 0 ? { kind: "navigate", route: { tab: "areas", area: area.name, kind: k.key, page: 1 } } : undefined,
      }
    }
    const first = KINDS.find((k) => totalOf(area, k.key) > 0)
    const prev = stepList(areaNames, area.name, -1)
    const next = stepList(areaNames, area.name, 1)
    return {
      tab: "areas",
      mode: "NORMAL",
      title: area.title,
      crumbs,
      centre: {
        ...areaCell(area, limit),
        effect: first ? { kind: "navigate", route: { tab: "areas", area: area.name, kind: first.key, page: 1 } } : undefined,
      },
      ring,
      sideways:
        prev && next
          ? {
              prev: { tab: "areas", area: prev },
              next: { tab: "areas", area: next },
              what: "area",
            }
          : undefined,
      details: [],
      canPrune,
    }
  }

  const kindDef = KINDS.find((k) => k.key === route.kind)
  if (!kindDef) {
    return {
      tab: "areas",
      mode: "NORMAL",
      title: "Not found",
      crumbs,
      centre: { label: "No such kind", effect: { kind: "navigate", route: { tab: "areas", area: area.name } } },
      ring: {},
      details: [],
      canPrune,
    }
  }

  const list = itemsOf<Record<string, unknown>>(area, kindDef.key)
  const pages = Math.max(1, Math.ceil(list.length / LIMIT))
  const page = Math.min(Math.max(route.page ?? 1, 1), pages)
  const kindRoute: Route = { tab: "areas", area: area.name, kind: kindDef.key, page }
  crumbs.push({ label: kindDef.title, route: kindRoute })

  const populatedKinds = KINDS.filter((k) => totalOf(area, k.key) > 0).map((k) => k.key)
  const prevKind = stepList(populatedKinds, kindDef.key, -1)
  const nextKind = stepList(populatedKinds, kindDef.key, 1)

  // Depth 2: six items of a kind at a time, most recent first.
  if (!route.item) {
    const slice = list.slice((page - 1) * LIMIT, page * LIMIT)
    const ring: Partial<Record<Direction, Cell>> = {}
    slice.forEach((raw, i) => {
      ring[COMPASS[i]] = flowerItemCell(area, kindDef.key, page, raw, now)
    })
    const total = totalOf(area, kindDef.key)
    const shown = list.length < total ? `, ${list.length} shown` : ""
    return {
      tab: "areas",
      mode: "NORMAL",
      title: `${kindDef.title} · ${area.title}`,
      crumbs,
      centre: {
        label: kindDef.title,
        sub: pages > 1 ? `${page} of ${pages}` : undefined,
        sub2: `${total} in all${shown}`,
        over: kindDef.key !== "notes" && total > limit,
        effect: slice[0]
          ? { kind: "navigate", route: { tab: "areas", area: area.name, kind: kindDef.key, page, item: itemId(slice[0]) } }
          : undefined,
      },
      ring,
      sideways:
        prevKind && nextKind && prevKind !== kindDef.key
          ? {
              prev: { tab: "areas", area: area.name, kind: prevKind, page: 1 },
              next: { tab: "areas", area: area.name, kind: nextKind, page: 1 },
              what: "kind",
            }
          : undefined,
      stack:
        pages > 1
          ? {
              up: page > 1 ? { tab: "areas", area: area.name, kind: kindDef.key, page: page - 1 } : undefined,
              down: page < pages ? { tab: "areas", area: area.name, kind: kindDef.key, page: page + 1 } : undefined,
              page,
              pages,
            }
          : undefined,
      details: slice.map((raw) => {
        const cell = flowerItemCell(area, kindDef.key, page, raw, now)
        return {
          id: itemId(raw),
          label: itemTitle(raw),
          detail: [cell.sub, cell.sub2].filter(Boolean).join(" · ") || undefined,
          route: { tab: "areas", area: area.name, kind: kindDef.key, page, item: itemId(raw) },
        }
      }),
      canPrune,
    }
  }

  // Depth 3 / 4: SELECT mode for one item, or its changed files.
  const selected = list.find((raw) => itemId(raw) === route.item)
  if (!selected) {
    return {
      tab: "areas",
      mode: "NORMAL",
      title: "Gone",
      crumbs,
      centre: { label: "No longer here", sub: "archived or finished", effect: { kind: "navigate", route: kindRoute } },
      ring: {},
      details: [],
      canPrune,
    }
  }

  const itemRoute: Route = { tab: "areas", area: area.name, kind: kindDef.key, page, item: route.item }
  crumbs.push({ label: itemTitle(selected), route: itemRoute })

  if (route.sub === "files" && kindDef.key === "tasks") {
    const task = selected as unknown as FlowerTask
    const files = task.files ?? []
    const ring: Partial<Record<Direction, Cell>> = {}
    files.slice(0, LIMIT).forEach((file, i) => {
      ring[COMPASS[i]] = {
        label: file.path.split("/").pop() ?? file.path,
        sub: `+${file.added} −${file.removed}`,
        sub2: file.path.split("/").slice(0, -1).join("/") || undefined,
        effect: { kind: "copy", text: file.path, label: file.path },
      }
    })
    crumbs.push({ label: "Files", route })
    const more = (task.changed ?? 0) - Math.min(task.changed ?? 0, LIMIT)
    return {
      tab: "areas",
      mode: "SELECT",
      title: `Files · ${task.title}`,
      crumbs,
      centre: {
        label: plural(task.changed ?? files.length, "file"),
        sub: more > 0 ? `${more} more` : undefined,
        sub2: task.branch || undefined,
      },
      ring,
      details: files.map((file) => ({
        id: file.path,
        label: file.path,
        detail: `+${file.added} −${file.removed}`,
        copy: file.path,
      })),
      canPrune,
    }
  }

  const ring: Partial<Record<Direction, Cell>> = {}
  const details = flowerItemCell(area, kindDef.key, page, selected, now)
  const extraRows: DetailRow[] = []

  if (kindDef.key === "sessions") {
    const session = selected as unknown as FlowerSession
    if (session.link) {
      ring.e = {
        label: "Open",
        sub: "in Claude",
        effect: { kind: "openExternal", url: session.link },
      }
      ring.se = {
        label: "Copy link",
        sub: "URL",
        effect: { kind: "copy", text: session.link, label: session.title },
      }
    } else {
      ring.e = {
        label: "Copy",
        sub: "title",
        effect: { kind: "copy", text: session.title, label: session.title },
      }
    }
    extraRows.push({
      id: session.id,
      label: session.title || "(untitled)",
      detail: [ago(session.active, now), session.gone ? "folder gone" : null, session.link ?? null]
        .filter(Boolean)
        .join(" · "),
      copy: session.link ?? session.title,
    })
  } else if (kindDef.key === "tasks") {
    const task = selected as unknown as FlowerTask
    if (task.changed > 0) {
      ring.e = {
        label: "Files",
        sub: plural(task.changed, "file"),
        effect: { kind: "navigate", route: { ...itemRoute, sub: "files" } },
      }
    }
    if (task.branch) {
      ring.se = {
        label: "Copy branch",
        sub: task.branch,
        effect: { kind: "copy", text: task.branch, label: task.branch },
      }
    }
    extraRows.push({
      id: task.id,
      label: task.title,
      detail: [task.status, task.branch || null, task.changed ? plural(task.changed, "file") : null]
        .filter(Boolean)
        .join(" · "),
      copy: task.branch || task.title,
    })
  } else if (kindDef.key === "windows") {
    const win = selected as unknown as FlowerWindow
    ring.e = {
      label: "Copy",
      sub: "title",
      effect: { kind: "copy", text: win.title, label: win.title },
    }
    extraRows.push({ id: String(win.id), label: win.title, detail: win.app || undefined, copy: win.title })
  } else {
    const note = selected as unknown as FlowerNote
    ring.e = {
      label: "Copy",
      sub: "title",
      effect: { kind: "copy", text: note.title, label: note.title },
    }
    extraRows.push({ id: note.title, label: note.title, copy: note.title })
  }

  const index = list.indexOf(selected)
  const siblingRoute = (by: number): Route => {
    const next = list[(index + by + list.length) % list.length]
    const nextIdx = list.indexOf(next)
    return {
      tab: "areas",
      area: area.name,
      kind: kindDef.key,
      page: Math.floor(nextIdx / LIMIT) + 1,
      item: itemId(next),
    }
  }

  return {
    tab: "areas",
    mode: "SELECT",
    title: itemTitle(selected),
    crumbs,
    centre: {
      label: details.label,
      sub: details.sub,
      sub2: details.sub2,
    },
    ring,
    sideways: list.length > 1 ? { prev: siblingRoute(-1), next: siblingRoute(1), what: kindDef.one } : undefined,
    details: extraRows,
    canPrune,
  }
}

export function buildView(state: State, route: Route, now = Date.now()): View {
  return route.tab === "comb" ? buildCombView(state, route) : buildAreasView(state, route, now)
}

// ---- Keyboard action dispatch (pure, shared with tests) --------------------

export type KeyAction =
  | { readonly type: "effect"; readonly effect: CellEffect }
  | { readonly type: "navigate"; readonly route: Route }
  | { readonly type: "tab"; readonly tab: Tab }
  | { readonly type: "refresh" }
  | { readonly type: "prune" }

export function keyAction(key: string, view: View, route: Route): KeyAction | null {
  const dir = KEY_DIR[key]
  if (dir) {
    const effect = view.ring[dir]?.effect
    return effect ? { type: "effect", effect } : null
  }
  if (key === "i" || key === "Enter") {
    const effect = view.centre?.effect
    return effect ? { type: "effect", effect } : null
  }
  if (key === "o" || key === "Escape" || key === "Backspace") {
    const parent = parentOf(route)
    return parent ? { type: "navigate", route: parent } : null
  }
  if (key === "j" && view.stack?.down) return { type: "navigate", route: view.stack.down }
  if (key === "k" && view.stack?.up) return { type: "navigate", route: view.stack.up }
  if ((key === "ArrowRight" || key === "]") && view.sideways) return { type: "navigate", route: view.sideways.next }
  if ((key === "ArrowLeft" || key === "[") && view.sideways) return { type: "navigate", route: view.sideways.prev }
  if (key === "1") return { type: "tab", tab: "comb" }
  if (key === "2") return { type: "tab", tab: "areas" }
  if (key === "r") return { type: "refresh" }
  if (key === "p" && view.canPrune) return { type: "prune" }
  return null
}
