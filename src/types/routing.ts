export type AlgoId = 'bruteforce' | 'heldkarp' | 'nearest' | 'twoopt' | 'dijkstra';

export type TspAlgoId = 'bruteforce' | 'heldkarp' | 'nearest' | 'twoopt';

export type ScenarioId = 'urbano' | 'rural';

export type TabId = 'mapa' | 'calcular' | 'comparar' | 'educativo' | 'informe';

export type MapEditMode = 'move' | 'add' | 'road' | 'view';

export interface Stop {
  id: string;
  name: string;
  x: number;
  y: number;
}

export interface RoadEdge {
  a: string;
  b: string;
  distance: number;
  manual: boolean;
}

export interface Scenario {
  id: ScenarioId;
  nombre: string;
  descripcion: string;
  stops: Stop[];
  edges: RoadEdge[];
}

export interface AlgoMetadata {
  id: AlgoId;
  nombre: string;
  resumen: string;
  complejidadTiempo: string;
  complejidadEspacio: string;
  maxParadas: number;
  pseudocodigo: string[];
}

export interface AdjacencyEdge {
  to: number;
  weight: number;
}

export interface MetricClosure {
  n: number;
  adj: AdjacencyEdge[][];
  idToIndex: Map<string, number>;
  directEdgeMap: Map<string, number>;
  distMatrix: number[][];
  pathMatrix: (number[] | null)[][];
  totalDijkstraOps: number;
  connected: boolean;
  disconnectedIndices: number[];
  isComplete: boolean;
}

export interface RouteSegment {
  fromIdx: number;
  toIdx: number;
  km: number;
  isTransit: boolean;
  isReturn: boolean;
  pickupOrder: number | null;
}

export interface RouteStep {
  stepIndex: number;
  title: string;
  description: string;
  pseudoLine: number;
  variables: string;
  segmentsCompleted: number;
  activeStopIdx: number;
  accumulatedKm: number;
}

export interface TspSolveResult {
  tour: number[];
  totalDistance: number;
  operations: number;
  opsLabel: string;
  passes?: number;
  swaps?: number;
}

export interface RouteCalculationSuccess {
  ok: true;
  mode: 'tsp' | 'dijkstra';
  algoId: AlgoId;
  algoName: string;
  tour: number[];
  segments: RouteSegment[];
  steps: RouteStep[];
  totalDistance: number;
  timeMs: number;
  operations: number;
  opsLabel: string;
}

export interface RouteCalculationError {
  ok: false;
  error: string;
  limitExceeded?: boolean;
}

export type RouteResult = RouteCalculationSuccess | RouteCalculationError;

export interface ComparisonRow {
  id: TspAlgoId;
  nombre: string;
  skipped: boolean;
  reason?: string;
  distance?: number;
  timeMs?: number;
  operations?: number;
  opsLabel?: string;
  gapPct?: number;
}

export interface ScalabilityPoint {
  n: number;
  bruteforce: number | null;
  heldkarp: number;
  nearest: number;
  twoopt: number;
}
