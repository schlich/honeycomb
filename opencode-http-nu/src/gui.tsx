// Generic OpenCode 2 desktop GUI host for Nushell + http-nu + xs + Datastar + Rocket.
//
// `main(ctx)` runs in Electron's main process:
//   - Spawns `http-nu` (with `--datastar`, `--watch`, optional `--store`/`--services`)
//     on an ephemeral loopback port, or connects to `options.url`.
//   - Creates Electron `WebContentsView`s registered via `ctx.embeds.create`.
//   - Injects OpenCode's live CSS custom properties into each embed and opens
//     external links via `shell.openExternal`.
//   - Relays `/_opencode/event`, `/_opencode/pill`, and pill actions over IPC.
//
// `setup(ctx)` runs in every desktop window:
//   - Registers a `Panel` rendering `<ctx.embeds.View>`, plus `Command`,
//     `MenuItem`, and an optional `ComposerPill` fed by `/_opencode/pill`.
import { spawn, type ChildProcess } from "node:child_process"
import { randomBytes } from "node:crypto"
import net from "node:net"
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
import type { Embed, MainContext } from "@opencode/plugin/gui/main"
import { shell, WebContentsView } from "electron"
import { createEffect, createSignal, onCleanup, Show, type Accessor } from "solid-js"
import { httpNuArgs, panelUrl, parseConfig, type HttpNuConfig } from "./config"
import { HostIpc, HttpNuRpc, type PillData } from "./ipc"

type WindowCtx = Parameters<Plugin.Setup>[0]

const PANEL_CSS = `
.ohn-box {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  background: var(--v2-background-bg-base, transparent);
  color: var(--v2-text-text-base, currentColor);
}
.ohn-embed {
  flex: 1;
  min-height: 0;
  width: 100%;
  height: 100%;
}
.ohn-msg {
  padding: 14px 16px;
  font-size: 13px;
  color: var(--v2-text-text-muted, currentColor);
  line-height: 1.45;
}
.ohn-msg strong {
  color: var(--v2-text-text-base, currentColor);
  display: block;
  margin-bottom: 4px;
}
.ohn-msg code {
  font-family: ui-monospace, monospace;
  font-size: 12px;
}
.ohn-frame {
  border: 0;
  width: 100%;
  height: 100%;
  flex: 1;
}
`

// ---- Electron main process -------------------------------------------------

interface MountedEmbed {
  readonly view: WebContentsView
  readonly embed: Embed
  readonly windowId: number
  url: string
  cssKey?: string
  themeCss?: string
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.unref()
    server.on("error", reject)
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address()
      const port = typeof addr === "object" && addr ? addr.port : 0
      server.close((err) => (err ? reject(err) : resolve(port)))
    })
  })
}

async function waitForPort(port: number, signal: AbortSignal, timeoutMs = 8000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (signal.aborted) throw new Error("aborted")
    const ok = await new Promise<boolean>((resolve) => {
      const sock = net.connect({ host: "127.0.0.1", port })
      sock.once("connect", () => {
        sock.destroy()
        resolve(true)
      })
      sock.once("error", () => {
        sock.destroy()
        resolve(false)
      })
    })
    if (ok) return
    await new Promise((r) => setTimeout(r, 80))
  }
  throw new Error(`http-nu did not listen on 127.0.0.1:${port} within ${timeoutMs}ms`)
}

function setupMain(ctx: MainContext) {
  const config = parseConfig(ctx.options as Record<string, unknown>)
  const token = randomBytes(16).toString("hex")
  const mounts = new Map<string, MountedEmbed>()

  let baseUrl: string | null = config.url ?? null
  let ready = Boolean(baseUrl)
  let error: string | null = null
  let child: ChildProcess | undefined
  let stderrTail: string[] = []

  const authHeaders = (directory: string): Record<string, string> => ({
    "X-OpenCode-Token": token,
    "X-OpenCode-Directory": directory,
  })

  async function applyTheme(entry: MountedEmbed, themeCss: string | undefined) {
    if (!themeCss || entry.view.webContents.isDestroyed()) return
    entry.themeCss = themeCss
    try {
      if (entry.cssKey) await entry.view.webContents.removeInsertedCSS(entry.cssKey).catch(() => undefined)
      entry.cssKey = await entry.view.webContents.insertCSS(themeCss)
    } catch {
      // Ignore transient navigation errors; re-applied on did-finish-load.
    }
  }

  function disposeMount(key: string) {
    const entry = mounts.get(key)
    if (!entry) return
    mounts.delete(key)
    try {
      entry.embed.dispose()
    } catch {}
    if (!entry.view.webContents.isDestroyed()) {
      try {
        entry.view.webContents.close()
      } catch {}
    }
  }

  const provider = ctx.provide(HostIpc, {
    state: () => ({ ready, url: baseUrl, error }),
    mount: async (input, caller) => {
      if (!baseUrl) throw new Error(error ?? "http-nu server is not ready yet")
      const win = ctx.windows.get(caller.window)
      if (!win) throw new Error(`Window ${caller.window} not found`)
      disposeMount(input.key)

      const view = new WebContentsView({
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      })
      view.setBackgroundColor("#00000000")
      view.webContents.setWindowOpenHandler(({ url }) => {
        if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
        return { action: "deny" }
      })

      const url = panelUrl(baseUrl, {
        path: config.path,
        directory: input.directory,
        sessionId: input.sessionId,
      })
      const embed = ctx.embeds.create(view, win)
      embed.show(true)
      const entry: MountedEmbed = { view, embed, windowId: caller.window, url, themeCss: input.themeCss }
      mounts.set(input.key, entry)

      view.webContents.on("did-finish-load", () => {
        if (entry.themeCss) void applyTheme(entry, entry.themeCss)
      })
      void view.webContents.loadURL(url).catch((err) => {
        ctx.log.write("warn", "opencode-http-nu loadURL failed", { url, error: String(err) })
      })

      return { embedId: embed.id, url }
    },
    navigate: async (input) => {
      if (!baseUrl) throw new Error(error ?? "http-nu server is not ready")
      const entry = mounts.get(input.key)
      const url = panelUrl(baseUrl, {
        path: config.path,
        directory: input.directory,
        sessionId: input.sessionId,
      })
      if (entry) {
        if (input.themeCss && input.themeCss !== entry.themeCss) void applyTheme(entry, input.themeCss)
        if (entry.url !== url && !entry.view.webContents.isDestroyed()) {
          entry.url = url
          void entry.view.webContents.loadURL(url).catch(() => undefined)
        }
      }
      return { url }
    },
    unmount: (input) => {
      disposeMount(input.key)
    },
    reload: (input) => {
      const entry = mounts.get(input.key)
      if (entry && !entry.view.webContents.isDestroyed()) entry.view.webContents.reload()
    },
    focus: (input) => {
      const entry = mounts.get(input.key)
      if (entry && !entry.view.webContents.isDestroyed()) entry.view.webContents.focus()
    },
    notify: async (input) => {
      if (!baseUrl || !ready) return
      try {
        await fetch(`${baseUrl}/_opencode/event`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...authHeaders(input.directory) },
          body: JSON.stringify(input),
          signal: AbortSignal.timeout(3000),
        })
      } catch {
        // Endpoint is optional; ignore 404/network failures.
      }
      provider.emit("refreshPill", { directory: input.directory })
    },
    pill: async (input) => {
      if (!baseUrl || !ready || !config.pill) return null
      try {
        const url = new URL("/_opencode/pill", `${baseUrl}/`)
        url.searchParams.set("dir", input.directory)
        const res = await fetch(url, { headers: authHeaders(input.directory), signal: AbortSignal.timeout(3000) })
        if (!res.ok || res.status === 204) return null
        const data = (await res.json()) as PillData | null
        return data && typeof data.label === "string" ? data : null
      } catch {
        return null
      }
    },
    action: async (input) => {
      if (!baseUrl || !ready) return { ok: false, text: "http-nu is not running" }
      try {
        const target = new URL(input.path.startsWith("/") ? input.path : `/${input.path}`, `${baseUrl}/`)
        target.searchParams.set("dir", input.directory)
        const res = await fetch(target, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...authHeaders(input.directory) },
          body: JSON.stringify({ directory: input.directory }),
          signal: AbortSignal.timeout(10_000),
        })
        const text = (await res.text()).trim()
        provider.emit("refreshPill", { directory: input.directory })
        return { ok: res.ok, text: text || (res.ok ? "Done." : `HTTP ${res.status}`) }
      } catch (err) {
        return { ok: false, text: err instanceof Error ? err.message : String(err) }
      }
    },
  })

  // Clean up mounts belonging to a closed window.
  const stopWindows = ctx.windows.on("close", (win) => {
    for (const [key, entry] of mounts) {
      if (entry.windowId === win.id) disposeMount(key)
    }
  })

  async function startServer() {
    if (config.url) {
      baseUrl = config.url
      ready = true
      error = null
      provider.changed()
      return
    }
    if (!config.script && !config.topic) {
      error = "Configure either `options.script`, `options.topic`, or `options.url` in opencode.json."
      ready = false
      provider.changed()
      return
    }
    try {
      const port = await freePort()
      const addr = `127.0.0.1:${port}`
      const args = httpNuArgs(config, addr)
      stderrTail = []
      const proc = spawn(config.httpNu, args, {
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          ...process.env,
          ...config.env,
          OPENCODE_HTTP_NU_TOKEN: token,
          OPENCODE_HTTP_NU_URL: `http://${addr}`,
        },
      })
      child = proc
      proc.stderr?.on("data", (chunk: Buffer) => {
        stderrTail.push(chunk.toString("utf8"))
        if (stderrTail.length > 20) stderrTail.shift()
      })
      proc.on("error", (err) => {
        if (child !== proc) return
        error = `Cannot run ${config.httpNu}: ${err.message}`
        ready = false
        provider.changed()
      })
      proc.on("exit", (code, sig) => {
        if (child !== proc || ctx.signal.aborted) return
        const detail = stderrTail.join("").trim().split("\n").slice(-3).join(" ")
        error = `http-nu exited (${sig ?? `code ${code}`})${detail ? `: ${detail}` : ""}`
        ready = false
        provider.changed()
      })
      await waitForPort(port, ctx.signal)
      if (ctx.signal.aborted) return
      baseUrl = `http://${addr}`
      ready = true
      error = null
      ctx.log.write("info", "opencode-http-nu started", { url: baseUrl, script: config.script ?? config.topic ?? "" })
      provider.changed()
    } catch (err) {
      if (ctx.signal.aborted) return
      error = err instanceof Error ? err.message : String(err)
      ready = false
      provider.changed()
    }
  }

  void startServer()

  ctx.onCleanup(() => {
    stopWindows()
    for (const key of [...mounts.keys()]) disposeMount(key)
    child?.kill("SIGTERM")
    child = undefined
  })
}

// ---- Desktop window process ------------------------------------------------

/** Snapshot OpenCode's CSS custom properties so the embedded page inherits its theme. */
function captureThemeCss(ctx: WindowCtx): string {
  const styles = getComputedStyle(document.documentElement)
  const read = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback
  const bg = read("--v2-background-bg-base", "Canvas")
  const raised = read("--v2-background-bg-layer-01", "color-mix(in srgb, CanvasText 7%, Canvas)")
  const text = read("--v2-text-text-base", "CanvasText")
  const muted = read("--v2-text-text-muted", "color-mix(in srgb, CanvasText 60%, transparent)")
  const border = read("--v2-border-border-muted", "color-mix(in srgb, CanvasText 15%, transparent)")
  const ok = read("--icon-success-base", "#3fa46a")
  const warn = read("--icon-warning-base", "#d29922")
  const error = read("--icon-critical-base", "#d64545")
  const mono = ctx.appearance.font("mono") || "ui-monospace, monospace"
  return `:root {
    --opencode-bg: ${bg};
    --opencode-raised: ${raised};
    --opencode-text: ${text};
    --opencode-muted: ${muted};
    --opencode-border: ${border};
    --opencode-ok: ${ok};
    --opencode-warn: ${warn};
    --opencode-error: ${error};
    --opencode-mono: ${mono};
  }`
}

function HttpNuPanel(props: {
  ctx: WindowCtx
  config: HttpNuConfig
  session: MountedSession
  onMountKey: (key: string | undefined) => void
}) {
  const ctx = props.ctx
  const host = ctx.main(HostIpc)
  const [embedId, setEmbedId] = createSignal<string | undefined>(undefined)
  const [pageUrl, setPageUrl] = createSignal<string | undefined>(undefined)
  const [localError, setLocalError] = createSignal<string | null>(null)
  const key = `panel:${props.session.id}:${Math.random().toString(36).slice(2, 8)}`
  let mounted = false

  // Relay server plugin `tool.execute.after` events to http-nu's `/_opencode/event`.
  createEffect(() => {
    const s = props.session
    const directory = s.directory
    const rpc = s.server.client.rpc(HttpNuRpc)
    const controller = new AbortController()
    rpc.events.on(
      "changed",
      (event) => {
        if (event.location.directory !== directory) return
        const type = typeof event.data.type === "string" ? event.data.type : "changed"
        const tool = typeof event.data.tool === "string" ? event.data.tool : undefined
        void host.notify({ directory, type, ...(tool ? { tool } : {}) }).catch(() => undefined)
      },
      { signal: controller.signal },
    )
    onCleanup(() => controller.abort())
  })

  // Mount / navigate the Electron WebContentsView once http-nu is ready.
  createEffect(() => {
    const state = host.state()
    const directory = props.session.directory
    const sessionId = props.session.id
    if (!ctx.desktop) return
    if (!state?.ready) return
    const themeCss = captureThemeCss(ctx)
    if (!mounted) {
      mounted = true
      props.onMountKey(key)
      void host
        .mount({ key, directory, sessionId, themeCss })
        .then((res) => {
          setEmbedId(res.embedId)
          setPageUrl(res.url)
          setLocalError(null)
        })
        .catch((err) => {
          mounted = false
          setLocalError(err instanceof Error ? err.message : String(err))
        })
    } else {
      void host
        .navigate({ key, directory, sessionId, themeCss })
        .then((res) => setPageUrl(res.url))
        .catch(() => undefined)
    }
  })

  onCleanup(() => {
    props.onMountKey(undefined)
    if (mounted) {
      mounted = false
      void host.unmount({ key }).catch(() => undefined)
    }
  })

  const statusError = () => localError() ?? host.state()?.error ?? null
  const webIframeUrl = () =>
    !ctx.desktop && props.config.url
      ? panelUrl(props.config.url, {
          path: props.config.path,
          directory: props.session.directory,
          sessionId: props.session.id,
        })
      : undefined

  return (
    <div class="ohn-box">
      <Show
        when={ctx.desktop}
        fallback={
          <Show
            when={webIframeUrl()}
            fallback={
              <div class="ohn-msg">
                <strong>{props.config.title}</strong>
                Embedded <code>http-nu</code> panels require OpenCode Desktop or an external{" "}
                <code>options.url</code>.
              </div>
            }
          >
            {(url) => <iframe class="ohn-frame" src={url()} title={props.config.title} />}
          </Show>
        }
      >
        <Show
          when={!statusError()}
          fallback={
            <div class="ohn-msg">
              <strong>{props.config.title} unavailable</strong>
              {statusError()}
            </div>
          }
        >
          <ctx.embeds.View id={embedId()} visible={Boolean(embedId())} page={pageUrl()} class="ohn-embed">
            <Show when={!embedId()}>
              <div class="ohn-msg">Starting {props.config.title}…</div>
            </Show>
          </ctx.embeds.View>
        </Show>
      </Show>
    </div>
  )
}

function createPillCache(ctx: WindowCtx) {
  const host = ctx.main(HostIpc)
  interface Entry {
    readonly pill: Accessor<PillData | null>
    readonly refresh: () => void
    readonly dispose: () => void
  }
  const entries = new Map<string, Entry>()

  const get = (session: MountedSession): PillData | null => {
    const key = `${session.server.id}\0${session.directory}`
    let entry = entries.get(key)
    if (!entry) {
      const [pill, setPill] = createSignal<PillData | null>(null)
      const directory = session.directory
      const controller = new AbortController()
      const load = () => {
        if (controller.signal.aborted || !host.state()?.ready) return
        void host
          .pill({ directory })
          .then((data) => {
            if (!controller.signal.aborted) setPill(data)
          })
          .catch(() => undefined)
      }
      const rpc = session.server.client.rpc(HttpNuRpc)
      rpc.events.on(
        "changed",
        (event) => {
          if (event.location.directory === directory) load()
        },
        { signal: controller.signal },
      )
      load()
      entry = { pill, refresh: load, dispose: () => controller.abort() }
      entries.set(key, entry)
    }
    return entry.pill()
  }

  const stopRefresh = host.on("refreshPill", (data) => {
    for (const [key, entry] of entries) {
      if (key.endsWith(`\0${data.directory}`)) entry.refresh()
    }
  })

  createEffect(() => {
    if (host.state()?.ready) {
      for (const entry of entries.values()) entry.refresh()
    }
  })

  ctx.workspaces.on("remove", (ws) => {
    const key = `${ws.server}\0${ws.directory}`
    entries.get(key)?.dispose()
    entries.delete(key)
  })

  return {
    get,
    dispose: () => {
      stopRefresh()
      for (const entry of entries.values()) entry.dispose()
      entries.clear()
    },
  }
}

export default Plugin.define({
  main: setupMain,
  setup(ctx) {
    const config = parseConfig(ctx.options as Record<string, unknown>)
    const host = ctx.main(HostIpc)
    let activeMountKey: string | undefined

    ctx.add(Style, PANEL_CSS)

    const tab: PanelTab = { id: "main", title: config.title, closable: "compact" } as PanelTab
    ctx.add(Panel, {
      id: "main",
      region: "side",
      list: (input) => (input.open.includes("main") ? [tab] : []),
      render: (props) => (
        <HttpNuPanel
          ctx={ctx}
          config={config}
          session={props.session}
          onMountKey={(k) => {
            activeMountKey = k
          }}
        />
      ),
      enter: () => {
        if (activeMountKey) void host.focus({ key: activeMountKey }).catch(() => undefined)
      },
    })

    const openPanel = (session: MountedSession) => ctx.layout.open(`${ctx.id}:main`, session)
    const toggle = () => {
      const session = ctx.sessions.current()
      if (session) ctx.layout.toggle(`${ctx.id}:main`, session)
    }

    ctx.add(Command, {
      id: "open",
      title: config.title,
      description: config.description,
      group: config.title,
      section: "session",
      ...(config.bind ? { bind: config.bind } : {}),
      ...(config.slash ? { slash: { name: config.slash } } : {}),
      run: toggle,
    })

    ctx.add(MenuItem, () => {
      const session = ctx.sessions.current()
      const opened = !!session && ctx.layout.state(`${ctx.id}:main`, session) !== "closed"
      return {
        menu: "session.panel" as const,
        id: "open",
        title: config.title,
        icon: config.icon,
        keybind: `${ctx.id}.open`,
        ...(opened ? { opened: true } : {}),
        run: () => {
          if (session) openPanel(session)
        },
      }
    })

    const pills = config.pill && ctx.desktop ? createPillCache(ctx) : null
    if (pills) {
      ctx.add(ComposerPill, {
        id: "status",
        show: (input) => {
          const session = input.session
          const data = pills.get(session)
          if (!data) return undefined
          const rows: ComposerPillRow[] | undefined = data.rows?.map((row) => ({
            id: row.id,
            label: row.label,
            ...(row.detail ? { detail: row.detail } : {}),
            ...(row.icon ? { icon: row.icon as never } : {}),
            ...(row.tone ? { tone: row.tone } : {}),
            run: () => {
              if (row.action) {
                void host.action({ path: row.action, directory: session.directory }).then((res) => {
                  ctx.toast.show({
                    title: res.ok ? config.title : `${config.title} failed`,
                    description: res.text.slice(0, 160),
                    variant: res.ok ? "success" : "error",
                  } as never)
                })
              } else {
                openPanel(session)
              }
            },
          }))
          return {
            label: data.label,
            ...(data.title ? { title: data.title } : {}),
            ...(data.icon ? { icon: data.icon as never } : {}),
            ...(data.tone ? { tone: data.tone } : {}),
            ...(rows ? { rows } : { run: () => openPanel(session) }),
          }
        },
      })
    }

    return () => {
      pills?.dispose()
    }
  },
})
