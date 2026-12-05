# Honeycomb Plugin SDK

Zero-dependency, dual-topology navigation SDK that lets any engineering domain (personal areas, Jujutsu DAGs, LSP call graphs, live traces, agent fleets, or `http-nu` backends) reuse Honeycomb's canonical 2D Hex Flower + 3D Axial Cube primitives.

## Directory Layout (6/6 seated)

| File | Role |
| --- | --- |
| `core.js` | Canonical Honeycomb geometry & key bindings (`nix/default.nix` parity: `project`, `lift`, `rotate`, `cubeFaces`, `seatMembers`) |
| `engine.js` | `createHoneycombEngine` runtime (plugin registry, cross-domain URI portals, `NORMAL`/`SELECT`/`ACT`, `freezeWhileFocused`, `census()`) + `createHttpNuPlugin` adapter |
| `types.d.ts` | Complete TypeScript contract for plugin authors |
| `plugins/` | 5 reference domain plugins (`areas.js`, `jj.js`, `lsp.js`, `traces.js`, `agents.js`) |
| `rocket.js` | Domain-agnostic Datastar + Rocket (`<honeycomb-nav>` + `<honeycomb-toast>`) shell |
| `test.mjs` | Zero-dependency Node test suite (`node sdk/test.mjs`) |

## Writing a Plugin

A minimal plugin needs only `id`, `title`, `scheme`, `rootUri`, and `flower(uri, ctx)`. Implementing `axes()`, `verbs()`, `execute()`, `census()`, and `subscribe()` unlocks 3D Cube axis glides, Helix-style `SELECT → ACT`, rule-of-6 auditing, and live updates:

```js
import { createHoneycombEngine } from './engine.js'

const myPlugin = {
  id: 'my-domain',
  title: 'My Domain',
  scheme: 'mydom',
  rootUri: 'mydom://root',
  seatPolicy: { strategy: 'pinned', freezeWhileFocused: true },

  flower(uri, ctx) {
    return {
      centre: { id: 'root', uri, label: 'Root' },
      ring: {
        e:  { id: 'a', uri: 'mydom://a', label: 'Node A' },
        ne: { id: 'p', uri: 'jj://honeycomb/kqz1', label: 'Open JJ' }, // cross-domain portal!
      },
    }
  },

  axes(uri, ctx) {
    return {
      anchor: { id: 'root', uri, label: 'Root' },
      x: { name: 'Sibling', short: 'SIB', plusLabel: 'Next', minusLabel: 'Prev', plus: null, minus: null },
      y: { name: 'Stack',   short: 'STK', plusLabel: 'Up',   minusLabel: 'Down', plus: null, minus: null },
      z: { name: 'Depth',   short: 'DEP', plusLabel: 'In',   minusLabel: 'Out',  plus: null, minus: null },
    }
  },
}

const engine = createHoneycombEngine({ plugins: [myPlugin] })
```

## Cross-Domain Portals & `http-nu` Backends

- Any petal or 3D axis neighbor whose `uri` uses another registered plugin's scheme (e.g. `area://nix/tasks/t-nix-1` → `jj://honeycomb/kqz1` → `lsp://honeycomb/fn:computeViews`) seamlessly hands off to that plugin and unwinds back across the portal when the user presses `o`.
- Use `createHttpNuPlugin({ id, title, scheme, rootUri, baseUrl: '/api/plugin', eventsUrl: '/events' })` to connect a Nushell `http-nu` server implementing `GET /api/plugin/flower`, `GET /api/plugin/axes`, and `POST /api/plugin/execute`.

## Testing

```bash
node sdk/test.mjs
```
