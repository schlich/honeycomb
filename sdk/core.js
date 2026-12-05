// Honeycomb Canonical Geometry & Navigation Primitives
// Direct JS parity with nix/default.nix — zero external dependencies.

export const LIMIT = 6

/** Pointy-top compass directions clockwise from East. */
export const COMPASS = ['e', 'se', 'sw', 'w', 'nw', 'ne']

/** Axial coordinates (q grows east, r grows south-east). */
export const AXIAL = {
  e:  [1, 0],
  se: [0, 1],
  sw: [-1, 1],
  w:  [-1, 0],
  nw: [0, -1],
  ne: [1, -1],
}

/** Canonical right-hand hexagonal key ring around J/K. */
export const DIR_KEY = { e: 'l', se: 'm', sw: 'n', w: 'h', nw: 'y', ne: 'u' }
export const KEY_DIR = { l: 'e', m: 'se', n: 'sw', h: 'w', y: 'nw', u: 'ne' }
export const DIR_ARROW = { e: '→', se: '↘', sw: '↙', w: '←', nw: '↖', ne: '↗' }

/** Three orthogonal axes crossing a cell (matches nix/default.nix `axes`). */
export const AXIS_ENDS = {
  x: { plus: 'e',  minus: 'w',  vec: [1, 0, 0], colorVar: '--_axis-x' },
  y: { plus: 'nw', minus: 'se', vec: [0, 1, 0], colorVar: '--_axis-y' },
  z: { plus: 'sw', minus: 'ne', vec: [0, 0, 1], colorVar: '--_axis-z' },
}
export const AXIS_ORDER = ['x', 'y', 'z']

const SQRT3 = Math.sqrt(3)
const ISO_Y = SQRT3 / 2

export function mod(n, m) {
  return ((n % m) + m) % m
}

export function indexOfDir(dir) {
  return COMPASS.indexOf(dir)
}

/** Turn a compass direction clockwise by sixths of a circle. */
export function turn(sixths, dir) {
  const idx = indexOfDir(dir)
  if (idx < 0) throw new Error(`honeycomb: unknown direction "${dir}"`)
  return COMPASS[mod(idx + sixths, LIMIT)]
}

export function opposite(dir) {
  return turn(3, dir)
}

/** Signed step along an axis ('x' | 'y' | 'z'). */
export function step(axis, sign) {
  const ends = AXIS_ENDS[axis]
  if (!ends) throw new Error(`honeycomb: unknown axis "${axis}"`)
  return sign >= 0 ? ends.plus : ends.minus
}

export const axisSignToDir = step

/** Axis and sign for a compass direction (e.g. 'ne' -> { axis: 'z', sign: -1 }). */
export function axisOf(dir) {
  for (const axis of AXIS_ORDER) {
    if (AXIS_ENDS[axis].plus === dir) return { axis, sign: 1 }
    if (AXIS_ENDS[axis].minus === dir) return { axis, sign: -1 }
  }
  return null
}

export const dirToAxisSign = axisOf

/** Project a 3D lattice point (x, y, z) along the (1, 1, 1) diagonal onto axial hex (q, r). */
export function project({ x = 0, y = 0, z = 0 }) {
  return {
    q: x - z,
    r: z - y,
  }
}

/** Minimal-step 3D lift of an axial cell (q, r) — matches nix/default.nix `lift`. */
export function lift({ q = 0, r = 0 }) {
  const sorted = [-q, r, 0].sort((a, b) => a - b)
  const along = sorted[1]
  return {
    x: q + along,
    y: along - r,
    z: along,
  }
}

/** Rotate an axis assignment clockwise by thirds of a circle (120 deg per step). */
export function rotate(thirds, assignment) {
  const out = {}
  for (const axis of AXIS_ORDER) {
    const dest = axisOf(turn(2 * thirds, AXIS_ENDS[axis].plus)).axis
    out[dest] = assignment[axis]
  }
  return out
}

/**
 * Given a 120-degree rotation count (0, 1, 2), returns which semantic axis
 * ('x' | 'y' | 'z') is currently mapped onto each physical cube axis (x, y, z).
 */
export function axisRolesFor(rotation) {
  const r = mod(rotation || 0, 3)
  return {
    x: AXIS_ORDER[mod(0 - r, 3)],
    y: AXIS_ORDER[mod(1 - r, 3)],
    z: AXIS_ORDER[mod(2 - r, 3)],
  }
}

/** Seat up to 6 members around a centre in compass order (throws if > limit). */
export function seatMembers(members, limit = LIMIT) {
  if (members.length > limit) {
    throw new Error(`honeycomb: ${members.length} members do not fit around one cell (limit ${limit})`)
  }
  const ring = {}
  members.forEach((m, i) => {
    ring[COMPASS[i]] = m
  })
  return ring
}

/** Parse a Honeycomb NodeUri ("scheme://path/segments"). */
export function parseUri(uri) {
  const raw = String(uri || '')
  const sep = raw.indexOf('://')
  if (sep < 1) {
    return { scheme: '', path: raw, segments: raw ? raw.split('/').filter(Boolean) : [] }
  }
  const scheme = raw.slice(0, sep)
  const path = raw.slice(sep + 3)
  const segments = path.split('/').filter(Boolean)
  return { scheme, path, segments }
}

/** Hex pixel/SVG centre in unit lattice coordinates. */
export function hexCenter(dir) {
  if (!dir) return [0, 0]
  const [q, r] = AXIAL[dir]
  return [SQRT3 * (q + r / 2), 1.5 * r]
}

/** Pointy-top SVG polygon points string for a hexagon. */
export function hexPoints(cx, cy, size = 0.92) {
  const pts = []
  for (let i = 0; i < 6; i++) {
    const rad = ((60 * i - 90) * Math.PI) / 180
    pts.push(`${(cx + size * Math.cos(rad)).toFixed(3)},${(cy + size * Math.sin(rad)).toFixed(3)}`)
  }
  return pts.join(' ')
}

/** Ring-2 ghost hex centres for subtle spatial context in 2D. */
function computeRing2() {
  const out = []
  let q = 2
  let r = 0
  const steps = ['sw', 'w', 'nw', 'ne', 'e', 'se']
  for (let side = 0; side < 6; side++) {
    const [dq, dr] = AXIAL[steps[side]]
    for (let k = 0; k < 2; k++) {
      out.push([SQRT3 * (q + r / 2), 1.5 * r])
      q += dq
      r += dr
    }
  }
  return out
}
export const RING2 = computeRing2()

/** Isometric 3D projection along (1, 1, 1) with optional pointer orbit tilt. */
export function project3D(x, y, z, yawDeg = 0, pitchDeg = 0) {
  let u = x - 0.5 * y - 0.5 * z
  let v = -ISO_Y * y + ISO_Y * z
  let d = (x + y + z) * 0.57735

  if (yawDeg !== 0 || pitchDeg !== 0) {
    const yr = (yawDeg * Math.PI) / 180
    const pr = (pitchDeg * Math.PI) / 180
    const cy = Math.cos(yr)
    const sy = Math.sin(yr)
    const u1 = u * cy + d * sy
    const d1 = -u * sy + d * cy
    const cp = Math.cos(pr)
    const sp = Math.sin(pr)
    const v2 = v * cp - d1 * sp
    const d2 = v * sp + d1 * cp
    u = u1
    v = v2
    d = d2
  }
  return { x: u, y: v, depth: d }
}

/** Compute cube face polygons, front/back edges, and all 6 face centres for the 3D overlay. */
export function cubeFaces(cx, cy, cz, half, yaw = 0, pitch = 0) {
  const p = (dx, dy, dz) => project3D(cx + dx * half, cy + dy * half, cz + dz * half, yaw, pitch)
  const poly = (pts) => pts.map((pt) => `${pt.x.toFixed(3)},${pt.y.toFixed(3)}`).join(' ')
  const center = project3D(cx, cy, cz, yaw, pitch)
  const frontCorner = p(1, 1, 1)
  const backCorner = p(-1, -1, -1)
  const v = {
    ppm: p(1, 1, -1),
    pmm: p(1, -1, -1),
    pmp: p(1, -1, 1),
    mmp: p(-1, -1, 1),
    mpp: p(-1, 1, 1),
    mpm: p(-1, 1, -1),
  }
  return {
    center,
    frontCorner,
    backCorner,
    faceY: poly([frontCorner, v.ppm, v.mpm, v.mpp]),
    faceX: poly([frontCorner, v.pmp, v.pmm, v.ppm]),
    faceZ: poly([frontCorner, v.mpp, v.mmp, v.pmp]),
    outline: poly([v.ppm, v.pmm, v.pmp, v.mmp, v.mpp, v.mpm]),
    frontEdges: [
      [frontCorner, v.ppm],
      [frontCorner, v.pmp],
      [frontCorner, v.mpp],
    ],
    backEdges: [
      [backCorner, v.pmm],
      [backCorner, v.mpm],
      [backCorner, v.mmp],
    ],
    faceCenters: {
      '+x': p(1, 0, 0),
      '-x': p(-1, 0, 0),
      '+y': p(0, 1, 0),
      '-y': p(0, -1, 0),
      '+z': p(0, 0, 1),
      '-z': p(0, 0, -1),
    },
  }
}

/** Compact word-wrapper for SVG hex labels. */
export function wrapText(text, maxChars = 12, maxLines = 2) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return ['']
  const lines = ['']
  for (const w of words) {
    const cur = lines[lines.length - 1]
    if (!cur) lines[lines.length - 1] = w
    else if ((cur + ' ' + w).length <= maxChars) lines[lines.length - 1] = cur + ' ' + w
    else lines.push(w)
  }
  const kept = lines.slice(0, maxLines).map((l) => (l.length > maxChars + 2 ? l.slice(0, maxChars) + '…' : l))
  if (lines.length > maxLines) kept[maxLines - 1] = kept[maxLines - 1].replace(/…?$/, '…')
  return kept
}

export function cloneJson(value) {
  return JSON.parse(JSON.stringify(value))
}
