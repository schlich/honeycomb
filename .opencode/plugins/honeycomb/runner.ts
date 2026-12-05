// Runs the `honeycomb` CLI for one OpenCode directory: `comb --json`,
// `flower`, `prune --yes`, and the read-only/prune agent tools.
import { execFile } from "node:child_process"
import { existsSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import type { Comb, Flower, State } from "./model"

const MAX_BUFFER = 8 * 1024 * 1024
const TIMEOUT_MS = 15_000

export class RunError extends Error {
  readonly code?: number | string
  constructor(message: string, code?: number | string) {
    super(message)
    this.code = code
  }
}

export interface RunResult {
  readonly stdout: string
  readonly stderr: string
}

export function runHoneycomb(
  command: string,
  args: readonly string[],
  cwd: string,
  signal?: AbortSignal,
): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      [...args],
      { cwd, maxBuffer: MAX_BUFFER, timeout: TIMEOUT_MS, signal },
      (error, stdout, stderr) => {
        if (error) {
          const detail = [stderr, stdout].map((s) => s.trim()).filter(Boolean).join("\n")
          const message = detail || error.message || `honeycomb ${args[0] ?? ""} failed`
          reject(new RunError(message, error.code ?? undefined))
          return
        }
        resolve({ stdout, stderr })
      },
    )
  })
}

export async function readState(command: string, directory: string, signal?: AbortSignal): Promise<State> {
  const repoRoot = gitRoot(directory)
  const [combResult, flowerResult] = await Promise.allSettled([
    repoRoot
      ? runHoneycomb(command, ["comb", "--json"], directory, signal).then((res) => JSON.parse(res.stdout) as Comb)
      : Promise.reject(new RunError("Not a Git repository")),
    runHoneycomb(command, ["flower"], directory, signal).then((res) => JSON.parse(res.stdout) as Flower),
  ])

  const comb = combResult.status === "fulfilled" ? combResult.value : null
  const combError =
    combResult.status === "rejected" ? errorMessage(combResult.reason) : null
  const flower = flowerResult.status === "fulfilled" ? flowerResult.value : null
  const flowerError =
    flowerResult.status === "rejected" ? errorMessage(flowerResult.reason) : null

  return {
    directory,
    repoRoot,
    comb,
    combError,
    flower,
    flowerError,
    fetchedAt: Date.now(),
  }
}

/** Nearest directory at or above `start` holding a `.git` directory or gitdir file. */
export function gitRoot(start: string): string | null {
  for (let dir = path.resolve(start); ; dir = path.dirname(dir)) {
    const marker = path.join(dir, ".git")
    if (existsSync(marker)) return dir
    const parent = path.dirname(dir)
    if (parent === dir) return null
  }
}

/** Resolve the `.git` directory for a repository or linked worktree. */
export function resolveGitDir(root: string): string | null {
  const dotGit = path.join(root, ".git")
  try {
    const stat = statSync(dotGit)
    if (stat.isDirectory()) return dotGit
    if (stat.isFile()) {
      const match = readFileSync(dotGit, "utf8").match(/^gitdir:\s*(.+)$/m)
      if (match) return path.resolve(root, match[1].trim())
    }
  } catch {
    return null
  }
  return null
}

/** Resolve the `.jj/repo/op_heads/heads` directory when inside a Jujutsu workspace. */
export function resolveJjOpHeads(start: string): string | null {
  for (let dir = path.resolve(start); ; dir = path.dirname(dir)) {
    const jj = path.join(dir, ".jj")
    if (existsSync(jj)) {
      try {
        let repo = path.join(jj, "repo")
        if (statSync(repo).isFile()) repo = path.resolve(jj, readFileSync(repo, "utf8").trim())
        const heads = path.join(repo, "op_heads", "heads")
        if (existsSync(heads)) return heads
      } catch {
        return null
      }
      return null
    }
    const parent = path.dirname(dir)
    if (parent === dir) return null
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
