import { describe, expect, test } from "bun:test"
import * as M from "./model"

const NOW = Date.parse("2026-12-05T12:00:00Z")

function sampleState(overrides: Partial<M.State> = {}): M.State {
  return {
    directory: "/home/schlich/Nix/honeycomb",
    repoRoot: "/home/schlich/Nix/honeycomb",
    comb: {
      limit: 6,
      collections: [
        {
          collection: "open topics",
          count: 7,
          members: ["topic-1", "topic-2", "topic-3", "topic-4", "topic-5", "topic-6", "topic-7"],
          over: true,
        },
        { collection: "stray changes", count: 1, members: ["abcd1234 wip experiment"], over: false },
        { collection: "worktrees", count: 2, members: ["wt-a", "wt-b"], over: false },
        { collection: "open tasks", count: 0, members: [], over: false },
        { collection: "luvus workspaces", count: 3, members: ["ws-1", "ws-2", "ws-3"], over: false },
        { collection: "Claude sessions in Nix", count: 8, members: [], over: true },
      ],
      delivered: ["done-branch"],
      leftover_worktrees: ["/tmp/wt-old"],
      stale_leases: ["lease-1"],
    },
    combError: null,
    flower: {
      version: 1,
      limit: 6,
      generated: "2026-12-05T11:55:00Z",
      host: "homelab",
      areas: [
        {
          name: "home",
          title: "Home",
          cell: "centre",
          kinds: {
            sessions: { total: 0, items: [] },
            tasks: { total: 0, items: [] },
            windows: { total: 0, items: [] },
            notes: { total: 1, items: [{ title: "Index" }] },
          },
        },
        {
          name: "work",
          title: "Work",
          cell: "e",
          kinds: {
            sessions: {
              total: 1,
              items: [
                {
                  id: "code:s1",
                  title: "Fix deploy",
                  active: NOW - 10 * 60_000,
                  gone: false,
                  link: "https://claude.ai/code/abc",
                },
              ],
            },
            tasks: {
              total: 1,
              items: [
                {
                  id: "t1",
                  title: "Ship widget",
                  status: "running",
                  branch: "feat/widget",
                  changed: 2,
                  files: [
                    { added: 10, removed: 2, path: "src/widget.ts" },
                    { added: 4, removed: 0, path: "src/widget.test.ts" },
                  ],
                },
              ],
            },
            windows: { total: 0, items: [] },
            notes: { total: 0, items: [] },
          },
        },
        {
          name: "nix",
          title: "Nix",
          cell: "sw",
          kinds: {
            sessions: { total: 7, items: [] },
            tasks: { total: 0, items: [] },
            windows: { total: 1, items: [{ id: 1, title: "ghostty", app: "com.mitchellh.ghostty" }] },
            notes: { total: 0, items: [] },
          },
        },
      ],
      unfiled: {
        sessions: { total: 2, items: [] },
        tasks: { total: 0, items: [] },
      },
    },
    flowerError: null,
    fetchedAt: NOW,
    ...overrides,
  }
}

describe("summarize & heading", () => {
  test("separates repo over-six from Claude area over-six and counts prunable items", () => {
    const summary = M.summarize(sampleState())
    expect(summary.repoOver).toEqual([{ collection: "open topics", count: 7, limit: 6 }])
    expect(summary.over.length).toBe(2)
    expect(summary.prunable).toBe(3)
    expect(summary.areaOver).toBe(1)
    expect(M.heading(summary)).toBe("1 over 6 · 3 prunable")
  })

  test("reports all <= 6 when clean", () => {
    const state = sampleState({
      comb: {
        limit: 6,
        collections: [{ collection: "open topics", count: 2, members: ["a", "b"], over: false }],
        delivered: [],
        leftover_worktrees: [],
        stale_leases: [],
      },
    })
    const summary = M.summarize(state)
    expect(summary.repoOver).toEqual([])
    expect(summary.prunable).toBe(0)
    expect(M.heading(summary)).toBe("all ≤ 6")
  })

  test("falls back cleanly outside a Git repository", () => {
    const state = sampleState({ comb: null, combError: "Not a Git repository", repoRoot: null })
    const summary = M.summarize(state)
    expect(summary.hasComb).toBe(false)
    expect(M.heading(summary)).toBe("1 area over 6")
  })
})

describe("Comb view & Honeycomb navigation", () => {
  test("seats the six repository collections clockwise from east", () => {
    const state = sampleState()
    const view = M.buildView(state, { tab: "comb" }, NOW)
    expect(view.mode).toBe("NORMAL")
    expect(view.ring.e?.label).toBe("Topics")
    expect(view.ring.e?.over).toBe(true)
    expect(view.ring.se?.label).toBe("Strays")
    expect(view.ring.sw?.label).toBe("Worktrees")
    expect(view.ring.w?.label).toBe("Tasks")
    expect(view.ring.w?.dim).toBe(true)
    expect(view.ring.nw?.label).toBe("Workspaces")
    expect(view.ring.ne?.label).toBe("Prunable")
    expect(view.ring.ne?.sub).toBe("3 on trunk")
    expect(view.canPrune).toBe(true)
  })

  test("drills into Topics with l, pages with j/k, enters SELECT mode, and returns with o", () => {
    const state = sampleState()
    const rootRoute: M.Route = { tab: "comb" }
    const rootView = M.buildView(state, rootRoute, NOW)

    const enterTopics = M.keyAction("l", rootView, rootRoute)
    expect(enterTopics).toEqual({
      type: "effect",
      effect: { kind: "navigate", route: { tab: "comb", slot: "topics", page: 1 } },
    })

    const page1Route: M.Route = { tab: "comb", slot: "topics", page: 1 }
    const page1 = M.buildView(state, page1Route, NOW)
    expect(page1.ring.e?.label).toBe("topic-1")
    expect(page1.ring.ne?.label).toBe("topic-6")
    expect(page1.stack?.pages).toBe(2)

    const nextPage = M.keyAction("j", page1, page1Route)
    expect(nextPage).toEqual({ type: "navigate", route: { tab: "comb", slot: "topics", page: 2 } })

    const page2Route: M.Route = { tab: "comb", slot: "topics", page: 2 }
    const page2 = M.buildView(state, page2Route, NOW)
    expect(page2.ring.e?.label).toBe("topic-7")
    expect(page2.ring.se).toBeUndefined()

    const selectTopic7 = M.keyAction("l", page2, page2Route)
    expect(selectTopic7?.type).toBe("effect")
    if (selectTopic7?.type === "effect" && selectTopic7.effect.kind === "navigate") {
      const selRoute = selectTopic7.effect.route
      const selView = M.buildView(state, selRoute, NOW)
      expect(selView.mode).toBe("SELECT")
      expect(selView.centre?.label).toBe("topic-7")
      expect(selView.ring.e?.effect).toEqual({ kind: "copy", text: "topic-7", label: "topic-7" })
      expect(M.keyAction("o", selView, selRoute)).toEqual({ type: "navigate", route: page2Route })
    }
  })

  test("Prunable SELECT offers Copy, Reveal for detached worktrees, and Prune all", () => {
    const state = sampleState()
    const route: M.Route = { tab: "comb", slot: "prunable", page: 1, item: "worktree:/tmp/wt-old" }
    const view = M.buildView(state, route, NOW)
    expect(view.mode).toBe("SELECT")
    expect(view.ring.e?.effect).toEqual({ kind: "copy", text: "/tmp/wt-old", label: "wt-old" })
    expect(view.ring.se?.effect).toEqual({ kind: "reveal", path: "/tmp/wt-old" })
    expect(view.ring.sw?.effect).toEqual({ kind: "prune" })
    expect(M.keyAction("p", view, route)).toEqual({ type: "prune" })
  })
})

describe("Areas (7-area flower) view", () => {
  test("seats Home at centre, areas on their cells, and surfaces Unfiled outward", () => {
    const state = sampleState()
    const view = M.buildView(state, { tab: "areas" }, NOW)
    expect(view.centre?.label).toBe("Home")
    expect(view.ring.e?.label).toBe("Work")
    expect(view.ring.sw?.label).toBe("Nix")
    expect(view.ring.sw?.over).toBe(true)
    expect(view.outward).toEqual({ label: "Unfiled: 2", route: { tab: "areas", area: "unfiled" } })
  })

  test("drills into Work -> Sessions -> item SELECT with Open in Claude", () => {
    const state = sampleState()
    const route: M.Route = { tab: "areas", area: "work", kind: "sessions", page: 1, item: "code:s1" }
    const view = M.buildView(state, route, NOW)
    expect(view.mode).toBe("SELECT")
    expect(view.centre?.label).toBe("Fix deploy")
    expect(view.centre?.sub).toBe("10m ago")
    expect(view.ring.e?.effect).toEqual({ kind: "openExternal", url: "https://claude.ai/code/abc" })
  })

  test("drills into Work -> Tasks -> Files hex ring", () => {
    const state = sampleState()
    const taskRoute: M.Route = { tab: "areas", area: "work", kind: "tasks", page: 1, item: "t1" }
    const taskView = M.buildView(state, taskRoute, NOW)
    expect(taskView.ring.e?.label).toBe("Files")
    expect(taskView.ring.se?.label).toBe("Copy branch")

    const filesRoute: M.Route = { ...taskRoute, sub: "files" }
    const filesView = M.buildView(state, filesRoute, NOW)
    expect(filesView.mode).toBe("SELECT")
    expect(filesView.ring.e?.label).toBe("widget.ts")
    expect(filesView.ring.e?.sub).toBe("+10 −2")
    expect(filesView.ring.se?.label).toBe("widget.test.ts")
    expect(M.parentOf(filesRoute)).toEqual(taskRoute)
  })
})
