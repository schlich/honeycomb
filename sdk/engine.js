// Honeycomb Plugin Runtime Engine + Remote http-nu Adapter
// Orchestrates multiple domain plugins over shared 2D Flower / 3D Cube topologies,
// cross-domain URI portals, Helix-style modal SELECT/ACT, seat-freeze buffering, and Census.

import {
  LIMIT,
  COMPASS,
  DIR_KEY,
  AXIS_ENDS,
  AXIS_ORDER,
  axisRolesFor,
  axisSignToDir,
  parseUri,
} from './core.js'

const DEFAULT_VERBS = [
  { seat: 'e',  id: 'open',    label: 'Open',     sub: 'primary',  tone: 'primary' },
  { seat: 'se', id: 'inspect', label: 'Inspect',  sub: 'details',  tone: 'normal' },
  { seat: 'sw', id: 'copy',    label: 'Copy URI', sub: 'address',  tone: 'normal' },
  { seat: 'w',  id: 'undo',    label: 'Undo',     sub: 'last edit', tone: 'normal' },
]

function synthesizeAxes(flower, uri, parentEntry) {
  const ringEntries = COMPASS.map((d) => flower.ring?.[d]).filter((c) => c && !c.dim)
  const firstChild = ringEntries[0]
  const pag = flower.pagination
  return {
    anchor: flower.centre,
    x: {
      name: 'Lateral',
      short: 'LAT',
      plusLabel: 'Next',
      minusLabel: 'Prev',
      minus: ringEntries[3] ? { label: ringEntries[3].label, sub: ringEntries[3].sub, uri: ringEntries[3].uri, over: ringEntries[3].over } : null,
      plus: ringEntries[0] ? { label: ringEntries[0].label, sub: ringEntries[0].sub, uri: ringEntries[0].uri, over: ringEntries[0].over } : null,
    },
    y: {
      name: 'Stack',
      short: 'STK',
      plusLabel: 'Prev',
      minusLabel: 'Next',
      plus: pag && pag.page > 1 ? { label: `Page ${pag.page - 1}/${pag.pages}`, sub: 'prev six', uri, page: pag.page - 1 } : null,
      minus: pag && pag.page < pag.pages ? { label: `Page ${pag.page + 1}/${pag.pages}`, sub: 'next six', uri, page: pag.page + 1, over: true } : null,
    },
    z: {
      name: 'Depth',
      short: 'DEP',
      plusLabel: 'In',
      minusLabel: 'Out',
      minus: parentEntry ? { label: parentEntry.label, sub: 'back', uri: parentEntry.uri, page: parentEntry.page } : null,
      plus: firstChild
        ? { label: firstChild.label, sub: 'enter', uri: firstChild.uri, over: firstChild.over, portalScheme: firstChild.portalScheme }
        : { label: 'Actions', sub: 'verb ring', openAct: true },
    },
  }
}

export function createHoneycombEngine(options) {
  const limit = options?.limit || LIMIT
  const pluginsByScheme = new Map()
  const pluginsList = []
  const pluginUnsubs = new Map()
  const listeners = new Set()

  const state = {
    uri: '',
    page: 1,
    topology: options?.topology || 'hex',
    stepPolicy: options?.stepPolicy || 'focus',
    mode: 'NORMAL',
    focusDir: null,
    selectedDirs: new Set(),
    rotation: 0,
    yaw: 0,
    pitch: 0,
    history: [], // [{ uri, page, label, scheme }]
    undoStack: [], // [{ label, uri, page, undo }]
    pendingUpdates: 0,
    pendingSummary: '',
    frozenSnapshot: null, // cached { flower, axes } when freezeWhileFocused holds live updates
    status: '2D Hex Flower · h l y u n m focus a seat, tap twice or i to enter, Tab for 3D Cube',
  }

  const emitEvent = (kind, detail) => {
    if (typeof options?.onEvent === 'function') {
      options.onEvent({ kind, detail, uri: state.uri, topology: state.topology, mode: state.mode })
    }
  }

  const activePlugin = () => {
    const { scheme } = parseUri(state.uri)
    return pluginsByScheme.get(scheme) || pluginsList[0]
  }

  const isSeatFrozen = (plugin) => {
    if (!plugin?.seatPolicy?.freezeWhileFocused) return false
    if (state.mode !== 'NORMAL') return true
    if (state.focusDir !== null) return true
    // Also freeze when zoomed inside a live trace/item so seats never shuffle while triaging
    return state.uri !== plugin.rootUri
  }

  const computePluginContext = () => ({
    page: state.page,
    limit,
    focusedDir: state.focusDir,
    selectedUris: [],
    canUndo: state.undoStack.length > 0,
  })

  const buildSnapshot = (plugin, uri, ctx) => {
    const flower = plugin.flower(uri, ctx)
    const parentEntry = state.history.length > 0 ? state.history[state.history.length - 1] : null
    const axes = typeof plugin.axes === 'function'
      ? plugin.axes(uri, ctx)
      : synthesizeAxes(flower, uri, parentEntry)
    return { uri, page: ctx.page, pluginId: plugin.id, flower, axes }
  }

  const getActiveSnapshot = () => {
    const plugin = activePlugin()
    if (!plugin) throw new Error('honeycomb: no plugins registered')
    const ctx = computePluginContext()
    if (
      state.frozenSnapshot &&
      state.frozenSnapshot.uri === state.uri &&
      state.frozenSnapshot.page === state.page &&
      state.frozenSnapshot.pluginId === plugin.id
    ) {
      return state.frozenSnapshot
    }
    const snap = buildSnapshot(plugin, state.uri, ctx)
    if (isSeatFrozen(plugin)) {
      state.frozenSnapshot = snap
    } else {
      state.frozenSnapshot = null
    }
    return snap
  }

  const clearFreeze = () => {
    state.frozenSnapshot = null
    state.pendingUpdates = 0
    state.pendingSummary = ''
  }

  const notify = () => {
    const snap = frame()
    for (const fn of listeners) fn(snap)
  }

  const register = (plugin) => {
    if (!plugin?.scheme || !plugin?.id || typeof plugin.flower !== 'function') {
      throw new Error('honeycomb: plugin requires id, scheme, rootUri, and flower()')
    }
    if (pluginsByScheme.has(plugin.scheme)) {
      const oldUnsub = pluginUnsubs.get(plugin.scheme)
      if (oldUnsub) oldUnsub()
      const idx = pluginsList.findIndex((p) => p.scheme === plugin.scheme)
      if (idx >= 0) pluginsList[idx] = plugin
    } else {
      pluginsList.push(plugin)
    }
    pluginsByScheme.set(plugin.scheme, plugin)

    if (typeof plugin.subscribe === 'function') {
      const unsub = plugin.subscribe((summary) => {
        const cur = activePlugin()
        if (cur?.scheme === plugin.scheme && isSeatFrozen(plugin)) {
          // Ensure we have a frozen snapshot captured before live updates mutate view
          if (!state.frozenSnapshot) {
            state.frozenSnapshot = buildSnapshot(plugin, state.uri, computePluginContext())
          }
          state.pendingUpdates += 1
          state.pendingSummary = summary || `${state.pendingUpdates} buffered update${state.pendingUpdates === 1 ? '' : 's'}`
          state.status = `Seats frozen (${state.pendingUpdates} live update${state.pendingUpdates === 1 ? '' : 's'} buffered · press r to refresh)`
        }
        notify()
      })
      pluginUnsubs.set(plugin.scheme, unsub)
    }
  }

  for (const p of options?.plugins || []) register(p)
  state.uri = options?.initialUri || pluginsList[0]?.rootUri || ''

  const resolveTargets = (centre, ring) => {
    if (state.selectedDirs.size > 0) {
      return [...state.selectedDirs].map((d) => ring[d]).filter(Boolean)
    }
    if (state.focusDir && ring[state.focusDir]) {
      return [ring[state.focusDir]]
    }
    return centre ? [centre] : []
  }

  const buildCensus = () => {
    const reports = pluginsList.map((p) => {
      const entries = typeof p.census === 'function' ? p.census() : []
      const overCount = entries.filter((e) => e.over).length
      return {
        pluginId: p.id,
        scheme: p.scheme,
        title: p.title,
        entries,
        overCount,
      }
    })
    const totalOver = reports.reduce((acc, r) => acc + r.overCount, 0)
    return { reports, totalOver }
  }

  const buildCrumbs = (plugin, flower) => {
    const domainCrumbs = (flower.crumbs || [{ label: flower.centre?.label || plugin.title, uri: state.uri, page: state.page }]).map((c) => ({
      label: c.label,
      uri: c.uri,
      page: c.page ?? 1,
      scheme: parseUri(c.uri).scheme || plugin.scheme,
      isPortal: false,
    }))

    // Prepend cross-domain portal ancestors from navigation history
    const portalPrefix = []
    for (let i = 0; i < state.history.length; i++) {
      const h = state.history[i]
      if (h.scheme !== plugin.scheme) {
        const last = portalPrefix[portalPrefix.length - 1]
        if (!last || last.uri !== h.uri) {
          portalPrefix.push({
            label: h.label,
            uri: h.uri,
            page: h.page,
            scheme: h.scheme,
            isPortal: true,
            historyIndex: i,
          })
        }
      }
    }

    if (portalPrefix.length > 0 && domainCrumbs.length > 0) {
      domainCrumbs[0] = { ...domainCrumbs[0], isPortal: true }
    }
    return [...portalPrefix, ...domainCrumbs]
  }

  const frame = () => {
    const plugin = activePlugin()
    const snap = getActiveSnapshot()
    const { flower, axes } = snap
    const pag = flower.pagination
    const pages = Math.max(1, pag?.pages || 1)
    const page = Math.min(Math.max(pag?.page || state.page || 1, 1), pages)
    const canPage = pages > 1

    const dataCentre = flower.centre
    const dataRing = {}
    for (const d of COMPASS) {
      const c = flower.ring?.[d]
      if (c) {
        const targetScheme = parseUri(c.uri).scheme
        dataRing[d] = {
          ...c,
          portalScheme: c.portalScheme || (targetScheme && targetScheme !== plugin.scheme ? targetScheme : undefined),
        }
      }
    }

    let flowerCentre = dataCentre
    const flowerRing = {}

    if (state.mode === 'ACT') {
      const targets = resolveTargets(dataCentre, dataRing)
      const ctx = {
        ...computePluginContext(),
        selectedUris: targets.map((t) => t.uri),
      }
      const rawVerbs = typeof plugin.verbs === 'function' ? plugin.verbs(targets, state.uri, ctx) : DEFAULT_VERBS
      const countLabel = targets.length > 1 ? `${targets.length} selected` : (targets[0]?.label || dataCentre?.label || 'Target')
      flowerCentre = {
        ...dataCentre,
        label: countLabel,
        sub: 'ACT · pick verb',
        sub2: 'Esc → NORMAL',
      }
      for (const v of rawVerbs) {
        const disabled = !!v.disabled || (v.id === 'undo' && state.undoStack.length === 0)
        flowerRing[v.seat] = {
          id: v.id,
          uri: state.uri,
          label: v.label,
          sub: disabled ? 'n/a' : (v.sub || ''),
          verb: v.id,
          tone: v.tone || 'normal',
          dim: disabled,
          detail: v.detail || (disabled ? `${v.label} unavailable here` : `${v.label} → ${countLabel}`),
        }
      }
    } else {
      Object.assign(flowerRing, dataRing)
    }

    // 3D Cube anchor: if user focused a petal in 2D, preview its 3D axes if within same plugin
    let activeAxes = axes
    if (state.focusDir && state.mode !== 'ACT' && dataRing[state.focusDir]) {
      const focused = dataRing[state.focusDir]
      const fScheme = parseUri(focused.uri).scheme
      if (!focused.isLeaf && fScheme === plugin.scheme && focused.uri !== state.uri) {
        const focusedPlugin = pluginsByScheme.get(fScheme)
        if (focusedPlugin && typeof focusedPlugin.axes === 'function') {
          activeAxes = focusedPlugin.axes(focused.uri, { ...computePluginContext(), page: 1 })
        }
      }
    }

    const axisRoles = axisRolesFor(state.rotation)
    const axisSpecs = { x: activeAxes.x, y: activeAxes.y, z: activeAxes.z }
    const cubeNodes = []
    const cubeDirMap = {}

    for (const physAxis of AXIS_ORDER) {
      const semanticAxis = axisRoles[physAxis]
      const spec = axisSpecs[semanticAxis]
      const colorVar = AXIS_ENDS[semanticAxis].colorVar
      for (const sign of [-1, 1]) {
        const dir = axisSignToDir(physAxis, sign)
        const neighbor = sign > 0 ? (spec.plus || null) : (spec.minus || null)
        const vec = AXIS_ENDS[physAxis].vec.map((v) => v * sign)
        const entry = {
          dir,
          axis: physAxis,
          sign,
          roleAxis: semanticAxis,
          roleName: spec.name,
          roleShort: spec.short,
          roleVerb: sign > 0 ? spec.plusLabel : spec.minusLabel,
          colorVar,
          vec,
          cell: neighbor
            ? {
                ...neighbor,
                portalScheme: neighbor.portalScheme || (neighbor.uri && parseUri(neighbor.uri).scheme !== plugin.scheme ? parseUri(neighbor.uri).scheme : undefined),
              }
            : null,
        }
        cubeNodes.push(entry)
        cubeDirMap[dir] = entry
      }
    }

    const censusData = buildCensus()
    const crumbs = buildCrumbs(plugin, flower)
    const focusedCell = state.focusDir && flowerRing[state.focusDir] ? flowerRing[state.focusDir] : flowerCentre

    return {
      plugin: {
        id: plugin.id,
        title: plugin.title,
        scheme: plugin.scheme,
        badge: plugin.badge || plugin.scheme,
        freezeWhileFocused: !!plugin.seatPolicy?.freezeWhileFocused,
        canSimulateLive: typeof plugin.simulateLiveEvent === 'function',
      },
      plugins: pluginsList.map((p) => {
        const rep = censusData.reports.find((r) => r.pluginId === p.id)
        return {
          id: p.id,
          title: p.title,
          scheme: p.scheme,
          badge: p.badge || p.scheme,
          rootUri: p.rootUri,
          overCount: rep?.overCount || 0,
          active: p.scheme === plugin.scheme,
        }
      }),
      uri: state.uri,
      topology: state.topology,
      stepPolicy: state.stepPolicy,
      mode: state.mode,
      rotation: state.rotation,
      yaw: state.yaw,
      pitch: state.pitch,
      page,
      pages,
      canPage,
      focusDir: state.focusDir,
      selectedDirs: [...state.selectedDirs],
      crumbs,
      historyDepth: state.history.length,
      flowerCentre,
      flowerRing,
      dataCentre,
      dataRing,
      focusedCell,
      cubeAnchor: activeAxes.anchor || dataCentre,
      axisRoles,
      axisSpecs,
      cubeNodes,
      cubeDirMap,
      pendingUpdates: state.pendingUpdates,
      pendingSummary: state.pendingSummary,
      frozen: !!state.frozenSnapshot && state.pendingUpdates > 0,
      canUndo: state.undoStack.length > 0,
      status: state.status,
      census: censusData,
    }
  }

  const navigate = (nextUri, opts = {}) => {
    const { scheme: nextScheme } = parseUri(nextUri)
    const nextPlugin = pluginsByScheme.get(nextScheme)
    if (!nextPlugin) {
      state.status = `No plugin registered for scheme "${nextScheme}://"`
      notify()
      return
    }

    const curPlugin = activePlugin()
    const isPortal = curPlugin && curPlugin.scheme !== nextPlugin.scheme
    const pushHistory = opts.pushHistory !== false

    if (pushHistory && state.uri && (state.uri !== nextUri || (opts.page ?? 1) !== state.page)) {
      const curSnap = getActiveSnapshot()
      state.history.push({
        uri: state.uri,
        page: state.page,
        label: curSnap.flower.centre?.label || curPlugin.title,
        scheme: curPlugin.scheme,
      })
      if (state.history.length > 48) state.history.shift()
    }

    state.uri = nextUri
    state.page = opts.page ?? 1
    state.focusDir = null
    state.selectedDirs.clear()
    if (state.mode !== 'NORMAL') state.mode = 'NORMAL'
    clearFreeze()

    if (typeof nextPlugin.load === 'function') {
      Promise.resolve(nextPlugin.load(nextUri, state.page)).then(() => notify()).catch(() => {})
    }

    if (opts.message) {
      state.status = opts.message
    } else if (isPortal) {
      state.status = `Portal ↗ ${nextPlugin.title} (${nextUri}) · press o to return`
    } else {
      const snap = getActiveSnapshot()
      state.status = `Entered ${snap.flower.centre?.label || nextUri}`
    }

    emitEvent(isPortal ? 'portal' : 'navigate', nextUri)
    notify()
  }

  const switchPlugin = (schemeOrId) => {
    const target = pluginsList.find((p) => p.scheme === schemeOrId || p.id === schemeOrId)
    if (!target) return
    state.history = []
    state.uri = target.rootUri
    state.page = 1
    state.focusDir = null
    state.selectedDirs.clear()
    state.mode = 'NORMAL'
    state.rotation = 0
    clearFreeze()
    if (target.defaultTopology) {
      state.topology = target.defaultTopology
    }
    if (typeof target.load === 'function') {
      Promise.resolve(target.load(target.rootUri, 1)).then(() => notify()).catch(() => {})
    }
    state.status = `${target.title} (${target.scheme}://) · ${state.topology === 'cube' ? '3D Cube' : '2D Flower'}`
    emitEvent('plugin', target.id)
    notify()
  }

  const executeVerb = (verbId, curFrame) => {
    const plugin = activePlugin()
    const targets = resolveTargets(curFrame.dataCentre, curFrame.dataRing)

    if (verbId === 'undo') {
      const prev = state.undoStack.pop()
      if (!prev) {
        state.status = 'Nothing to undo'
      } else {
        if (typeof prev.undo === 'function') prev.undo()
        state.uri = prev.uri
        state.page = prev.page
        state.status = `Undid: ${prev.label}`
        clearFreeze()
        emitEvent('undo', prev.label)
      }
      state.mode = 'NORMAL'
      state.selectedDirs.clear()
      notify()
      return
    }

    if (verbId === 'copy') {
      const targetUri = targets[0]?.uri || state.uri
      state.status = `Copied URI: ${targetUri}`
      state.mode = 'NORMAL'
      emitEvent('copy', targetUri)
      notify()
      return
    }

    if (verbId === 'inspect') {
      const first = targets[0]
      state.status = first?.detail || `Inspecting ${first?.label || state.uri}`
      state.mode = 'NORMAL'
      notify()
      return
    }

    if (typeof plugin.execute === 'function') {
      const ctx = {
        ...computePluginContext(),
        selectedUris: targets.map((t) => t.uri),
      }
      const res = plugin.execute(verbId, targets, state.uri, ctx)
      if (res) {
        if (typeof res.undo === 'function') {
          state.undoStack.push({
            label: res.undoLabel || verbId,
            uri: state.uri,
            page: state.page,
            undo: res.undo,
          })
        }
        if (res.navigateTo) {
          state.uri = res.navigateTo
        }
        if (typeof res.page === 'number') {
          state.page = res.page
        }
        state.status = res.message || `Executed ${verbId}`
      } else {
        state.status = `Executed ${verbId}`
      }
      state.focusDir = null
      state.selectedDirs.clear()
      state.mode = 'NORMAL'
      clearFreeze()
      emitEvent('verb', `${plugin.scheme}:${verbId}`)
      notify()
      return
    }

    // Default fallback open verb
    const label = targets.map((t) => t.label).join(', ')
    state.status = `Opened ${label || state.uri}`
    state.mode = 'NORMAL'
    emitEvent('open', label || state.uri)
    notify()
  }

  const dir = (direction) => {
    const curFrame = frame()

    if (state.mode === 'ACT') {
      const cell = curFrame.flowerRing[direction]
      if (cell?.verb && !cell.dim) executeVerb(cell.verb, curFrame)
      else {
        state.status = cell?.detail || 'No verb on that seat'
        notify()
      }
      return
    }

    if (state.topology === 'cube') {
      const node = curFrame.cubeDirMap[direction]
      if (!node?.cell) {
        state.status = `Axis boundary (${node.roleName} ${node.roleVerb})`
        notify()
        return
      }
      if (node.cell.openAct) {
        state.mode = 'ACT'
        state.status = `ACT verb ring · ${curFrame.cubeAnchor.label}`
        notify()
        return
      }
      if (node.cell.uri) {
        navigate(node.cell.uri, {
          page: node.cell.page ?? 1,
          message: `3D ${node.roleShort} ${node.roleVerb} → ${node.cell.label}`,
        })
      }
      return
    }

    // 2D Hex Flower
    const cell = curFrame.flowerRing[direction]
    if (!cell || cell.dim) {
      state.status = cell ? `${cell.label} is empty` : `Empty seat (${DIR_KEY[direction].toUpperCase()})`
      notify()
      return
    }

    if (state.mode === 'SELECT') {
      if (state.selectedDirs.has(direction)) state.selectedDirs.delete(direction)
      else state.selectedDirs.add(direction)
      state.focusDir = direction
      state.status = `SELECT (${state.selectedDirs.size}) · Space for verbs, Esc to clear`
      notify()
      return
    }

    if (state.stepPolicy === 'instant' || state.focusDir === direction) {
      if (!cell.isLeaf && cell.uri && cell.uri !== state.uri) {
        navigate(cell.uri, {
          page: 1,
          message: cell.portalScheme
            ? `Portal ↗ ${cell.label} (${cell.uri}) · o to return`
            : `Entered ${cell.label}`,
        })
      } else {
        state.focusDir = direction
        state.mode = 'ACT'
        state.status = `ACT · ${cell.label}`
        notify()
      }
    } else {
      state.focusDir = direction
      const portalHint = cell.portalScheme ? ` [portal ↗ ${cell.portalScheme}://]` : ''
      state.status = `Focused ${cell.label}${portalHint} · tap ${DIR_KEY[direction]} again or i to enter, Space for verbs`
      notify()
    }
  }

  const inward = () => {
    const curFrame = frame()
    if (state.mode === 'ACT') {
      const openCell = Object.values(curFrame.flowerRing).find((c) => c.verb === 'open' && !c.dim)
        || Object.values(curFrame.flowerRing).find((c) => c.verb && !c.dim)
      if (openCell) executeVerb(openCell.verb, curFrame)
      return
    }
    if (state.topology === 'cube') {
      const depthNode = curFrame.cubeNodes.find((n) => n.roleAxis === 'z' && n.sign > 0)
      if (depthNode?.cell?.openAct) {
        state.mode = 'ACT'
        state.status = `ACT · ${curFrame.cubeAnchor.label}`
        notify()
      } else if (depthNode?.cell?.uri) {
        navigate(depthNode.cell.uri, { page: depthNode.cell.page ?? 1, message: `In → ${depthNode.cell.label}` })
      } else {
        state.status = 'Already at deepest level'
        notify()
      }
      return
    }
    const target = state.focusDir ? curFrame.flowerRing[state.focusDir] : curFrame.flowerCentre
    if (target && !target.isLeaf && target.uri && target.uri !== state.uri) {
      navigate(target.uri, {
        page: 1,
        message: target.portalScheme
          ? `Portal ↗ ${target.label} (${target.uri}) · o to return`
          : `In → ${target.label}`,
      })
    } else if (target) {
      // Check if centre itself has a first non-dim ring child when unfocused
      if (!state.focusDir) {
        const firstSeat = COMPASS.map((d) => curFrame.flowerRing[d]).find((c) => c && !c.dim && !c.isLeaf && c.uri !== state.uri)
        if (firstSeat) {
          navigate(firstSeat.uri, { page: 1, message: `In → ${firstSeat.label}` })
          return
        }
      }
      state.mode = 'ACT'
      state.status = `ACT · ${target.label}`
      notify()
    }
  }

  const outward = (fromEscape = false) => {
    if (state.mode === 'ACT' || state.mode === 'SELECT') {
      state.mode = 'NORMAL'
      state.selectedDirs.clear()
      state.status = 'Returned to NORMAL'
      notify()
      return
    }
    if (state.topology === 'hex' && state.focusDir) {
      state.focusDir = null
      state.status = 'Focus cleared to centre'
      notify()
      return
    }
    // Prefer unwinding history first (cleanly exits cross-domain portals and cyclic graphs like LSP!)
    if (state.history.length > 0 && !fromEscape) {
      const prev = state.history.pop()
      const prevPlugin = pluginsByScheme.get(prev.scheme)
      const crossed = prev.scheme !== activePlugin()?.scheme
      navigate(prev.uri, {
        page: prev.page,
        pushHistory: false,
        message: crossed ? `Returned from portal ← ${prev.label} (${prevPlugin?.title || prev.scheme})` : `Out → ${prev.label}`,
      })
      return
    }
    // Fallback to structural parent breadcrumb
    const curFrame = frame()
    if (curFrame.crumbs.length > 1) {
      const parent = curFrame.crumbs[curFrame.crumbs.length - 2]
      navigate(parent.uri, { page: parent.page ?? 1, pushHistory: false, message: `Out → ${parent.label}` })
      return
    }
    state.status = `At root (${curFrame.plugin.title})`
    notify()
  }

  const stack = (delta) => {
    const curFrame = frame()
    if (state.topology === 'cube') {
      const targetSign = delta > 0 ? -1 : 1
      const node = curFrame.cubeNodes.find((n) => n.roleAxis === 'y' && n.sign === targetSign)
      if (node?.cell?.uri) {
        navigate(node.cell.uri, { page: node.cell.page ?? 1, message: `${node.roleName} → ${node.cell.label}` })
      } else {
        state.status = `At ${node?.roleName || 'stack'} boundary`
        notify()
      }
      return
    }
    if (curFrame.canPage) {
      const nextPage = Math.min(Math.max(curFrame.page + delta, 1), curFrame.pages)
      if (nextPage !== curFrame.page) {
        state.page = nextPage
        state.focusDir = null
        state.selectedDirs.clear()
        clearFreeze()
        state.status = `Page ${nextPage} of ${curFrame.pages}`
        notify()
        return
      }
    }
    state.status = curFrame.canPage ? 'No more pages' : 'Single slice (within six)'
    notify()
  }

  const setTopology = (explicit) => {
    const next = explicit || (state.topology === 'hex' ? 'cube' : 'hex')
    if (next === state.topology) return
    // Smoothly commit focused same-plugin petal when switching 2D -> 3D
    if (next === 'cube' && state.focusDir && state.mode === 'NORMAL') {
      const curFrame = frame()
      const f = curFrame.dataRing[state.focusDir]
      if (f && !f.isLeaf && f.uri && f.uri !== state.uri) {
        state.history.push({
          uri: state.uri,
          page: state.page,
          label: curFrame.dataCentre.label,
          scheme: curFrame.plugin.scheme,
        })
        state.uri = f.uri
        state.page = 1
        clearFreeze()
      }
      state.focusDir = null
    }
    state.topology = next
    if (state.mode === 'SELECT' && next === 'cube') {
      state.mode = 'NORMAL'
      state.selectedDirs.clear()
    }
    const curFrame = frame()
    const xName = curFrame.axisSpecs[curFrame.axisRoles.x].name
    const yName = curFrame.axisSpecs[curFrame.axisRoles.y].name
    const zName = curFrame.axisSpecs[curFrame.axisRoles.z].name
    state.status = next === 'cube'
      ? `3D Cube · H/L ${xName}, Y/M ${yName}, U/N ${zName} · , / . rotates 120°`
      : '2D Hex Flower · h l y u n m pick seats, v multi-select, Space verbs'
    emitEvent('topology', next)
    notify()
  }

  const setStepPolicy = (policy) => {
    state.stepPolicy = policy
    state.status = policy === 'focus'
      ? '2D Policy: Focus-first (tap once to focus, tap again or i to enter)'
      : '2D Policy: Direct-enter (single key enters immediately)'
    notify()
  }

  const rotate = (delta) => {
    if (state.topology !== 'cube') state.topology = 'cube'
    state.rotation = (((state.rotation + delta) % 3) + 3) % 3
    const curFrame = frame()
    const xName = curFrame.axisSpecs[curFrame.axisRoles.x].name
    const yName = curFrame.axisSpecs[curFrame.axisRoles.y].name
    const zName = curFrame.axisSpecs[curFrame.axisRoles.z].name
    state.status = `Rotated ${state.rotation * 120}° · H/L=${xName}, Y/M=${yName}, U/N=${zName}`
    emitEvent('rotate', `${state.rotation * 120}deg`)
    notify()
  }

  const toggleSelect = () => {
    if (state.topology === 'cube') state.topology = 'hex'
    if (state.mode === 'SELECT') {
      state.mode = 'NORMAL'
      state.selectedDirs.clear()
      state.status = 'NORMAL mode'
    } else {
      state.mode = 'SELECT'
      if (state.focusDir) state.selectedDirs.add(state.focusDir)
      state.status = 'SELECT mode · press h l y u n m to toggle seats, Space for verbs'
    }
    notify()
  }

  const toggleAct = () => {
    state.mode = state.mode === 'ACT' ? 'NORMAL' : 'ACT'
    state.status = state.mode === 'ACT' ? 'ACT verb ring · pick a verb or Esc to cancel' : 'NORMAL mode'
    notify()
  }

  const jumpCrumb = (index) => {
    const curFrame = frame()
    const c = curFrame.crumbs[Number(index)]
    if (!c) return
    if (typeof c.historyIndex === 'number') {
      state.history = state.history.slice(0, c.historyIndex)
    } else if (c.scheme === curFrame.plugin.scheme) {
      // Trim same-scheme history back to this crumb
      while (state.history.length > 0 && state.history[state.history.length - 1].scheme === c.scheme) {
        const top = state.history.pop()
        if (top.uri === c.uri) break
      }
    }
    navigate(c.uri, { page: c.page ?? 1, pushHistory: false, message: `Jumped to ${c.label}` })
  }

  const flushPending = () => {
    const count = state.pendingUpdates
    clearFreeze()
    state.status = count > 0
      ? `Applied ${count} buffered live update${count === 1 ? '' : 's'} — seats refreshed`
      : 'Seats already up to date'
    emitEvent('flush', String(count))
    notify()
  }

  const simulateLiveEvent = () => {
    const plugin = activePlugin()
    if (typeof plugin?.simulateLiveEvent !== 'function') return
    // Snapshot BEFORE mutating plugin state if seat freeze applies
    if (isSeatFrozen(plugin) && !state.frozenSnapshot) {
      state.frozenSnapshot = buildSnapshot(plugin, state.uri, computePluginContext())
    }
    const msg = plugin.simulateLiveEvent()
    if (!isSeatFrozen(plugin) && msg) {
      state.status = msg
    }
    notify()
  }

  const setTilt = (yaw, pitch) => {
    state.yaw = Math.max(-22, Math.min(22, yaw))
    state.pitch = Math.max(-18, Math.min(18, pitch))
    notify()
  }

  const resetTilt = () => {
    state.yaw = 0
    state.pitch = 0
    state.status = 'Camera snapped to canonical (1, 1, 1) isometric diagonal'
    notify()
  }

  const reset = () => {
    for (const p of pluginsList) {
      if (typeof p.reset === 'function') p.reset()
    }
    const cur = activePlugin()
    state.uri = cur?.rootUri || pluginsList[0]?.rootUri || ''
    state.page = 1
    state.focusDir = null
    state.selectedDirs.clear()
    state.mode = 'NORMAL'
    state.rotation = 0
    state.yaw = 0
    state.pitch = 0
    state.history = []
    state.undoStack = []
    clearFreeze()
    state.status = `Reset ${cur?.title || 'Honeycomb'} workspace`
    emitEvent('reset', cur?.id || 'all')
    notify()
  }

  const destroy = () => {
    for (const unsub of pluginUnsubs.values()) {
      if (typeof unsub === 'function') unsub()
    }
    pluginUnsubs.clear()
    listeners.clear()
  }

  return {
    register,
    getPlugin: (key) => pluginsByScheme.get(key) || pluginsList.find((p) => p.id === key),
    listPlugins: () => [...pluginsList],
    frame,
    subscribe: (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    navigate,
    switchPlugin,
    dir,
    inward,
    outward,
    stack,
    setTopology,
    setStepPolicy,
    rotate,
    toggleSelect,
    toggleAct,
    jumpCrumb,
    flushPending,
    simulateLiveEvent,
    setTilt,
    resetTilt,
    reset,
    census: buildCensus,
    destroy,
  }
}

/**
 * Remote adapter for http-nu backed plugins.
 * Speaks GET /api/plugin/flower?uri=...&page=..., GET /api/plugin/axes?uri=...,
 * POST /api/plugin/execute, and optional SSE invalidation events.
 * Falls back cleanly to a local/cached FlowerView when offline or loading.
 */
export function createHttpNuPlugin(options) {
  const baseUrl = (options.baseUrl || '/api/plugin').replace(/\/$/, '')
  const flowerCache = new Map()
  const axesCache = new Map()
  const subscribers = new Set()

  const emitChange = (summary) => {
    for (const fn of subscribers) fn(summary)
  }

  const fetchJson = async (url, init) => {
    const res = await fetch(url, init)
    if (!res.ok) throw new Error(`http-nu plugin error: ${res.status}`)
    return res.json()
  }

  return {
    id: options.id,
    title: options.title,
    scheme: options.scheme,
    badge: options.badge || options.scheme,
    rootUri: options.rootUri,
    seatPolicy: options.seatPolicy || { strategy: 'ranked' },

    async load(uri, page = 1) {
      const q = `uri=${encodeURIComponent(uri)}&page=${encodeURIComponent(String(page))}`
      const [flower, axes] = await Promise.all([
        fetchJson(`${baseUrl}/flower?${q}`),
        fetchJson(`${baseUrl}/axes?${q}`).catch(() => null),
      ])
      flowerCache.set(`${uri}#${page}`, flower)
      if (axes) axesCache.set(uri, axes)
      emitChange(`Loaded ${uri}`)
    },

    flower(uri, ctx) {
      const cached = flowerCache.get(`${uri}#${ctx.page}`)
      if (cached) return cached
      if (options.fallback) return options.fallback.flower(uri, ctx)
      return {
        centre: { id: uri, uri, label: options.title, sub: 'loading…', detail: `Fetching ${uri} from ${baseUrl}` },
        ring: {},
      }
    },

    axes(uri, ctx) {
      const cached = axesCache.get(uri)
      if (cached) return cached
      if (options.fallback && typeof options.fallback.axes === 'function') {
        return options.fallback.axes(uri, ctx)
      }
      return synthesizeAxes(this.flower(uri, ctx), uri, null)
    },

    execute(verbId, targets, uri) {
      fetchJson(`${baseUrl}/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verbId, targets: targets.map((t) => t.uri), uri }),
      })
        .then(() => this.load(uri, 1))
        .catch(() => {})
      return { message: `Sent ${verbId} → ${baseUrl}/execute` }
    },

    subscribe(onChange) {
      subscribers.add(onChange)
      let es = null
      if (options.eventsUrl && typeof EventSource !== 'undefined') {
        es = new EventSource(options.eventsUrl)
        es.onmessage = () => emitChange('Remote http-nu update')
      }
      return () => {
        subscribers.delete(onChange)
        if (es) es.close()
      }
    },
  }
}
