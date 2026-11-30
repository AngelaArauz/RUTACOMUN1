import { edgeKey } from '../data/penonomeScenarios';
import type {
  AdjacencyEdge,
  AlgoId,
  MetricClosure,
  RoadEdge,
  RouteSegment,
  RouteStep,
  Stop,
  TspSolveResult,
} from '../types/routing';

interface HeapNode {
  node: number;
  dist: number;
}

// Montículo binario mínimo para Dijkstra O((V+E) log V)
export class MinHeap {
  private items: HeapNode[] = [];

  push(node: number, dist: number): void {
    this.items.push({ node, dist });
    let idx = this.items.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.items[parent].dist <= this.items[idx].dist) break;
      [this.items[parent], this.items[idx]] = [this.items[idx], this.items[parent]];
      idx = parent;
    }
  }

  pop(): HeapNode | null {
    if (this.items.length === 0) return null;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      let idx = 0;
      const len = this.items.length;
      while (true) {
        const left = (idx << 1) + 1;
        const right = left + 1;
        let smallest = idx;
        if (left < len && this.items[left].dist < this.items[smallest].dist) smallest = left;
        if (right < len && this.items[right].dist < this.items[smallest].dist) smallest = right;
        if (smallest === idx) break;
        [this.items[idx], this.items[smallest]] = [this.items[smallest], this.items[idx]];
        idx = smallest;
      }
    }
    return top;
  }

  get size(): number {
    return this.items.length;
  }
}

export function buildAdjacency(stops: Stop[], edges: RoadEdge[]) {
  const idToIndex = new Map<string, number>();
  stops.forEach((s, idx) => idToIndex.set(s.id, idx));
  const adj: AdjacencyEdge[][] = Array.from({ length: stops.length }, () => []);
  const directEdgeMap = new Map<string, number>();

  for (const e of edges) {
    const u = idToIndex.get(e.a);
    const v = idToIndex.get(e.b);
    if (u === undefined || v === undefined || u === v) continue;
    adj[u].push({ to: v, weight: e.distance });
    adj[v].push({ to: u, weight: e.distance });
    directEdgeMap.set(edgeKey(u, v), e.distance);
  }

  return { adj, directEdgeMap, idToIndex };
}

export function runDijkstraFrom(sourceIdx: number, n: number, adj: AdjacencyEdge[][]) {
  const dist = new Array<number>(n).fill(Infinity);
  const prev = new Array<number>(n).fill(-1);
  const visited = new Array<boolean>(n).fill(false);
  let operations = 0;
  const heap = new MinHeap();

  dist[sourceIdx] = 0;
  heap.push(sourceIdx, 0);

  while (heap.size > 0) {
    const current = heap.pop();
    if (!current) break;
    const u = current.node;
    if (visited[u]) continue;
    visited[u] = true;
    operations++;

    for (const edge of adj[u]) {
      operations++;
      const cand = dist[u] + edge.weight;
      if (cand < dist[edge.to]) {
        dist[edge.to] = cand;
        prev[edge.to] = u;
        heap.push(edge.to, cand);
      }
    }
  }

  return { dist, prev, operations };
}

export function reconstructDijkstraPath(u: number, v: number, prev: number[]): number[] {
  if (u === v) return [u];
  const path: number[] = [];
  let curr = v;
  while (curr !== -1) {
    path.push(curr);
    if (curr === u) break;
    curr = prev[curr];
  }
  if (path[path.length - 1] !== u) return [];
  return path.reverse();
}

// Cerradura métrica: ejecuta Dijkstra entre todos los pares para grafos no completos
export function buildMetricClosure(stops: Stop[], edges: RoadEdge[]): MetricClosure {
  const n = stops.length;
  const { adj, directEdgeMap, idToIndex } = buildAdjacency(stops, edges);
  const distMatrix = Array.from({ length: n }, () => new Array<number>(n).fill(Infinity));
  const pathMatrix: (number[] | null)[][] = Array.from({ length: n }, () =>
    new Array<number[] | null>(n).fill(null)
  );
  let totalDijkstraOps = 0;

  for (let u = 0; u < n; u++) {
    const { dist, prev, operations } = runDijkstraFrom(u, n, adj);
    totalDijkstraOps += operations;
    for (let v = 0; v < n; v++) {
      distMatrix[u][v] = dist[v];
      if (dist[v] < Infinity) {
        pathMatrix[u][v] = reconstructDijkstraPath(u, v, prev);
      }
    }
  }

  const disconnectedIndices: number[] = [];
  for (let i = 0; i < n; i++) {
    if (distMatrix[0][i] === Infinity) {
      disconnectedIndices.push(i);
    }
  }

  const isComplete = directEdgeMap.size === (n * (n - 1)) / 2;

  return {
    n,
    adj,
    idToIndex,
    directEdgeMap,
    distMatrix,
    pathMatrix,
    totalDijkstraOps,
    connected: disconnectedIndices.length === 0,
    disconnectedIndices,
    isComplete,
  };
}

// A) Fuerza Bruta simétrica: evalúa (n-1)!/2 permutaciones únicas fijando origen
export function solveBruteForce(distMatrix: number[][], startIdx: number): TspSolveResult {
  const n = distMatrix.length;
  const others: number[] = [];
  for (let i = 0; i < n; i++) {
    if (i !== startIdx) others.push(i);
  }

  let bestCost = Infinity;
  let bestOrder: number[] = [];
  let operations = 0;
  const m = others.length;

  function permute(depth: number, partialCost: number) {
    if (depth === m) {
      if (m >= 2 && others[0] > others[m - 1]) return;
      const total = partialCost + distMatrix[others[m - 1]][startIdx];
      operations++;
      if (total < bestCost) {
        bestCost = total;
        bestOrder = [startIdx, ...others, startIdx];
      }
      return;
    }

    for (let i = depth; i < m; i++) {
      const tmp = others[depth];
      others[depth] = others[i];
      others[i] = tmp;

      const prevNode = depth === 0 ? startIdx : others[depth - 1];
      const nextCost = partialCost + distMatrix[prevNode][others[depth]];
      permute(depth + 1, nextCost);

      others[i] = others[depth];
      others[depth] = tmp;
    }
  }

  permute(0, 0);

  return {
    tour: bestOrder,
    totalDistance: bestCost,
    operations,
    opsLabel: 'rutas únicas',
  };
}

// B) Held-Karp (Programación Dinámica con máscaras de bits)
export function solveHeldKarp(distMatrix: number[][], startIdx: number): TspSolveResult {
  const n = distMatrix.length;
  const idxMap = [startIdx];
  for (let i = 0; i < n; i++) {
    if (i !== startIdx) idxMap.push(i);
  }

  const size = 1 << n;
  const dp = new Float64Array(size * n);
  dp.fill(Infinity);
  const parent = new Int16Array(size * n);
  parent.fill(-1);

  let operations = 0;
  dp[1 * n + 0] = 0;

  for (let mask = 1; mask < size; mask++) {
    if ((mask & 1) === 0) continue;
    const baseOffset = mask * n;

    for (let u = 0; u < n; u++) {
      if ((mask & (1 << u)) === 0) continue;
      const currentDist = dp[baseOffset + u];
      if (currentDist === Infinity) continue;

      const realU = idxMap[u];
      for (let v = 1; v < n; v++) {
        if ((mask & (1 << v)) !== 0) continue;
        const nextMask = mask | (1 << v);
        const nextOffset = nextMask * n + v;
        const cand = currentDist + distMatrix[realU][idxMap[v]];
        operations++;
        if (cand < dp[nextOffset]) {
          dp[nextOffset] = cand;
          parent[nextOffset] = u;
        }
      }
    }
  }

  const fullMask = size - 1;
  let bestCost = Infinity;
  let lastNode = -1;
  for (let u = 1; u < n; u++) {
    operations++;
    const cand = dp[fullMask * n + u] + distMatrix[idxMap[u]][idxMap[0]];
    if (cand < bestCost) {
      bestCost = cand;
      lastNode = u;
    }
  }

  const revOrder = [0];
  let curr = lastNode;
  let mask = fullMask;
  while (curr !== -1 && curr !== 0) {
    revOrder.push(curr);
    const prev = parent[mask * n + curr];
    mask = mask ^ (1 << curr);
    curr = prev;
  }
  revOrder.push(0);
  const localTour = revOrder.reverse();
  const tour = localTour.map((localIdx) => idxMap[localIdx]);

  return {
    tour,
    totalDistance: bestCost,
    operations,
    opsLabel: 'transiciones DP',
  };
}

// C) Vecino Más Cercano (Heurística Voraz)
export function solveNearestNeighbor(distMatrix: number[][], startIdx: number): TspSolveResult {
  const n = distMatrix.length;
  const visited = new Array<boolean>(n).fill(false);
  const tour = [startIdx];
  visited[startIdx] = true;
  let current = startIdx;
  let totalDistance = 0;
  let operations = 0;

  for (let step = 1; step < n; step++) {
    let bestNext = -1;
    let bestDist = Infinity;
    for (let cand = 0; cand < n; cand++) {
      if (visited[cand]) continue;
      operations++;
      if (distMatrix[current][cand] < bestDist) {
        bestDist = distMatrix[current][cand];
        bestNext = cand;
      }
    }
    visited[bestNext] = true;
    tour.push(bestNext);
    totalDistance += bestDist;
    current = bestNext;
  }

  totalDistance += distMatrix[current][startIdx];
  tour.push(startIdx);

  return {
    tour,
    totalDistance,
    operations,
    opsLabel: 'comparaciones',
  };
}

// D) Vecino Más Cercano + Búsqueda Local 2-opt
export function solveTwoOpt(distMatrix: number[][], startIdx: number): TspSolveResult {
  const nn = solveNearestNeighbor(distMatrix, startIdx);
  const n = distMatrix.length;
  const cycle = nn.tour.slice(0, n);
  let operations = nn.operations;
  let passes = 0;
  let swaps = 0;
  let improved = true;

  while (improved) {
    improved = false;
    passes++;
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        const a = cycle[i];
        const b = cycle[i + 1];
        const c = cycle[j];
        const d = cycle[(j + 1) % n];

        const before = distMatrix[a][b] + distMatrix[c][d];
        const after = distMatrix[a][c] + distMatrix[b][d];
        operations++;

        if (after + 1e-9 < before) {
          let left = i + 1;
          let right = j;
          while (left < right) {
            const tmp = cycle[left];
            cycle[left] = cycle[right];
            cycle[right] = tmp;
            left++;
            right--;
          }
          swaps++;
          improved = true;
        }
      }
    }
  }

  let totalDistance = 0;
  for (let i = 0; i < n; i++) {
    totalDistance += distMatrix[cycle[i]][cycle[(i + 1) % n]];
  }

  return {
    tour: [...cycle, cycle[0]],
    totalDistance,
    operations,
    passes,
    swaps,
    opsLabel: 'evaluaciones',
  };
}

// Expande un tour de recogida a tramos físicos sobre carreteras reales + pasos para pseudocódigo
export function buildVisualStepsFromTour(
  algoId: AlgoId,
  tour: number[],
  closure: MetricClosure,
  stops: Stop[],
  extraInfo: Partial<TspSolveResult> = {}
) {
  const segments: RouteSegment[] = [];
  const steps: RouteStep[] = [];

  const originStop = stops[tour[0]];
  steps.push({
    stepIndex: 0,
    title: `Inicio en ${originStop.name}`,
    description: `Punto de salida fijado en ${originStop.name}.`,
    pseudoLine: 1,
    variables:
      algoId === 'heldkarp'
        ? `mask = 000...1 | origen = ${originStop.name} | dp = 0.0 km`
        : algoId === 'bruteforce'
        ? `origen = ${originStop.name} | mejorCosto = ∞`
        : algoId === 'twoopt'
        ? `origen = ${originStop.name} | fase = ruta inicial voraz`
        : `actual = ${originStop.name} | visitados = 1/${stops.length}`,
    segmentsCompleted: 0,
    activeStopIdx: tour[0],
    accumulatedKm: 0,
  });

  let accumulated = 0;
  let visitedMaskCount = 1;

  for (let legIdx = 0; legIdx < tour.length - 1; legIdx++) {
    const fromIdx = tour[legIdx];
    const toIdx = tour[legIdx + 1];
    const isReturn = legIdx === tour.length - 2;
    const physicalPath = closure.pathMatrix[fromIdx][toIdx] || [fromIdx, toIdx];

    for (let p = 0; p < physicalPath.length - 1; p++) {
      const u = physicalPath[p];
      const v = physicalPath[p + 1];
      const segKm = closure.distMatrix[u][v];
      accumulated += segKm;

      const isFinalArrivalOfLeg = p === physicalPath.length - 2;
      const isTransitNode = !isFinalArrivalOfLeg;
      if (isFinalArrivalOfLeg && !isReturn) {
        visitedMaskCount++;
      }

      segments.push({
        fromIdx: u,
        toIdx: v,
        km: segKm,
        isTransit: isTransitNode,
        isReturn,
        pickupOrder: isFinalArrivalOfLeg && !isReturn ? legIdx + 1 : null,
      });

      let pseudoLine = 3;
      let varsText = '';

      if (algoId === 'nearest') {
        pseudoLine = isReturn ? 6 : isFinalArrivalOfLeg ? 4 : 3;
        varsText = isReturn
          ? `retorno → ${stops[v].name} | total = ${accumulated.toFixed(1)} km`
          : `actual = ${stops[v].name} | visitados = ${visitedMaskCount}/${stops.length} | acum = ${accumulated.toFixed(1)} km`;
      } else if (algoId === 'twoopt') {
        pseudoLine = isReturn ? 7 : p === 0 ? 4 : 5;
        varsText = `tramo ${stops[u].name} → ${stops[v].name} | mejoras 2-opt = ${extraInfo.swaps || 0} | acum = ${accumulated.toFixed(1)} km`;
      } else if (algoId === 'heldkarp') {
        pseudoLine = isReturn ? 6 : isFinalArrivalOfLeg ? 5 : 4;
        varsText = isReturn
          ? `cierre ciclo → ${stops[v].name} | óptimo = ${accumulated.toFixed(1)} km`
          : `visitadas = ${visitedMaskCount}/${stops.length} | último = ${stops[v].name} | parcial = ${accumulated.toFixed(1)} km`;
      } else {
        pseudoLine = isReturn ? 5 : 3;
        varsText = `evaluado tramo ${stops[u].name} → ${stops[v].name} | acum = ${accumulated.toFixed(1)} km`;
      }

      steps.push({
        stepIndex: steps.length,
        title: isReturn
          ? `Regreso a ${stops[v].name}`
          : isTransitNode
          ? `Paso de tránsito por ${stops[v].name}`
          : `Recogida en ${stops[v].name}`,
        description: `${stops[u].name} → ${stops[v].name} (${segKm.toFixed(1)} km)${
          isTransitNode ? ' · vía de enlace por carretera' : ''
        }`,
        pseudoLine,
        variables: varsText,
        segmentsCompleted: segments.length,
        activeStopIdx: v,
        accumulatedKm: accumulated,
      });
    }
  }

  return { segments, steps, totalDistance: accumulated };
}

// Construye tramos y pasos para Dijkstra directo (Origen A -> Destino B)
export function buildVisualStepsDijkstra(
  sourceIdx: number,
  targetIdx: number,
  closure: MetricClosure,
  stops: Stop[]
) {
  const path = closure.pathMatrix[sourceIdx][targetIdx] || [];
  if (path.length === 0) return null;

  const segments: RouteSegment[] = [];
  const steps: RouteStep[] = [
    {
      stepIndex: 0,
      title: `Inicio de Dijkstra en ${stops[sourceIdx].name}`,
      description: `Calculando camino mínimo hacia ${stops[targetIdx].name}.`,
      pseudoLine: 1,
      variables: `dist[${stops[sourceIdx].name}] = 0.0 km | destino = ${stops[targetIdx].name}`,
      segmentsCompleted: 0,
      activeStopIdx: sourceIdx,
      accumulatedKm: 0,
    },
  ];

  let accumulated = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const u = path[i];
    const v = path[i + 1];
    const segKm = closure.distMatrix[u][v];
    accumulated += segKm;
    segments.push({
      fromIdx: u,
      toIdx: v,
      km: segKm,
      isTransit: i < path.length - 2,
      isReturn: false,
      pickupOrder: i + 1,
    });
    steps.push({
      stepIndex: steps.length,
      title: i === path.length - 2 ? `Llegada a ${stops[v].name}` : `Avance por ${stops[v].name}`,
      description: `${stops[u].name} → ${stops[v].name} (${segKm.toFixed(1)} km)`,
      pseudoLine: i === path.length - 2 ? 7 : 6,
      variables: `u = ${stops[u].name} → v = ${stops[v].name} | dist[v] = ${accumulated.toFixed(1)} km`,
      segmentsCompleted: segments.length,
      activeStopIdx: v,
      accumulatedKm: accumulated,
    });
  }

  return {
    segments,
    steps,
    totalDistance: accumulated,
    tour: path,
  };
}

// Combinatoria con BigInt (calculadora sin overflow)
export function bigIntFactorialHalf(n: number): bigint {
  if (n < 3) return 1n;
  let res = 1n;
  for (let i = 2; i <= n - 1; i++) {
    res = res * BigInt(i);
  }
  return res / 2n;
}

export function formatBigIntReadable(val: bigint): string {
  const str = val.toString();
  if (str.length <= 12) {
    return Number(str).toLocaleString('es-PA');
  }
  const lead = `${str.slice(0, 1)},${str.slice(1, 3)}`;
  const exp = str.length - 1;
  return `${lead} × 10^${exp}`;
}

export function estimateTimeFromRoutes(routesBigInt: bigint): string {
  const OPS_PER_SEC = 1e9;
  const str = routesBigInt.toString();
  if (str.length <= 15) {
    const secs = Number(str) / OPS_PER_SEC;
    if (secs < 1e-6) return `${(secs * 1e9).toFixed(1)} nanosegundos`;
    if (secs < 1e-3) return `${(secs * 1e6).toFixed(1)} microsegundos`;
    if (secs < 1) return `${(secs * 1e3).toFixed(2)} milisegundos`;
    if (secs < 60) return `${secs.toFixed(2)} segundos`;
    if (secs < 3600) return `${(secs / 60).toFixed(1)} minutos`;
    if (secs < 86400) return `${(secs / 3600).toFixed(1)} horas`;
    if (secs < 31536000) return `${(secs / 86400).toFixed(1)} días`;
    return `${(secs / 31536000).toFixed(1)} años`;
  }

  const exp10 = str.length - 1;
  const mantissa = parseFloat(`${str[0]}.${str.slice(1, 5)}`);
  const log10Secs = exp10 + Math.log10(mantissa) - 9;
  const log10Years = log10Secs - Math.log10(31536000);

  if (log10Years < 2) {
    return `${Math.pow(10, log10Years).toFixed(1)} años`;
  }
  if (log10Years < 6) {
    const centuries = Math.pow(10, log10Years - 2);
    return `${Math.round(centuries).toLocaleString('es-PA')} siglos`;
  }
  if (log10Years < 10) {
    const millions = Math.pow(10, log10Years - 6);
    return `${millions.toFixed(1)} millones de años`;
  }
  const expYears = Math.floor(log10Years);
  const mantYears = Math.pow(10, log10Years - expYears).toFixed(2);
  return `${mantYears} × 10^${expYears} años (más que la edad del universo)`;
}
