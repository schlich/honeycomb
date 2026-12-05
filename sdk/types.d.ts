// Honeycomb Dual-Topology Plugin SDK — TypeScript Definitions
// Zero-dependency contract shared across 2D Hex Flower and 3D Axial Cube views.

export type Compass = 'e' | 'se' | 'sw' | 'w' | 'nw' | 'ne';
export type Axis = 'x' | 'y' | 'z';
export type AxisSign = 1 | -1;
export type Topology = 'hex' | 'cube';
export type Mode = 'NORMAL' | 'SELECT' | 'ACT';
export type StepPolicy = 'focus' | 'instant';
export type NodeUri = `${string}://${string}`;
export type CellStatus = 'active' | 'idle' | 'waiting' | 'error' | 'stale' | 'ready' | 'open' | 'review';
export type SeatStrategy = 'pinned' | 'ranked' | 'paged';

export interface AxialCoord {
  q: number;
  r: number;
}

export interface Cell {
  id: string;
  uri: NodeUri;
  label: string;
  sub?: string;
  sub2?: string;
  detail?: string;
  /** True when the collection violates Honeycomb's Rule of 6 or needs attention. */
  over?: boolean;
  /** Visual dim for empty/unavailable seats. */
  dim?: boolean;
  /** Peripheral halo status indicator (especially for live agents/traces). */
  status?: CellStatus;
  /** Optional portal badge when entering this seat crosses into another plugin's URI scheme. */
  portalScheme?: string;
  /** Set true on leaf items whose default Enter opens the ACT verb ring instead of descending. */
  isLeaf?: boolean;
  /** Arbitrary plugin-specific metadata preserved across verb execution. */
  meta?: Record<string, unknown>;
}

export interface FlowerView {
  centre: Cell;
  /** Up to 6 seated neighbours keyed by compass direction. */
  ring: Partial<Record<Compass, Cell>>;
  /** Optional pagination metadata when a collection exceeds 6. */
  pagination?: {
    page: number;
    pages: number;
    total: number;
  };
  /** Optional plugin-provided breadcrumb trail within its own domain. */
  crumbs?: Array<{ label: string; uri: NodeUri; page?: number }>;
}

export interface AxisNeighbor {
  label: string;
  sub?: string;
  uri?: NodeUri;
  page?: number;
  over?: boolean;
  status?: CellStatus;
  portalScheme?: string;
  /** If true, stepping along this face opens the ACT verb ring. */
  openAct?: boolean;
}

export interface AxisSpec {
  /** Human-readable name (e.g. "Commit Stack", "Time", "Callers/Callees"). */
  name: string;
  /** 3-letter uppercase badge for cube face labels (e.g. "STK", "TIM", "CAL"). */
  short: string;
  /** Label for the +face direction (e.g. "Next", "Child", "Later", "In"). */
  plusLabel: string;
  /** Label for the -face direction (e.g. "Prev", "Parent", "Earlier", "Out"). */
  minusLabel: string;
  plus?: AxisNeighbor | null;
  minus?: AxisNeighbor | null;
}

export interface AxisFrame {
  anchor: Cell;
  x: AxisSpec;
  y: AxisSpec;
  z: AxisSpec;
}

export interface VerbDef {
  seat: Compass;
  id: string;
  label: string;
  sub?: string;
  tone?: 'primary' | 'normal' | 'danger';
  disabled?: boolean;
  detail?: string;
}

export interface ActionResult {
  message: string;
  /** Optional navigation destination after executing the verb. */
  navigateTo?: NodeUri;
  page?: number;
  /** Optional undo callback registered onto the engine's undo stack. */
  undo?: () => void;
  undoLabel?: string;
}

export interface CensusEntry {
  collection: string;
  count: number;
  limit: number;
  over: boolean;
}

export interface CensusReport {
  pluginId: string;
  scheme: string;
  title: string;
  entries: CensusEntry[];
  overCount: number;
}

export interface SeatPolicy {
  strategy: SeatStrategy;
  /** Keep seat assignments frozen while focused/selecting/acting; buffer live updates instead. */
  freezeWhileFocused?: boolean;
}

export interface PluginContext {
  page: number;
  limit: number;
  focusedDir: Compass | null;
  selectedUris: NodeUri[];
  canUndo: boolean;
}

export interface HoneycombPlugin {
  id: string;
  title: string;
  /** URI scheme handled by this plugin without '://' (e.g. 'area', 'jj', 'lsp', 'trace', 'agent'). */
  scheme: string;
  /** Short badge/tag shown in plugin switcher and cross-domain breadcrumbs. */
  badge?: string;
  rootUri: NodeUri;
  /** Optional default topology preference when switching into this plugin. */
  defaultTopology?: Topology;
  seatPolicy?: SeatPolicy;

  /** Core 2D Hex Flower projection for a URI. */
  flower(uri: NodeUri, ctx: PluginContext): FlowerView;

  /** Optional 3D Axial Cube projection; engine synthesizes a sensible fallback if omitted. */
  axes?(uri: NodeUri, ctx: PluginContext): AxisFrame;

  /** Optional 6-seat ACT verb ring for the current selection. */
  verbs?(targets: Cell[], uri: NodeUri, ctx: PluginContext): VerbDef[];

  /** Execute a verb from the ACT ring against the targeted cells. */
  execute?(verbId: string, targets: Cell[], uri: NodeUri, ctx: PluginContext): ActionResult | void;

  /** Report rule-of-6 census counts for this plugin's collections. */
  census?(): CensusEntry[];

  /** Subscribe to live updates (SSE, agent events, trace bursts). Returns unsubscribe fn. */
  subscribe?(onChange: (summary?: string) => void): () => void;

  /** Reset demo/local state back to initial seed (optional). */
  reset?(): void;

  /** Optional live-event simulator hook for interactive demos (e.g. Traces). */
  simulateLiveEvent?(): string | void;

  /** Optional async data loader for remote plugins (e.g. http-nu). */
  load?(uri: NodeUri, page?: number): Promise<void>;
}

export interface CubeNode {
  dir: Compass;
  axis: Axis;
  sign: AxisSign;
  roleAxis: Axis;
  roleName: string;
  roleShort: string;
  roleVerb: string;
  colorVar: string;
  vec: [number, number, number];
  cell: AxisNeighbor | null;
}

export interface CrumbItem {
  label: string;
  uri: NodeUri;
  page?: number;
  scheme: string;
  isPortal?: boolean;
  historyIndex?: number;
}

export interface RenderFrame {
  plugin: {
    id: string;
    title: string;
    scheme: string;
    badge: string;
    freezeWhileFocused: boolean;
    canSimulateLive: boolean;
  };
  plugins: Array<{
    id: string;
    title: string;
    scheme: string;
    badge: string;
    rootUri: NodeUri;
    overCount: number;
    active: boolean;
  }>;
  uri: NodeUri;
  topology: Topology;
  stepPolicy: StepPolicy;
  mode: Mode;
  rotation: 0 | 1 | 2;
  yaw: number;
  pitch: number;
  page: number;
  pages: number;
  canPage: boolean;
  focusDir: Compass | null;
  selectedDirs: Compass[];
  crumbs: CrumbItem[];
  historyDepth: number;
  flowerCentre: Cell;
  flowerRing: Partial<Record<Compass, Cell & { verb?: string; tone?: string }>>;
  dataCentre: Cell;
  dataRing: Partial<Record<Compass, Cell>>;
  focusedCell: Cell;
  cubeAnchor: Cell;
  axisRoles: Record<Axis, Axis>;
  axisSpecs: Record<Axis, AxisSpec>;
  cubeNodes: CubeNode[];
  cubeDirMap: Record<Compass, CubeNode>;
  pendingUpdates: number;
  pendingSummary: string;
  frozen: boolean;
  canUndo: boolean;
  status: string;
  census: {
    reports: CensusReport[];
    totalOver: number;
  };
}

export interface EngineOptions {
  plugins: HoneycombPlugin[];
  initialUri?: NodeUri;
  topology?: Topology;
  stepPolicy?: StepPolicy;
  limit?: number;
  onEvent?: (event: { kind: string; detail: string; uri: NodeUri; topology: Topology; mode: Mode }) => void;
}

export interface HoneycombEngine {
  register(plugin: HoneycombPlugin): void;
  getPlugin(schemeOrId: string): HoneycombPlugin | undefined;
  listPlugins(): HoneycombPlugin[];
  frame(): RenderFrame;
  subscribe(listener: (frame: RenderFrame) => void): () => void;
  navigate(uri: NodeUri, opts?: { page?: number; pushHistory?: boolean; message?: string }): void;
  switchPlugin(schemeOrId: string): void;
  dir(direction: Compass): void;
  inward(): void;
  outward(fromEscape?: boolean): void;
  stack(delta: number): void;
  setTopology(next?: Topology): void;
  setStepPolicy(policy: StepPolicy): void;
  rotate(delta: number): void;
  toggleSelect(): void;
  toggleAct(): void;
  jumpCrumb(index: number): void;
  flushPending(): void;
  simulateLiveEvent(): void;
  setTilt(yaw: number, pitch: number): void;
  resetTilt(): void;
  reset(): void;
  census(): { reports: CensusReport[]; totalOver: number };
  destroy(): void;
}

export interface HttpNuPluginOptions {
  id: string;
  title: string;
  scheme: string;
  badge?: string;
  rootUri: NodeUri;
  baseUrl?: string;
  eventsUrl?: string;
  seatPolicy?: SeatPolicy;
  fallback?: HoneycombPlugin;
}

export declare function createHoneycombEngine(options: EngineOptions): HoneycombEngine;
export declare function createHttpNuPlugin(options: HttpNuPluginOptions): HoneycombPlugin;
