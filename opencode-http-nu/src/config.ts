// Options parsing and URL / argv construction for `opencode-http-nu`.
import type { IconName } from "@opencode/plugin/gui"

export interface HttpNuConfig {
  /** Display title for the side panel tab, command, and menu item. */
  readonly title: string
  /** Command palette description. */
  readonly description: string
  /** OpenCode icon name for the session panel menu item. */
  readonly icon: IconName
  /** Keybind for toggling the panel (e.g. "mod+shift+h"). */
  readonly bind?: string
  /** Optional slash command name (without leading slash). */
  readonly slash?: string
  /** Namespace for optional agent tools served by `/_opencode/tools`. */
  readonly namespace: string
  /** Connect to an already-running http-nu server instead of spawning one. */
  readonly url?: string
  /** Path to the Nushell script passed to `http-nu <addr> <script>`. */
  readonly script?: string
  /** Path to the `http-nu` binary (default: "http-nu" on PATH). */
  readonly httpNu: string
  /** Pass `--datastar` to serve the embedded Datastar bundle locally. */
  readonly datastar: boolean
  /** Pass `--watch` for live-reloading scripts on edit. */
  readonly watch: boolean
  /** Optional cross.stream (`xs`) store directory (`--store <dir>`). */
  readonly store?: string
  /** Enable cross.stream actors/services (`--services`). */
  readonly services: boolean
  /** Optional cross.stream topic handler (`--topic <topic>`). */
  readonly topic?: string
  /** Additional NU_LIB_DIRS (`-I <dir>`). */
  readonly includePaths: readonly string[]
  /** Extra environment variables passed to the spawned `http-nu` process. */
  readonly env: Readonly<Record<string, string>>
  /** Path loaded inside the embed (default: "/"). */
  readonly path: string
  /** Poll/fetch `/_opencode/pill` to render a ComposerPill (default: true). */
  readonly pill: boolean
  /** Load optional agent tools from `/_opencode/tools` (default: true). */
  readonly tools: boolean
}

export function parseConfig(raw: Record<string, unknown>): HttpNuConfig {
  const title = str(raw.title) ?? "http-nu"
  const namespace = str(raw.namespace) ?? slug(title)
  const env: Record<string, string> = {}
  if (raw.env && typeof raw.env === "object" && !Array.isArray(raw.env)) {
    for (const [k, v] of Object.entries(raw.env as Record<string, unknown>)) {
      if (typeof v === "string") env[k] = v
    }
  }
  const includePaths = Array.isArray(raw.includePaths)
    ? raw.includePaths.filter((v): v is string => typeof v === "string" && v.trim() !== "")
    : []

  return {
    title,
    description: str(raw.description) ?? `Embedded ${title} (http-nu + Datastar)`,
    icon: (str(raw.icon) ?? "globe") as IconName,
    bind: str(raw.bind),
    slash: str(raw.slash),
    namespace,
    url: str(raw.url)?.replace(/\/+$/, ""),
    script: str(raw.script),
    httpNu: str(raw.httpNu) ?? "http-nu",
    datastar: bool(raw.datastar, true),
    watch: bool(raw.watch, true),
    store: str(raw.store),
    services: bool(raw.services, false),
    topic: str(raw.topic),
    includePaths,
    env,
    path: normalizePath(str(raw.path) ?? "/"),
    pill: bool(raw.pill, true),
    tools: bool(raw.tools, true),
  }
}

/** Build the exact CLI arguments for `http-nu`. */
export function httpNuArgs(config: HttpNuConfig, addr: string): string[] {
  const args: string[] = ["--log-format", "jsonl"]
  if (config.datastar) args.push("--datastar")
  if (config.watch) args.push("--watch")
  if (config.store) args.push("--store", config.store)
  if (config.services) args.push("--services")
  if (config.topic) args.push("--topic", config.topic)
  for (const dir of config.includePaths) args.push("-I", dir)
  args.push(addr)
  if (config.script) args.push(config.script)
  return args
}

/** Build the embedded page URL for a session directory. */
export function panelUrl(
  baseUrl: string,
  params: { readonly path?: string; readonly directory: string; readonly sessionId?: string },
): string {
  const url = new URL(normalizePath(params.path ?? "/"), `${baseUrl.replace(/\/+$/, "")}/`)
  url.searchParams.set("dir", params.directory)
  if (params.sessionId) url.searchParams.set("session", params.sessionId)
  return url.toString()
}

function normalizePath(p: string): string {
  return p.startsWith("/") ? p : `/${p}`
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "http-nu"
}
