// OpenCode desktop part of the Honeycomb plugin: a "Honeycomb" tab in the
// session's side region showing this repository's rule-of-six comb and the
// seven-area flower as an interactive hex ring, plus a composer pill that
// speaks up only when a repository collection passes six.
//
// Built into gui-experimental.cjs by opencode-gui/ at the repository root.
import {
  Command,
  ComposerPill,
  MenuItem,
  Panel,
  Plugin,
  Style,
  type ComposerPillRow,
  type MountedSession,
  type PanelTab,
} from "@opencode/plugin/gui"
import { createEffect, createMemo, createSignal, For, onCleanup, Show, type Accessor } from "solid-js"
import css from "./gui.css?inline"
import * as M from "./model"
import { Honeycomb } from "./rpc"

type Ctx = Parameters<Plugin.Setup>[0]

const RETRIES = 5

function backoff(attempt: number): number {
  return Math.min(250 * 2 ** attempt, 4000)
}

function isBootError(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error)
  return /not found|not registered|unknown rpc|no handler/i.test(text)
}

interface Source {
  readonly state: Accessor<M.State | null>
  readonly summary: Accessor<M.Summary | null>
  readonly loading: Accessor<boolean>
  readonly error: Accessor<string | null>
  refresh(): Promise<void>
  prune(): Promise<{ ok: boolean; text: string }>
}

/** Reactive RPC source for one session's directory, shared by panel and pill. */
function useSource(session: () => MountedSession): Source {
  const [state, setState] = createSignal<M.State | null>(null)
  const [summary, setSummary] = createSignal<M.Summary | null>(null)
  const [loading, setLoading] = createSignal(true)
  const [error, setError] = createSignal<string | null>(null)

  let currentRpc: ReturnType<MountedSession["server"]["client"]["rpc"]> | undefined
  let currentDir = ""

  createEffect(() => {
    const s = session()
    const directory = s.directory
    const rpc = s.server.client.rpc(Honeycomb)
    currentRpc = rpc
    currentDir = directory

    const controller = new AbortController()
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    let attempt = 0

    setState(null)
    setSummary(null)
    setError(null)
    setLoading(true)

    const load = async () => {
      if (controller.signal.aborted) return
      try {
        const next = (await rpc.state({}, { location: { directory }, signal: controller.signal })) as M.State
        if (controller.signal.aborted) return
        attempt = 0
        setState(next)
        setSummary(M.summarize(next))
        setError(null)
        setLoading(false)
      } catch (err) {
        if (controller.signal.aborted) return
        if (isBootError(err) && attempt < RETRIES) {
          const delay = backoff(attempt)
          attempt += 1
          retryTimer = setTimeout(() => void load(), delay)
          return
        }
        setError(err instanceof Error ? err.message : String(err))
        setLoading(false)
      }
    }

    rpc.events.on(
      "changed",
      (event) => {
        if (event.location.directory !== directory) return
        setSummary(event.data.summary as M.Summary)
        clearTimeout(retryTimer)
        void load()
      },
      { signal: controller.signal },
    )

    void load()

    onCleanup(() => {
      clearTimeout(retryTimer)
      controller.abort()
    })
  })

  return {
    state,
    summary,
    loading,
    error,
    async refresh() {
      if (!currentRpc) return
      setLoading(true)
      try {
        await currentRpc.refresh({}, { location: { directory: currentDir } })
        const next = (await currentRpc.state({}, { location: { directory: currentDir } })) as M.State
        setState(next)
        setSummary(M.summarize(next))
        setError(null)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setLoading(false)
      }
    },
    async prune() {
      if (!currentRpc) return { ok: false, text: "Honeycomb is not connected." }
      try {
        const result = (await currentRpc.prune({}, { location: { directory: currentDir } })) as {
          output?: string
        }
        const next = (await currentRpc.state({}, { location: { directory: currentDir } })) as M.State
        setState(next)
        setSummary(M.summarize(next))
        return { ok: true, text: result.output || "Pruned." }
      } catch (err) {
        return { ok: false, text: err instanceof Error ? err.message : String(err) }
      }
    },
  }
}

/** Lightweight per-directory summary cache for the ComposerPill. */
function createSummaryCache(ctx: Ctx) {
  interface Entry {
    readonly summary: Accessor<M.Summary | null>
    readonly dispose: () => void
  }
  const entries = new Map<string, Entry>()

  const get = (session: MountedSession): M.Summary | null => {
    const key = `${session.server.id}\0${session.directory}`
    let entry = entries.get(key)
    if (!entry) {
      const [summary, setSummary] = createSignal<M.Summary | null>(null)
      const controller = new AbortController()
      const rpc = session.server.client.rpc(Honeycomb)
      const directory = session.directory
      let retryTimer: ReturnType<typeof setTimeout> | undefined
      let attempt = 0

      const load = async () => {
        if (controller.signal.aborted) return
        try {
          const state = (await rpc.state({}, { location: { directory }, signal: controller.signal })) as M.State
          if (!controller.signal.aborted) setSummary(M.summarize(state))
        } catch (err) {
          if (controller.signal.aborted) return
          if (isBootError(err) && attempt < RETRIES) {
            const delay = backoff(attempt)
            attempt += 1
            retryTimer = setTimeout(() => void load(), delay)
          }
        }
      }

      rpc.events.on(
        "changed",
        (event) => {
          if (event.location.directory === directory) setSummary(event.data.summary as M.Summary)
        },
        { signal: controller.signal },
      )

      void load()
      entry = {
        summary,
        dispose: () => {
          clearTimeout(retryTimer)
          controller.abort()
        },
      }
      entries.set(key, entry)
    }
    return entry.summary()
  }

  const remove = (server: string, directory: string) => {
    const key = `${server}\0${directory}`
    const entry = entries.get(key)
    if (entry) {
      entry.dispose()
      entries.delete(key)
    }
  }

  ctx.workspaces.on("remove", (value) => remove(value.server, value.directory))

  const dispose = () => {
    for (const entry of entries.values()) entry.dispose()
    entries.clear()
  }

  return { get, dispose }
}

function HexCell(props: {
  cell: M.Cell | null
  direction: M.Direction | null
  onActivate: (effect: M.CellEffect) => void
}) {
  const [cx, cy] = M.centreOf(props.direction)
  const points = M.hexPoints(cx, cy)
  const keyBadge = () => {
    if (props.direction) return M.DIR_KEY[props.direction].toUpperCase()
    return props.cell?.effect ? "I" : ""
  }
  const lines = createMemo(() => {
    const cell = props.cell
    if (!cell) return []
    const label = M.wrap(cell.label, 12, 2)
    const out: { kind: "hc-label" | "hc-sub"; text: string }[] = label.map((text) => ({ kind: "hc-label", text }))
    if (cell.sub) out.push({ kind: "hc-sub", text: M.wrap(cell.sub, 15, 1)[0] })
    if (cell.sub2) out.push({ kind: "hc-sub", text: M.wrap(cell.sub2, 15, 1)[0] })
    return out
  })

  const active = () => Boolean(props.cell?.effect)
  const aria = () =>
    props.cell ? [props.cell.label, props.cell.sub, props.cell.sub2].filter(Boolean).join(", ") : undefined

  return (
    <g
      classList={{
        "hc-cell": true,
        "hc-cell-centre": props.direction === null,
        "hc-cell-empty": !props.cell,
        "hc-cell-over": Boolean(props.cell?.over),
        "hc-cell-warn": Boolean(!props.cell?.over && props.cell?.tone === "warn"),
        "hc-cell-dim": Boolean(props.cell?.dim),
        "hc-cell-active": active(),
      }}
      role={active() ? "button" : undefined}
      aria-label={aria()}
      onClick={() => {
        if (props.cell?.effect) props.onActivate(props.cell.effect)
      }}
    >
      <polygon points={points} />
      <Show when={props.cell?.over}>
        <text x={cx.toFixed(3)} y={(cy - 0.56).toFixed(3)} class="hc-flag" dominant-baseline="middle">
          over six
        </text>
      </Show>
      <For each={lines()}>
        {(line, i) => {
          const y = () => cy - (lines().length - 1) * 0.11 + i() * 0.22 - (keyBadge() ? 0.04 : 0)
          return (
            <text x={cx.toFixed(3)} y={y().toFixed(3)} class={line.kind} dominant-baseline="middle">
              {line.text}
            </text>
          )
        }}
      </For>
      <Show when={keyBadge() && props.cell}>
        <text x={cx.toFixed(3)} y={(cy + 0.62).toFixed(3)} class="hc-key" dominant-baseline="middle">
          {keyBadge()}
        </text>
      </Show>
    </g>
  )
}

function HoneycombPanel(props: { ctx: Ctx; session: MountedSession }) {
  const ctx = props.ctx
  const source = useSource(() => props.session)
  const [route, setRoute] = createSignal<M.Route>({ tab: "comb" })
  const [focused, setFocused] = createSignal(false)
  const [confirmPrune, setConfirmPrune] = createSignal(false)
  const [pruning, setPruning] = createSignal(false)
  const [choseTab, setChoseTab] = createSignal(false)
  let root: HTMLDivElement | undefined

  // Outside a Git repository, start on Areas unless the user explicitly picked Comb.
  createEffect(() => {
    const state = source.state()
    if (state && !state.comb && !choseTab() && route().tab === "comb") {
      setRoute({ tab: "areas" })
    }
  })

  const view = createMemo<M.View | null>(() => {
    const state = source.state()
    if (!state) return null
    return M.buildView(state, route())
  })

  const runPrune = async () => {
    if (pruning()) return
    setPruning(true)
    const result = await source.prune()
    setPruning(false)
    setConfirmPrune(false)
    ctx.toast.show({
      title: result.ok ? "Honeycomb pruned" : "Prune failed",
      description: result.text.slice(0, 180),
      variant: result.ok ? "success" : "error",
    } as never)
  }

  const runEffect = (effect: M.CellEffect) => {
    setConfirmPrune(false)
    switch (effect.kind) {
      case "navigate":
        setRoute(effect.route)
        return
      case "copy":
        void ctx.system
          .copy(effect.text)
          .then(() => ctx.toast.show({ title: "Copied", description: effect.label.slice(0, 120) } as never))
        return
      case "openExternal":
        ctx.system.openExternal(effect.url)
        return
      case "reveal":
        if (ctx.desktop) void ctx.desktop.reveal(effect.path)
        else void ctx.system.copy(effect.path)
        return
      case "prune":
        setConfirmPrune(true)
        return
    }
  }

  const switchTab = (tab: M.Tab) => {
    setChoseTab(true)
    setConfirmPrune(false)
    setRoute(tab === "comb" ? { tab: "comb" } : { tab: "areas" })
    root?.focus()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (confirmPrune()) {
      if (event.key === "Enter" || event.key === "y") {
        event.preventDefault()
        event.stopPropagation()
        void runPrune()
      } else if (event.key === "Escape" || event.key === "n" || event.key === "o") {
        event.preventDefault()
        event.stopPropagation()
        setConfirmPrune(false)
      }
      return
    }
    const currentView = view()
    if (!currentView) {
      if (event.key === "r") {
        event.preventDefault()
        void source.refresh()
      }
      return
    }
    const action = M.keyAction(event.key, currentView, route())
    if (!action) return
    event.preventDefault()
    event.stopPropagation()
    switch (action.type) {
      case "effect":
        runEffect(action.effect)
        return
      case "navigate":
        setRoute(action.route)
        return
      case "tab":
        switchTab(action.tab)
        return
      case "refresh":
        void source.refresh()
        return
      case "prune":
        setConfirmPrune(true)
        return
    }
  }

  const badge = () => {
    if (!focused()) return "PROMPT"
    return view()?.mode ?? "NORMAL"
  }

  const hints = createMemo(() => {
    if (!focused()) {
      const toggle = ctx.keybinds.keybind(`${ctx.id}.open`)
      return [
        { keys: ["Click"], label: "focus" },
        ...(toggle.length ? [{ keys: toggle, label: "toggle" }] : []),
      ]
    }
    if (confirmPrune()) {
      return [
        { keys: ctx.keybinds.keys("enter"), label: "confirm prune" },
        { keys: ctx.keybinds.keys("escape"), label: "cancel" },
      ]
    }
    const currentView = view()
    if (!currentView) return [{ keys: ["r"], label: "refresh" }]
    const list: { keys: readonly string[]; label: string }[] = [
      { keys: ["h", "l", "y", "u", "n", "m"], label: currentView.mode === "SELECT" ? "verb" : "cell" },
    ]
    if (currentView.centre?.effect) list.push({ keys: ["i"], label: "in" })
    if (M.depthOf(route()) > 0) list.push({ keys: ["o"], label: currentView.mode === "SELECT" ? "NORMAL" : "out" })
    if (currentView.stack) list.push({ keys: ["j", "k"], label: "page" })
    if (currentView.sideways) list.push({ keys: ["[", "]"], label: currentView.sideways.what })
    if (currentView.canPrune) list.push({ keys: ["p"], label: "prune" })
    list.push({ keys: ["r"], label: "refresh" })
    return list
  })

  const repoName = () => props.session.directory.split("/").filter(Boolean).at(-1) ?? props.session.directory
  const summary = () => source.summary()
  const statusTone = () => {
    const s = summary()
    if (!s) return "hc-muted"
    if (s.repoOver.length > 0) return "hc-tone-error"
    if (s.prunable > 0 || s.areaOver > 0) return "hc-tone-warn"
    return "hc-tone-ok"
  }
  const statusText = () => {
    const s = summary()
    if (s) return M.heading(s)
    if (source.error()) return source.error()!
    return source.loading() ? "Loading…" : "Unavailable"
  }

  return (
    <div
      ref={root}
      class="hc"
      tabindex="0"
      style={{ "--hc-mono": ctx.appearance.font("mono") }}
      onKeyDown={onKeyDown}
      onFocusIn={() => setFocused(true)}
      onFocusOut={(event) => {
        if (!root?.contains(event.relatedTarget as Node | null)) setFocused(false)
      }}
    >
      <header class="hc-head">
        <strong>Honeycomb</strong>
        <span class="hc-muted">{repoName()}</span>
        <span class={`hc-status ${statusTone()}`}>{statusText()}</span>
        <button
          type="button"
          class="hc-refresh"
          title="Refresh (r)"
          aria-label="Refresh"
          onClick={() => {
            void source.refresh()
            root?.focus()
          }}
        >
          ↻
        </button>
      </header>

      <nav class="hc-tabs" aria-label="Views">
        <button
          type="button"
          classList={{ "hc-tab": true, "hc-tab-on": route().tab === "comb" }}
          onClick={() => switchTab("comb")}
        >
          <span class="hc-muted">1</span> Comb
          <Show when={(summary()?.repoOver.length ?? 0) > 0}>
            <span class="hc-tone-error"> ●</span>
          </Show>
        </button>
        <button
          type="button"
          classList={{ "hc-tab": true, "hc-tab-on": route().tab === "areas" }}
          onClick={() => switchTab("areas")}
        >
          <span class="hc-muted">2</span> Areas
          <Show when={(summary()?.areaOver ?? 0) > 0}>
            <span class="hc-tone-warn"> ●</span>
          </Show>
        </button>
        <Show when={view()?.outward}>
          {(outward) => (
            <button
              type="button"
              class="hc-outward"
              onClick={() => {
                setRoute(outward().route)
                root?.focus()
              }}
            >
              {outward().label}
            </button>
          )}
        </Show>
      </nav>

      <Show when={view()}>
        {(currentView) => (
          <>
            <nav class="hc-path" aria-label="Path">
              <For each={currentView().crumbs}>
                {(crumb, idx) => (
                  <>
                    <Show when={idx() > 0}>
                      <span class="hc-sep">›</span>
                    </Show>
                    <Show
                      when={idx() < currentView().crumbs.length - 1}
                      fallback={<span class="hc-crumb-current">{crumb.label}</span>}
                    >
                      <button
                        type="button"
                        class="hc-crumb"
                        onClick={() => {
                          setConfirmPrune(false)
                          setRoute(crumb.route)
                          root?.focus()
                        }}
                      >
                        {crumb.label}
                      </button>
                    </Show>
                  </>
                )}
              </For>
            </nav>

            <div class="hc-body">
              <div class="hc-flower-wrap">
                <svg
                  class="hc-flower"
                  viewBox="-2.75 -2.65 5.5 5.3"
                  role="group"
                  aria-label={currentView().title}
                >
                  <For each={M.COMPASS}>
                    {(dir) => (
                      <HexCell
                        cell={currentView().ring[dir] ?? null}
                        direction={dir}
                        onActivate={(effect) => {
                          runEffect(effect)
                          root?.focus()
                        }}
                      />
                    )}
                  </For>
                  <HexCell
                    cell={currentView().centre}
                    direction={null}
                    onActivate={(effect) => {
                      runEffect(effect)
                      root?.focus()
                    }}
                  />
                </svg>
              </div>

              <Show when={confirmPrune()}>
                <div class="hc-confirm" role="alert">
                  <span>
                    Prune {M.plural(summary()?.prunable ?? 0, "item")} already on trunk?
                  </span>
                  <div class="hc-confirm-actions">
                    <button
                      type="button"
                      class="hc-btn hc-btn-primary"
                      disabled={pruning()}
                      onClick={() => void runPrune()}
                    >
                      {pruning() ? "Pruning…" : "Prune"}
                    </button>
                    <button
                      type="button"
                      class="hc-btn"
                      disabled={pruning()}
                      onClick={() => {
                        setConfirmPrune(false)
                        root?.focus()
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </Show>

              <Show when={currentView().note}>
                {(note) => <p class="hc-note">{note()}</p>}
              </Show>

              <Show when={currentView().details.length > 0}>
                <div class="hc-list">
                  <For each={currentView().details}>
                    {(row) => (
                      <button
                        type="button"
                        classList={{ "hc-row": true, "hc-row-click": Boolean(row.route || row.copy) }}
                        onClick={() => {
                          if (row.route) {
                            setRoute(row.route)
                          } else if (row.copy) {
                            runEffect({ kind: "copy", text: row.copy, label: row.label })
                          }
                          root?.focus()
                        }}
                      >
                        <span class="hc-row-label">{row.label}</span>
                        <Show when={row.detail}>
                          <span class="hc-row-detail">{row.detail}</span>
                        </Show>
                      </button>
                    )}
                  </For>
                </div>
              </Show>
            </div>
          </>
        )}
      </Show>

      <Show when={!view()}>
        <div class="hc-body">
          <p class="hc-note">{statusText()}</p>
        </div>
      </Show>

      <footer class="hc-hints">
        <span classList={{ "hc-mode": true, [`hc-mode-${badge().toLowerCase()}`]: true }}>{badge()}</span>
        <For each={hints()}>
          {(hint) => (
            <span class="hc-hint">
              <ctx.ui.Keybind keys={hint.keys} />
              <span class="hc-muted">{hint.label}</span>
            </span>
          )}
        </For>
      </footer>
    </div>
  )
}

export default Plugin.define({
  setup(ctx) {
    ctx.add(Style, css)

    const tab: PanelTab = { id: "main", title: "Honeycomb", closable: "compact" } as PanelTab
    ctx.add(Panel, {
      id: "main",
      region: "side",
      list: (input) => (input.open.includes("main") ? [tab] : []),
      render: (props) => <HoneycombPanel ctx={ctx} session={props.session} />,
      enter: () => {
        ;(document.querySelector(".hc") as HTMLElement | null)?.focus()
      },
    })

    const openPanel = (session: MountedSession) => {
      ctx.layout.open(`${ctx.id}:main`, session)
    }

    const toggle = () => {
      const session = ctx.sessions.current()
      if (session) ctx.layout.toggle(`${ctx.id}:main`, session)
    }

    ctx.add(Command, {
      id: "open",
      title: "Honeycomb",
      description: "Rule-of-six comb for this repository and the seven-area flower",
      group: "Honeycomb",
      section: "session",
      bind: "mod+shift+h",
      slash: { name: "honeycomb" },
      run: toggle,
    })

    ctx.add(MenuItem, () => {
      const session = ctx.sessions.current()
      const opened = !!session && ctx.layout.state(`${ctx.id}:main`, session) !== "closed"
      return {
        menu: "session.panel" as const,
        id: "open",
        title: "Honeycomb",
        icon: "dot-grid" as const,
        keybind: `${ctx.id}.open`,
        ...(opened ? { opened: true } : {}),
        run: () => {
          if (session) openPanel(session)
        },
      }
    })

    const cache = createSummaryCache(ctx)
    ctx.add(ComposerPill, {
      id: "over-six",
      show: (input) => {
        const session = input.session
        const summary = cache.get(session)
        if (!summary || summary.repoOver.length === 0) return undefined
        const first = summary.repoOver[0]
        const label =
          summary.repoOver.length === 1
            ? `${first.collection} ${first.count}/${first.limit}`
            : `${summary.repoOver.length} over ${summary.limit}`
        const rows: ComposerPillRow[] = [
          ...summary.repoOver.map((item) => ({
            id: `over:${item.collection}`,
            label: item.collection,
            detail: `${item.count} / ${item.limit}`,
            icon: "outline-hexagonal-warning" as const,
            tone: "warning" as const,
            run: () => openPanel(session),
          })),
          ...(summary.prunable > 0
            ? [
                {
                  id: "prunable",
                  label: "Prunable on trunk",
                  detail: String(summary.prunable),
                  icon: "trash" as const,
                  run: () => openPanel(session),
                },
              ]
            : []),
          {
            id: "open",
            label: "Open Honeycomb",
            icon: "dot-grid" as const,
            run: () => openPanel(session),
          },
        ]
        return {
          label,
          title: "Honeycomb — over six",
          icon: "outline-hexagonal-warning",
          tone: "warning",
          rows,
        }
      },
    })

    return () => {
      cache.dispose()
    }
  },
})
