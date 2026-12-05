// OpenCode 2 server plugin for Honeycomb. In every directory it publishes the
// repository's rule-of-six comb (when inside a Git repo) and the host's
// seven-area flower to OpenCode's desktop GUI through the `honeycomb` RPC
// (rpc.ts), and gives the agent the five honeycomb tools (`honeycomb_comb`,
// `honeycomb_prune`, `honeycomb_sessions`, `honeycomb_sidebar`,
// `honeycomb_flower`) unless a `honeycomb` MCP server is already configured.
//
// Options (from the `plugins` entry in opencode.json):
//   command   honeycomb executable (default: `honeycomb` on PATH; the Nix
//             package substitutes its own store path)
//   codemode  expose the tools through Code Mode (OpenCode's default: true)
import { existsSync, watch, type FSWatcher } from "node:fs"
import path from "node:path"
import { Plugin } from "@opencode/plugin"
import { Error as ToolError } from "@opencode/plugin/promise/tool"
import { summarize, type State } from "./model"
import { Honeycomb } from "./rpc"
import { errorMessage, gitRoot, readState, resolveGitDir, resolveJjOpHeads, runHoneycomb } from "./runner"

const NAMESPACE = "honeycomb"
const DEFAULT_COMMAND = "honeycomb"
const SETTLE_MS = 350

const INSTRUCTIONS =
  "Honeycomb keeps every collection a person navigates to six members. Call `honeycomb_comb` before starting a topic, workspace or worktree; when a count is over six, finish, park or abandon one first."

interface ToolSpec {
  readonly name: string
  readonly description: string
  readonly input: Record<string, unknown>
  readonly args: (input: Record<string, unknown>) => readonly string[]
  readonly mutates?: boolean
}

const DIRECTORY_PROP = {
  type: "string",
  description: "The repository to look at (default: this session's working directory).",
}

const TOOLS: readonly ToolSpec[] = [
  {
    name: "comb",
    description:
      "Count this repository's open topics, stray jj changes, worktrees, open luvus tasks and workspaces, and Claude's live sessions per area against the limit of six. Returns JSON.",
    input: { type: "object", properties: { directory: DIRECTORY_PROP }, additionalProperties: false },
    args: () => ["comb", "--json"],
  },
  {
    name: "prune",
    description:
      "List or remove what trunk already holds: delivered branches with their worktrees, detached delivered worktrees, and stale leases of finished luvus tasks. Pass yes: true to remove them.",
    input: {
      type: "object",
      properties: {
        directory: DIRECTORY_PROP,
        yes: { type: "boolean", description: "Remove them instead of listing them." },
      },
      additionalProperties: false,
    },
    args: (input) => (input.yes ? ["prune", "--yes"] : ["prune"]),
    mutates: true,
  },
  {
    name: "sessions",
    description:
      "Each area's live Claude sessions, most recently active first, marked `gone` when its directory no longer exists and `beyond` past the sixth of its area. Returns JSON.",
    input: { type: "object", properties: {}, additionalProperties: false },
    args: () => ["sessions", "--json"],
  },
  {
    name: "sidebar",
    description:
      "The Claude desktop sidebar refiled under the seven areas: each area's live sessions, absorbed sections, and kept sections. Plan only.",
    input: { type: "object", properties: {}, additionalProperties: false },
    args: () => ["sidebar"],
  },
  {
    name: "flower",
    description:
      "What each of the seven areas holds now: live Claude sessions, open luvus tasks, niri workspace windows, and knowledge-base notes, six at a time. Returns JSON.",
    input: { type: "object", properties: {}, additionalProperties: false },
    args: () => ["flower"],
  },
]

export default Plugin.define({
  id: "honeycomb",
  async setup(ctx) {
    const directory = ctx.location.directory
    const options = ctx.options as Record<string, unknown>
    const command = stringOption(options, "command") ?? DEFAULT_COMMAND
    const codemode = typeof options.codemode === "boolean" ? options.codemode : undefined

    let current: { state: State; version: string } | undefined
    let unavailable: string | undefined
    let reading: Promise<void> | undefined
    let again = false
    let disposed = false

    const registration = await ctx.rpc.register(Honeycomb, {
      state: async (_input, context) => {
        if (!current) await refresh()
        if (!current) {
          const reason = unavailable ?? "honeycomb has not read this directory yet"
          return context.error("unavailable", reason, { reason })
        }
        return current.state
      },
      refresh: async () => {
        await refresh()
        return current
          ? { version: current.version, summary: summarize(current.state) }
          : { unavailable: unavailable ?? "unknown" }
      },
      prune: async (_input, context) => {
        try {
          const res = await runHoneycomb(command, ["prune", "--yes"], directory)
          await refresh()
          return {
            output: res.stdout.trim() || "Pruned.",
            summary: current ? summarize(current.state) : null,
          }
        } catch (error) {
          const reason = errorMessage(error)
          return context.error("failed", reason, { reason })
        }
      },
    })

    function refresh(): Promise<void> {
      if (disposed) return Promise.resolve()
      if (reading) {
        again = true
        return reading
      }
      reading = (async () => {
        do {
          again = false
          try {
            const state = await readState(command, directory)
            if (disposed) return
            if (!state.comb && !state.flower) {
              unavailable = state.flowerError ?? state.combError ?? "honeycomb failed"
              continue
            }
            unavailable = undefined
            const version = versionOf(state)
            const changed = !current || current.version !== version
            current = { state, version }
            if (changed) {
              await registration.events.emit("changed", { version, summary: summarize(state) as never })
            }
          } catch (error) {
            if (disposed) return
            unavailable = errorMessage(error)
          }
        } while (again && !disposed)
      })().finally(() => {
        reading = undefined
      })
      return reading
    }

    let timer: ReturnType<typeof setTimeout> | undefined
    const soon = () => {
      if (disposed) return
      clearTimeout(timer)
      timer = setTimeout(() => void refresh(), SETTLE_MS)
    }

    const configured = await ctx.mcp
      .list()
      .then((servers) => servers.data.some((server) => server.name === NAMESPACE))
      .catch(() => false)

    if (!configured) {
      await ctx.tool.transform((editor) => {
        editor.namespace({
          name: NAMESPACE,
          description: `Honeycomb for ${directory}: keep open topics, worktrees, tasks and sessions within six.`,
        })
        for (const tool of TOOLS) {
          editor.add({
            name: tool.name,
            description: tool.description,
            input: tool.input as never,
            options: { namespace: NAMESPACE, ...(codemode === undefined ? {} : { codemode }) },
            execute: async (rawInput, context) => {
              const input = (rawInput ?? {}) as Record<string, unknown>
              await ctx.permission.assert({
                sessionID: context.sessionID,
                agent: context.agent,
                action: `${NAMESPACE}_${tool.name}`,
                resources: ["*"],
                save: ["*"],
                metadata: { input },
              })
              const where = typeof input.directory === "string" && input.directory.trim() !== ""
                ? path.resolve(directory, input.directory)
                : directory
              if (!existsSync(where)) {
                throw new ToolError({ message: `no such directory: ${where}` })
              }
              try {
                const res = await runHoneycomb(command, tool.args(input), where, context.signal)
                const text = res.stdout.trim()
                if (tool.mutates) soon()
                return { output: text, content: text }
              } catch (error) {
                throw new ToolError({ message: errorMessage(error) })
              }
            },
          })
        }
      })
      await ctx.session.hook("context", (event) => {
        event.system.push({ type: "text", text: `honeycomb (${directory}):\n${INSTRUCTIONS}` })
      })
    }

    await ctx.tool.hook("execute.after", (event) => {
      if (!event.tool.startsWith(`${NAMESPACE}_`)) soon()
    })

    const watchers = watchRepo(directory, soon)
    void refresh()

    return () => {
      disposed = true
      clearTimeout(timer)
      for (const watcher of watchers) watcher.close()
    }
  },
})

function watchRepo(directory: string, changed: () => void): FSWatcher[] {
  const watchers: FSWatcher[] = []
  const add = (target: string | null) => {
    if (!target || !existsSync(target)) return
    try {
      watchers.push(watch(target, () => changed()))
    } catch {
      // Ignore platforms or transient paths that cannot be watched.
    }
  }
  const root = gitRoot(directory)
  if (root) {
    const gitDir = resolveGitDir(root)
    if (gitDir) {
      add(path.join(gitDir, "HEAD"))
      add(path.join(gitDir, "refs", "heads"))
      add(path.join(gitDir, "worktrees"))
    }
  }
  add(resolveJjOpHeads(directory))
  return watchers
}

function versionOf(state: State): string {
  const combKey = state.comb
    ? JSON.stringify({
        c: state.comb.collections.map((c) => [c.collection, c.count, c.members]),
        d: state.comb.delivered,
        l: state.comb.leftover_worktrees,
        s: state.comb.stale_leases,
      })
    : (state.combError ?? "")
  const flowerKey = state.flower
    ? JSON.stringify({
        a: state.flower.areas.map((a) => [
          a.name,
          a.kinds.sessions?.total,
          a.kinds.tasks?.total,
          a.kinds.windows?.total,
          a.kinds.notes?.total,
        ]),
        u: [state.flower.unfiled?.sessions?.total, state.flower.unfiled?.tasks?.total],
      })
    : (state.flowerError ?? "")
  return `${hash(combKey)}|${hash(flowerKey)}`
}

function hash(text: string): string {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}

function stringOption(options: Record<string, unknown>, key: string): string | undefined {
  const value = options[key]
  return typeof value === "string" && value.trim() !== "" ? value : undefined
}
