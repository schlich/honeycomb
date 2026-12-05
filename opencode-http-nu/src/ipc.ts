// Contracts connecting opencode-http-nu's three processes:
//   - `HttpNuRpc`  server plugin (index.ts) -> desktop window (gui.tsx)
//   - `HostIpc`    desktop main process -> desktop window (Electron IPC)
import { Ipc } from "@opencode/plugin/gui"
import { Rpc } from "@opencode/plugin/rpc"
import { Schema } from "effect"

export const HttpNuRpc = Rpc.define({
  id: "opencode-http-nu",
  methods: {},
  events: {
    /** Emitted after an agent tool runs in a directory, so the embedded http-nu app can refresh. */
    changed: {
      schema: {
        type: "object",
        properties: {
          type: { type: "string" },
          tool: { type: "string" },
        },
        required: ["type"],
      },
    },
  },
})

export const PillToneSchema = Schema.Union([
  Schema.Literal("success"),
  Schema.Literal("warning"),
  Schema.Literal("danger"),
])

export const PillRowSchema = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  detail: Schema.optional(Schema.String),
  icon: Schema.optional(Schema.String),
  tone: Schema.optional(PillToneSchema),
  /** Optional relative HTTP endpoint (e.g. "/prune") to POST when clicked instead of opening the panel. */
  action: Schema.optional(Schema.String),
})

export const PillSchema = Schema.Struct({
  label: Schema.String,
  title: Schema.optional(Schema.String),
  icon: Schema.optional(Schema.String),
  tone: Schema.optional(PillToneSchema),
  rows: Schema.optional(Schema.Array(PillRowSchema)),
})

export const HostStateSchema = Schema.Struct({
  ready: Schema.Boolean,
  url: Schema.NullOr(Schema.String),
  error: Schema.NullOr(Schema.String),
})

export const HostIpc = Ipc.define({
  id: "opencode-http-nu.host",
  state: HostStateSchema,
  methods: {
    mount: {
      input: Schema.Struct({
        key: Schema.String,
        directory: Schema.String,
        sessionId: Schema.optional(Schema.String),
        themeCss: Schema.optional(Schema.String),
      }),
      output: Schema.Struct({
        embedId: Schema.String,
        url: Schema.String,
      }),
    },
    navigate: {
      input: Schema.Struct({
        key: Schema.String,
        directory: Schema.String,
        sessionId: Schema.optional(Schema.String),
        themeCss: Schema.optional(Schema.String),
      }),
      output: Schema.Struct({
        url: Schema.String,
      }),
    },
    unmount: {
      input: Schema.Struct({ key: Schema.String }),
    },
    reload: {
      input: Schema.Struct({ key: Schema.String }),
    },
    focus: {
      input: Schema.Struct({ key: Schema.String }),
    },
    notify: {
      input: Schema.Struct({
        directory: Schema.String,
        type: Schema.String,
        tool: Schema.optional(Schema.String),
      }),
    },
    pill: {
      input: Schema.Struct({ directory: Schema.String }),
      output: Schema.NullOr(PillSchema),
    },
    action: {
      input: Schema.Struct({
        path: Schema.String,
        directory: Schema.String,
      }),
      output: Schema.Struct({
        ok: Schema.Boolean,
        text: Schema.String,
      }),
    },
  },
  events: {
    /** Emitted when a pill should re-fetch (after an action or notify). */
    refreshPill: Schema.Struct({ directory: Schema.String }),
  },
})

export type PillData = typeof PillSchema.Type
export type PillRowData = typeof PillRowSchema.Type
