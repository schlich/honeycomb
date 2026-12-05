// OpenCode 2 server half of `opencode-http-nu`.
//
// 1. Listens for tool executions in this directory and emits `HttpNuRpc.changed`
//    so the desktop GUI forwards `POST /_opencode/event` to the embedded http-nu
//    server (triggering `.bus pub` / `xs` appends and Datastar SSE patches).
// 2. When `options.url` points to a running http-nu server, also posts
//    `/_opencode/event` directly (works headless/TUI) and optionally registers
//    any agent tools advertised by `GET /_opencode/tools`.
import { Plugin } from "@opencode/plugin"
import { Error as ToolError } from "@opencode/plugin/promise/tool"
import { parseConfig } from "./config"
import { HttpNuRpc } from "./ipc"

interface RemoteTool {
  readonly name: string
  readonly description?: string
  readonly inputSchema?: Record<string, unknown>
}

interface ToolsManifest {
  readonly instructions?: string
  readonly tools?: readonly RemoteTool[]
}

export default Plugin.define({
  id: "opencode-http-nu",
  async setup(ctx) {
    const directory = ctx.location.directory
    const config = parseConfig(ctx.options as Record<string, unknown>)

    const registration = await ctx.rpc.register(HttpNuRpc, {})

    // Optional headless/external http-nu tool registration via `/_opencode/tools`.
    if (config.url && config.tools) {
      const manifest = await fetchTools(config.url, directory)
      if (manifest?.tools && manifest.tools.length > 0) {
        const ns = config.namespace
        await ctx.tool.transform((editor) => {
          editor.namespace({ name: ns, description: config.description })
          for (const tool of manifest.tools!) {
            editor.add({
              name: tool.name,
              description: tool.description ?? tool.name,
              input: (tool.inputSchema ?? { type: "object", properties: {} }) as never,
              options: { namespace: ns },
              execute: async (input, context) => {
                await ctx.permission.assert({
                  sessionID: context.sessionID,
                  agent: context.agent,
                  action: `${ns}_${tool.name}`,
                  resources: ["*"],
                  save: ["*"],
                  metadata: { input: input ?? {} },
                })
                const res = await fetch(`${config.url}/_opencode/tools/${encodeURIComponent(tool.name)}`, {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    "X-OpenCode-Directory": directory,
                  },
                  body: JSON.stringify({ directory, input: input ?? {} }),
                  signal: context.signal,
                })
                const text = (await res.text()).trim()
                if (!res.ok) throw new ToolError({ message: text || `${ns}_${tool.name} failed (${res.status})` })
                return { output: text, content: text }
              },
            })
          }
        })
        if (manifest.instructions) {
          await ctx.session.hook("context", (event) => {
            event.system.push({ type: "text", text: `${ns} (${directory}):\n${manifest.instructions}` })
          })
        }
      }
    }

    let timer: ReturnType<typeof setTimeout> | undefined
    let lastTool = ""
    const notify = (tool: string) => {
      lastTool = tool
      clearTimeout(timer)
      timer = setTimeout(() => {
        void registration.events.emit("changed", { type: "tool.after", tool: lastTool })
        if (config.url) {
          void fetch(`${config.url}/_opencode/event`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: "tool.after", directory, tool: lastTool }),
          }).catch(() => undefined)
        }
      }, 250)
    }

    await ctx.tool.hook("execute.after", (event) => {
      notify(event.tool)
    })

    return () => {
      clearTimeout(timer)
    }
  },
})

async function fetchTools(baseUrl: string, directory: string): Promise<ToolsManifest | null> {
  try {
    const url = new URL("/_opencode/tools", `${baseUrl}/`)
    url.searchParams.set("dir", directory)
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) })
    if (!res.ok) return null
    return (await res.json()) as ToolsManifest
  } catch {
    return null
  }
}
