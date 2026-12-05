# opencode-http-nu

A generic OpenCode 2 plugin host for writing GUI panels, composer pills, and
agent tools in **Nushell + `http-nu` + `xs` (`cross.stream`) + Datastar + Rocket**.

Instead of writing TypeScript/SolidJS and maintaining a Vite build per plugin,
install `opencode-http-nu` once and point `options.script` (or `options.url` /
`options.store` + `options.topic`) at any `http-nu` handler.

## How it works

- **Desktop main process (`src/gui.tsx` `main`)**: spawns `http-nu` on an
  ephemeral `127.0.0.1` port (with `--datastar`, `--watch`, and optional
  `--store` / `--services` / `--topic`), mounts an Electron `WebContentsView`
  into OpenCode's panel layout via `ctx.embeds.create`, injects OpenCode's live
  theme CSS tokens (`--opencode-*`), opens external links in the system browser,
  and tears down `http-nu` on exit.
- **Desktop window (`src/gui.tsx` `setup`)**: registers a side `Panel` rendering
  `<ctx.embeds.View>`, `Command`, `MenuItem`, and an optional `ComposerPill`
  backed by `GET /_opencode/pill`.
- **Server plugin (`src/index.ts`)**: forwards `tool.execute.after` hooks to
  `POST /_opencode/event` so your Nushell handler can `.bus pub` or `.append`
  to `xs` and stream live Datastar SSE patches into the panel. When
  `options.url` is set, also loads optional agent tools from
  `GET /_opencode/tools`.

## `http-nu` handler convention

| Route | Purpose |
| ----- | ------- |
| `GET /?dir=...&session=...` | HTML page rendered inside the panel (`use http-nu/datastar *` + `SCRIPT-DATASTAR`) |
| `GET /events?dir=...` | Datastar SSE stream (`to datastar-patch-elements \| to sse`) |
| `POST /_opencode/event` | Receives `{ type, directory, tool }` on agent tool completions (optional) |
| `GET /_opencode/pill?dir=...` | Returns `{ label, title?, icon?, tone?, rows? }` JSON for the ComposerPill, or `204` for none (optional) |
| `GET /_opencode/tools` | Returns `{ instructions?, tools: [{ name, description, inputSchema }] }` (optional, when `options.url` is set) |
| `POST /_opencode/tools/:name` | Runs a declared tool with `{ directory, input }` (optional) |

### Injected OpenCode theme CSS variables

Your page receives `--opencode-bg`, `--opencode-raised`, `--opencode-text`,
`--opencode-muted`, `--opencode-border`, `--opencode-ok`, `--opencode-warn`,
`--opencode-error`, and `--opencode-mono` automatically via `insertCSS`.

## Example (`opencode.json`)

```json
{
  "plugins": [
    {
      "package": "/path/to/opencode-http-nu",
      "options": {
        "title": "Honeycomb",
        "icon": "dot-grid",
        "bind": "mod+shift+g",
        "slash": "honeycomb-nu",
        "script": "/path/to/opencode-http-nu/example/honeycomb.nu",
        "datastar": true,
        "watch": true
      }
    }
  ]
}
```

See [`example/honeycomb.nu`](example/honeycomb.nu) for a full Honeycomb panel
written in pure Nushell + `http-nu` + Datastar.
