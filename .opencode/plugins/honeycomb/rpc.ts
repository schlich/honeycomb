// The Honeycomb RPC: how the server plugin hands a repository's rule-of-six
// comb and the host's seven-area flower to OpenCode's desktop GUI, and runs
// `honeycomb prune --yes` on request. Calls and events carry their location.
import { Rpc } from "@opencode/plugin/rpc"

const object = { type: "object" } as const

export const Honeycomb = Rpc.define({
  id: "honeycomb",
  methods: {
    /** This repository's comb (when inside a Git repo) and the host's seven-area flower. */
    state: {
      input: { type: "object", additionalProperties: false },
      output: object,
      errors: {
        unavailable: {
          type: "object",
          properties: { reason: { type: "string" } },
          required: ["reason"],
        },
      },
    },
    /** Re-read comb and flower now. */
    refresh: {
      input: { type: "object", additionalProperties: false },
      output: object,
    },
    /** Remove delivered branches, detached delivered worktrees, and stale leases (`honeycomb prune --yes`). */
    prune: {
      input: { type: "object", additionalProperties: false },
      output: object,
      errors: {
        failed: {
          type: "object",
          properties: { reason: { type: "string" } },
          required: ["reason"],
        },
      },
    },
  },
  events: {
    /** Comb or flower changed: carries a compact summary for pills and triggers a view reload. */
    changed: {
      schema: {
        type: "object",
        properties: {
          version: { type: "string" },
          summary: object,
        },
        required: ["version", "summary"],
      },
    },
  },
})
