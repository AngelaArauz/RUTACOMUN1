import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  HelpCircle,
  Pause,
  Play,
  Printer,
  RotateCcw,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  bigIntFactorialHalf,
  buildMetricClosure,
  buildVisualStepsDijkstra,
  buildVisualStepsFromTour,
  estimateTimeFromRoutes,
  formatBigIntReadable,
  solveBruteForce,
  solveHeldKarp,
  solveNearestNeighbor,
  solveTwoOpt,
} from './algorithms/tspSolvers';
import { CommunityMapSVG } from './components/CommunityMapSVG';
import { HelpModal } from './components/HelpModal';
import { ScalabilityChartSVG } from './components/ScalabilityChartSVG';
import {
  ALGO_INFO,
  PENONOME_SCENARIOS,
  calcGeoDistKm,
  edgeKey,
  generateRandomCommunity,
} from './data/penonomeScenarios';
import type {
  ComparisonRow,
  MapEditMode,
  RoadEdge,
  RouteResult,
  ScalabilityPoint,
  ScenarioId,
  Stop,
  TabId,
  TspAlgoId,
} from './types/routing';

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'mapa', label: '1. Mapa y paradas' },
  { id: 'calcular', label: '2. Calcular ruta' },
  { id: 'comparar', label: '3. Comparar algoritmos' },
  { id: 'educativo', label: '4. ¿Por qué es difícil?' },
  { id: 'informe', label: '5. Resultados e informe' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('calcular');
  const [largeText, setLargeText] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  // Estado del mapa y red vial de Penonomé
  const [scenarioId, setScenarioId] = useState<ScenarioId>('urbano');
  const [scenarioName, setScenarioName] = useState(PENONOME_SCENARIOS.urbano.nombre);
  const [stops, setStops] = useState<Stop[]>(() => PENONOME_SCENARIOS.urbano.stops.map((s) => ({ ...s })));
  const [edges, setEdges] = useState<RoadEdge[]>(() => PENONOME_SCENARIOS.urbano.edges.map((e) => ({ ...e })));

  // Controles de edición de mapa (Pantalla 1)
  const [mapMode, setMapMode] = useState<Exclude<MapEditMode, 'view'>>('move');
  const [selectedStopId, setSelectedStopId] = useState<string | null>(PENONOME_SCENARIOS.urbano.stops[0].id);
  const [pendingRoadStartId, setPendingRoadStartId] = useState<string | null>(null);
  const [selectedEdgeKey, setSelectedEdgeKey] = useState<string | null>(null);
  const [randomCount, setRandomCount] = useState(8);
  const [randomSparse, setRandomSparse] = useState(true);

  // Controles de cálculo y animación (Pantalla 2)
  const [calcMode, setCalcMode] = useState<'tsp' | 'dijkstra'>('tsp');
  const [originId, setOriginId] = useState(PENONOME_SCENARIOS.urbano.stops[0].id);
  const [destId, setDestId] = useState(PENONOME_SCENARIOS.urbano.stops[4].id);
  const [selectedAlgo, setSelectedAlgo] = useState<TspAlgoId>('heldkarp');
  const [currentStep, setCurrentStep] = useState(999);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showPseudocode, setShowPseudocode] = useState(false);

  // Estado de comparación y escalabilidad (Pantalla 3)
  const [comparisonRows, setComparisonRows] = useState<ComparisonRow[]>([]);
  const [isBenchmarking, setIsBenchmarking] = useState(false);
  const [scalabilityData, setScalabilityData] = useState<ScalabilityPoint[]>([]);
  const [scalabilityProgress, setScalabilityProgress] = useState(0);
  const [isScaling, setIsScaling] = useState(false);
  const [useLogScale, setUseLogScale] = useState(true);
  const cancelScalingRef = useRef(false);

  // Estado educativo (Pantalla 4)
  const [calcN, setCalcN] = useState(12);

  useEffect(() => {
    if (largeText) {
      document.documentElement.classList.add('large-text');
    } else {
      document.documentElement.classList.remove('large-text');
    }
  }, [largeText]);

  // Cerradura métrica con Dijkstra
  const closure = useMemo(() => {
    if (stops.length === 0) {
      return {
        n: 0,
        adj: [],
        idToIndex: new Map<string, number>(),
        directEdgeMap: new Map<string, number>(),
        distMatrix: [],
        pathMatrix: [],
        totalDijkstraOps: 0,
        connected: true,
        disconnectedIndices: [],
        isComplete: true,
      };
    }
    return buildMetricClosure(stops, edges);
  }, [stops, edges]);

  // Mantener origen y destino válidos si se borran paradas
  useEffect(() => {
    if (stops.length > 0 && !stops.some((s) => s.id === originId)) {
      setOriginId(stops[0].id);
    }
    if (stops.length > 1 && !stops.some((s) => s.id === destId)) {
      setDestId(stops[stops.length - 1].id);
    }
  }, [stops, originId, destId]);

  // Cálculo de la ruta activa (Pantalla 2 y Pantalla 5)
  const routeResult: RouteResult = useMemo(() => {
    if (stops.length < 2) {
      return { ok: false, error: 'Agrega al menos 2 paradas en el mapa para calcular una ruta.' };
    }
    if (!closure.connected) {
      const isolatedNames = closure.disconnectedIndices.map((idx) => stops[idx].name).join(', ');
      return {
        ok: false,
        error: `La red de carreteras no está completamente conectada. Paradas sin camino desde la parada principal: ${isolatedNames}. Activa carreteras en "Mapa y paradas".`,
      };
    }

    const originIdx = Math.max(
      0,
      stops.findIndex((s) => s.id === originId)
    );

    if (calcMode === 'dijkstra') {
      const targetIdx = Math.max(
        0,
        stops.findIndex((s) => s.id === destId)
      );
      if (originIdx === targetIdx) {
        return { ok: false, error: 'El origen y el destino son la misma parada. Elige dos paradas distintas.' };
      }
      const t0 = performance.now();
      const vis = buildVisualStepsDijkstra(originIdx, targetIdx, closure, stops);
      const t1 = performance.now();
      if (!vis) {
        return { ok: false, error: 'No se encontró camino entre el origen y el destino seleccionados.' };
      }
      return {
        ok: true,
        mode: 'dijkstra',
        algoId: 'dijkstra',
        algoName: ALGO_INFO.dijkstra.nombre,
        tour: vis.tour,
        segments: vis.segments,
        steps: vis.steps,
        totalDistance: vis.totalDistance,
        timeMs: t1 - t0,
        operations: closure.totalDijkstraOps,
        opsLabel: 'relajaciones Dijkstra',
      };
    }

    if (stops.length < 3) {
      return { ok: false, error: 'Para una ruta circular completa (TSP) se necesitan mínimo 3 paradas.' };
    }

    const limit = ALGO_INFO[selectedAlgo].maxParadas;
    if (stops.length > limit) {
      return {
        ok: false,
        limitExceeded: true,
        error: `Con ${stops.length} paradas, ${ALGO_INFO[selectedAlgo].nombre} supera el límite seguro (${limit} paradas) y podría hacer lento el navegador. Te recomendamos cambiar a "Vecino Más Cercano + 2-opt".`,
      };
    }

    const t0 = performance.now();
    const solved =
      selectedAlgo === 'bruteforce'
        ? solveBruteForce(closure.distMatrix, originIdx)
        : selectedAlgo === 'heldkarp'
        ? solveHeldKarp(closure.distMatrix, originIdx)
        : selectedAlgo === 'nearest'
        ? solveNearestNeighbor(closure.distMatrix, originIdx)
        : solveTwoOpt(closure.distMatrix, originIdx);
    const t1 = performance.now();

    const visual = buildVisualStepsFromTour(selectedAlgo, solved.tour, closure, stops, solved);

    return {
      ok: true,
      mode: 'tsp',
      algoId: selectedAlgo,
      algoName: ALGO_INFO[selectedAlgo].nombre,
      tour: solved.tour,
      segments: visual.segments,
      steps: visual.steps,
      totalDistance: visual.totalDistance,
      timeMs: t1 - t0,
      operations: solved.operations,
      opsLabel: solved.opsLabel,
    };
  }, [stops, closure, calcMode, originId, destId, selectedAlgo]);

  useEffect(() => {
    if (routeResult.ok) {
      setCurrentStep(routeResult.steps.length - 1);
      setIsPlaying(false);
    }
  }, [routeResult]);

  useEffect(() => {
    if (!isPlaying || !routeResult.ok) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const intervalMs = reduced ? 120 : 950;
    const totalSteps = routeResult.steps.length;

    const timer = setInterval(() => {
      setCurrentStep((prev) => {
        if (prev >= totalSteps - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [isPlaying, routeResult]);

  const activeStepObj =
    routeResult.ok && routeResult.steps.length > 0
      ? routeResult.steps[Math.min(currentStep, routeResult.steps.length - 1)]
      : null;

  const accessibleRouteSummary = useMemo(() => {
    if (!routeResult.ok) {
      return 'Mapa comunitario de Penonomé sin ruta activa.';
    }
    const names = routeResult.tour
      .map((idx) => stops[idx]?.name)
      .filter(Boolean)
      .join(', ');
    return `Ruta calculada con ${routeResult.algoName}: ${names}. Distancia total ${routeResult.totalDistance.toFixed(1)} kilómetros.`;
  }, [routeResult, stops]);

  // Manejadores de Pantalla 1 (Mapa y paradas)
  const loadScenario = (id: ScenarioId) => {
    const sc = PENONOME_SCENARIOS[id];
    setScenarioId(id);
    setScenarioName(sc.nombre);
    setStops(sc.stops.map((s) => ({ ...s })));
    setEdges(sc.edges.map((e) => ({ ...e })));
    setOriginId(sc.stops[0].id);
    setDestId(sc.stops[4].id);
    setSelectedStopId(sc.stops[0].id);
    setPendingRoadStartId(null);
    setSelectedEdgeKey(null);
    setComparisonRows([]);
  };

  const handleGenerateRandom = () => {
    const { stops: rStops, edges: rEdges } = generateRandomCommunity(randomCount, randomSparse);
    setScenarioName(`Comunidad aleatoria (${randomCount} paradas)`);
    setStops(rStops);
    setEdges(rEdges);
    setOriginId(rStops[0].id);
    setDestId(rStops[Math.min(3, rStops.length - 1)].id);
    setSelectedStopId(rStops[0].id);
    setPendingRoadStartId(null);
    setSelectedEdgeKey(null);
    setComparisonRows([]);
    if (randomCount > 10 && selectedAlgo === 'bruteforce') {
      setSelectedAlgo(randomCount <= 15 ? 'heldkarp' : 'twoopt');
    }
  };

  const handleClearMap = () => {
    setScenarioName('Mapa personalizado vacío');
    setStops([]);
    setEdges([]);
    setSelectedStopId(null);
    setPendingRoadStartId(null);
    setSelectedEdgeKey(null);
    setComparisonRows([]);
  };

  const handleAddStop = (x: number, y: number) => {
    const newId = `p_${Date.now()}`;
    const newStop: Stop = { id: newId, name: `Parada ${stops.length + 1}`, x, y };
    const updatedStops = [...stops, newStop];

    const nearest = stops
      .map((s) => ({ id: s.id, d: calcGeoDistKm(newStop, s) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 2);

    const newEdges: RoadEdge[] = nearest.map((item) => ({
      a: newId,
      b: item.id,
      distance: item.d,
      manual: false,
    }));

    setStops(updatedStops);
    setEdges([...edges, ...newEdges]);
    setSelectedStopId(newId);
    setComparisonRows([]);
  };

  const handleDragStop = useCallback((stopId: string, newX: number, newY: number) => {
    setStops((prevStops) => {
      const nextStops = prevStops.map((s) => (s.id === stopId ? { ...s, x: newX, y: newY } : s));
      const mapById = new Map(nextStops.map((s) => [s.id, s]));
      setEdges((prevEdges) =>
        prevEdges.map((e) => {
          if ((e.a === stopId || e.b === stopId) && !e.manual) {
            const sA = mapById.get(e.a);
            const sB = mapById.get(e.b);
            if (sA && sB) {
              return { ...e, distance: calcGeoDistKm(sA, sB) };
            }
          }
          return e;
        })
      );
      return nextStops;
    });
  }, []);

  const toggleRoad = (idA: string, idB: string) => {
    const k = edgeKey(idA, idB);
    const exists = edges.some((e) => edgeKey(e.a, e.b) === k);
    if (exists) {
      setEdges(edges.filter((e) => edgeKey(e.a, e.b) !== k));
      if (selectedEdgeKey === k) setSelectedEdgeKey(null);
    } else {
      const sA = stops.find((s) => s.id === idA);
      const sB = stops.find((s) => s.id === idB);
      if (!sA || !sB) return;
      setEdges([...edges, { a: idA, b: idB, distance: calcGeoDistKm(sA, sB), manual: false }]);
      setSelectedEdgeKey(k);
    }
    setComparisonRows([]);
  };

  const handleStopClickInEditor = (stop: Stop) => {
    if (mapMode === 'road') {
      if (!pendingRoadStartId) {
        setPendingRoadStartId(stop.id);
      } else if (pendingRoadStartId === stop.id) {
        setPendingRoadStartId(null);
      } else {
        toggleRoad(pendingRoadStartId, stop.id);
        setPendingRoadStartId(null);
      }
    } else {
      setSelectedStopId(stop.id);
    }
  };

  const handleEdgeClick = (idA: string, idB: string) => {
    const k = edgeKey(idA, idB);
    if (mapMode === 'road') {
      toggleRoad(idA, idB);
    } else {
      setSelectedEdgeKey(k);
    }
  };

  const handleDeleteStop = (id: string) => {
    setStops(stops.filter((s) => s.id !== id));
    setEdges(edges.filter((e) => e.a !== id && e.b !== id));
    if (selectedStopId === id) setSelectedStopId(null);
    setComparisonRows([]);
  };

  const selectedStop = stops.find((s) => s.id === selectedStopId) || null;
  const selectedEdge = edges.find((e) => edgeKey(e.a, e.b) === selectedEdgeKey) || null;

  // Manejadores de Pantalla 3 (Comparación y escalabilidad)
  const runComparisonOnCurrent = useCallback(async () => {
    if (stops.length < 3 || !closure.connected) return;
    setIsBenchmarking(true);
    await new Promise((r) => setTimeout(r, 20));

    const n = stops.length;
    const originIdx = Math.max(
      0,
      stops.findIndex((s) => s.id === originId)
    );
    const algos: TspAlgoId[] = ['bruteforce', 'heldkarp', 'nearest', 'twoopt'];
    const rows: ComparisonRow[] = [];
    let exactOptimum: number | null = null;

    for (const id of algos) {
      const info = ALGO_INFO[id];
      if (n > info.maxParadas) {
        rows.push({
          id,
          nombre: info.nombre,
          skipped: true,
          reason: `No ejecutado (supera límite seguro de ${info.maxParadas} paradas)`,
        });
        continue;
      }

      const reps = id === 'nearest' || id === 'twoopt' ? 40 : 1;
      const t0 = performance.now();
      let res = solveNearestNeighbor(closure.distMatrix, originIdx);
      for (let r = 0; r < reps; r++) {
        if (id === 'bruteforce') res = solveBruteForce(closure.distMatrix, originIdx);
        else if (id === 'heldkarp') res = solveHeldKarp(closure.distMatrix, originIdx);
        else if (id === 'nearest') res = solveNearestNeighbor(closure.distMatrix, originIdx);
        else res = solveTwoOpt(closure.distMatrix, originIdx);
      }
      const t1 = performance.now();
      const elapsed = (t1 - t0) / reps;

      if ((id === 'heldkarp' || id === 'bruteforce') && exactOptimum === null) {
        exactOptimum = res.totalDistance;
      }

      rows.push({
        id,
        nombre: info.nombre,
        skipped: false,
        distance: res.totalDistance,
        timeMs: elapsed,
        operations: res.operations,
        opsLabel: res.opsLabel,
      });
    }

    const validDistances = rows.filter((r) => !r.skipped && r.distance !== undefined).map((r) => r.distance!);
    const bestFound = exactOptimum ?? Math.min(...validDistances);
    const withGap = rows.map((r) => {
      if (r.skipped || r.distance === undefined) return r;
      const gap = bestFound > 0 ? ((r.distance - bestFound) / bestFound) * 100 : 0;
      return { ...r, gapPct: Math.max(0, gap) };
    });

    setComparisonRows(withGap);
    setIsBenchmarking(false);
  }, [stops, closure, originId]);

  useEffect(() => {
    if (activeTab === 'comparar' && comparisonRows.length === 0 && stops.length >= 3 && closure.connected) {
      runComparisonOnCurrent();
    }
  }, [activeTab, comparisonRows.length, stops.length, closure.connected, runComparisonOnCurrent]);

  const runScalabilityExperiment = async () => {
    cancelScalingRef.current = false;
    setIsScaling(true);
    setScalabilityData([]);
    setScalabilityProgress(0);

    const maxN = 15;
    const results: ScalabilityPoint[] = [];

    for (let n = 4; n <= maxN; n++) {
      if (cancelScalingRef.current) break;

      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < n; i++) {
        pts.push({
          x: 60 + ((i * 193) % 680),
          y: 50 + ((i * 137) % 400),
        });
      }
      const mat = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 0 : calcGeoDistKm(pts[i], pts[j])))
      );

      let bfMs: number | null = null;
      if (n <= 10) {
        const reps = n <= 7 ? 20 : 1;
        const t0 = performance.now();
        for (let r = 0; r < reps; r++) solveBruteForce(mat, 0);
        bfMs = (performance.now() - t0) / reps;
      }

      const hkReps = n <= 10 ? 15 : 1;
      const tHk0 = performance.now();
      for (let r = 0; r < hkReps; r++) solveHeldKarp(mat, 0);
      const hkMs = (performance.now() - tHk0) / hkReps;

      const nnReps = 60;
      const tNn0 = performance.now();
      for (let r = 0; r < nnReps; r++) solveNearestNeighbor(mat, 0);
      const nnMs = (performance.now() - tNn0) / nnReps;

      const twoReps = 40;
      const t20 = performance.now();
      for (let r = 0; r < twoReps; r++) solveTwoOpt(mat, 0);
      const twoMs = (performance.now() - t20) / twoReps;

      results.push({
        n,
        bruteforce: bfMs,
        heldkarp: hkMs,
        nearest: nnMs,
        twoopt: twoMs,
      });

      setScalabilityData([...results]);
      setScalabilityProgress(Math.round(((n - 3) / (maxN - 3)) * 100));

      await new Promise((r) => setTimeout(r, 25));
    }

    setIsScaling(false);
  };

  // Exportar CSV (Pantalla 5)
  const handleExportCSV = () => {
    if (!routeResult.ok) return;
    const lines: Array<Array<string | number>> = [
      ['RutaComun - Penonome, Cocle'],
      ['Escenario', scenarioName],
      ['Algoritmo', routeResult.algoName],
      ['Distancia Total (km)', routeResult.totalDistance.toFixed(2)],
      [],
      ['Paso', 'Desde', 'Hasta', 'Distancia tramo (km)', 'Tipo de tramo'],
    ];

    routeResult.segments.forEach((seg, idx) => {
      lines.push([
        idx + 1,
        stops[seg.fromIdx]?.name || '',
        stops[seg.toIdx]?.name || '',
        seg.km.toFixed(2),
        seg.isReturn ? 'Regreso al origen' : seg.isTransit ? 'Paso de transito' : 'Parada de recogida',
      ]);
    });

    const csvContent =
      '\uFEFF' +
      lines
        .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rutacomun_penonome_${scenarioId}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Cálculos educativos con BigInt
  const eduRoutesBig = useMemo(() => bigIntFactorialHalf(calcN), [calcN]);
  const eduTimeText = useMemo(() => estimateTimeFromRoutes(eduRoutesBig), [eduRoutesBig]);

  const todayStr = new Date().toLocaleDateString('es-PA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const activeAlgoMeta = calcMode === 'dijkstra' ? ALGO_INFO.dijkstra : ALGO_INFO[selectedAlgo];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Encabezado limpio (no se imprime) */}
      <header className="no-print border-b border-[#D9CDB4] bg-[#FCF9F2]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1F2A24] tracking-tight whitespace-nowrap shrink-0">
              RutaComún
            </h1>
            <span className="text-sm text-[#46524B] hidden sm:inline">
              Penonomé, Coclé
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              role="switch"
              aria-checked={largeText}
              onClick={() => setLargeText((v) => !v)}
              className={`min-h-[44px] px-4 py-2 rounded-md border text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                largeText
                  ? 'bg-[#2F5D46] text-[#FCF9F2] border-[#2F5D46]'
                  : 'bg-[#F7F1E5] text-[#1F2A24] border-[#D9CDB4] hover:bg-[#EDE4D0]'
              }`}
            >
              Texto grande: {largeText ? 'Activado' : 'Normal'}
            </button>

            <button
              type="button"
              onClick={() => setShowHelp(true)}
              className="min-h-[44px] px-4 py-2 rounded-md border border-[#D9CDB4] bg-[#F7F1E5] text-sm font-semibold hover:bg-[#EDE4D0] inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <HelpCircle className="w-4 h-4" aria-hidden="true" />
              <span>Ayuda</span>
            </button>
          </div>
        </div>

        {/* Navegación por pestañas */}
        <nav
          aria-label="Secciones principales de RutaComún"
          className="max-w-7xl mx-auto px-4 sm:px-6 pb-3 flex flex-wrap gap-2"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[44px] px-4 py-2 rounded-md border text-sm sm:text-base font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#2F5D46] text-[#FCF9F2] border-[#2F5D46]'
                    : 'bg-[#F7F1E5] text-[#1F2A24] border-[#D9CDB4] hover:bg-[#EDE4D0]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Contenido principal */}
      <main className="no-print flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {/* PANTALLA 1: MAPA Y PARADAS */}
        {activeTab === 'mapa' && (
          <section aria-labelledby="sec-mapa-title" className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="sec-mapa-title" className="text-2xl font-bold">
                  Mapa y paradas de la comunidad
                </h2>
                <p className="text-[#46524B]">
                  Escenario activo: <strong>{scenarioName}</strong> · {stops.length} paradas · {edges.length} carreteras activas
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="scenario-select" className="text-sm font-semibold">
                  Ruta de Penonomé:
                </label>
                <select
                  id="scenario-select"
                  value={scenarioId}
                  onChange={(e) => loadScenario(e.target.value as ScenarioId)}
                  className="min-h-[44px] px-3 py-2 rounded-md border border-[#D9CDB4] bg-[#FCF9F2] text-sm font-semibold"
                >
                  <option value="urbano">Penonomé Urbano y Llano Marín (8 paradas)</option>
                  <option value="rural">Comunidades Rurales de Penonomé (8 paradas)</option>
                </select>
                <button
                  type="button"
                  onClick={() => loadScenario(scenarioId)}
                  className="min-h-[44px] px-4 py-2 rounded-md bg-[#2F5D46] text-[#FCF9F2] text-sm font-semibold hover:bg-[#254B38] whitespace-nowrap shrink-0"
                >
                  Cargar ruta de Penonomé
                </button>
              </div>
            </div>

            <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Herramientas del mapa">
                {(
                  [
                    { id: 'move', label: 'Mover y editar paradas' },
                    { id: 'add', label: 'Agregar parada (clic en mapa)' },
                    { id: 'road', label: 'Conectar / desconectar carretera' },
                  ] as const
                ).map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      setMapMode(tool.id);
                      setPendingRoadStartId(null);
                    }}
                    className={`min-h-[44px] px-4 py-2 rounded-md border text-sm font-semibold whitespace-nowrap shrink-0 ${
                      mapMode === tool.id
                        ? 'bg-[#C65D3B] text-[#FCF9F2] border-[#C65D3B]'
                        : 'bg-[#F7F1E5] text-[#1F2A24] border-[#D9CDB4] hover:bg-[#EDE4D0]'
                    }`}
                  >
                    {tool.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="rand-count" className="text-sm font-semibold">
                  Cantidad:
                </label>
                <select
                  id="rand-count"
                  value={randomCount}
                  onChange={(e) => setRandomCount(Number(e.target.value))}
                  className="min-h-[44px] px-2.5 py-2 rounded-md border border-[#D9CDB4] bg-[#F7F1E5] text-sm"
                >
                  {[4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((num) => (
                    <option key={num} value={num}>
                      {num} paradas
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 text-sm px-2 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={randomSparse}
                    onChange={(e) => setRandomSparse(e.target.checked)}
                    className="w-4 h-4 accent-[#2F5D46]"
                  />
                  Red rural dispersa
                </label>
                <button
                  type="button"
                  onClick={handleGenerateRandom}
                  className="min-h-[44px] px-4 py-2 rounded-md border border-[#D9CDB4] bg-[#F7F1E5] text-sm font-semibold hover:bg-[#EDE4D0] whitespace-nowrap shrink-0"
                >
                  Generar al azar
                </button>
                <button
                  type="button"
                  onClick={handleClearMap}
                  className="min-h-[44px] px-4 py-2 rounded-md border border-[#C65D3B] text-[#C65D3B] bg-[#FCF9F2] text-sm font-semibold hover:bg-[#F7F1E5] whitespace-nowrap shrink-0"
                >
                  Limpiar
                </button>
              </div>
            </div>

            {mapMode === 'road' && (
              <div className="border border-[#E3A72F] bg-[#FCF9F2] rounded-md px-4 py-3 text-sm">
                {pendingRoadStartId
                  ? `Origen elegido: "${stops.find((s) => s.id === pendingRoadStartId)?.name}". Ahora haz clic en una segunda parada para activar o quitar la carretera entre ellas.`
                  : 'Modo carreteras: haz clic en dos paradas seguidas (o sobre una línea existente o punteada) para abrir o cerrar esa carretera.'}
              </div>
            )}

            <div className="grid lg:grid-cols-3 gap-6 items-start">
              <div className="lg:col-span-2">
                <CommunityMapSVG
                  stops={stops}
                  edges={edges}
                  originStopId={originId}
                  interactiveMode={mapMode}
                  selectedStopId={selectedStopId}
                  pendingRoadStartId={pendingRoadStartId}
                  selectedEdgeKey={selectedEdgeKey}
                  onMapClick={handleAddStop}
                  onStopClick={handleStopClickInEditor}
                  onStopDrag={handleDragStop}
                  onEdgeClick={handleEdgeClick}
                  ariaSummary={`Mapa editable con ${stops.length} paradas en ${scenarioName}`}
                />
              </div>

              <div className="space-y-4">
                <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] p-4 space-y-3">
                  <h3 className="text-lg font-bold">Editar parada seleccionada</h3>
                  {selectedStop ? (
                    <>
                      <div>
                        <label htmlFor="stop-name-input" className="block text-sm font-semibold mb-1">
                          Nombre de la parada
                        </label>
                        <input
                          id="stop-name-input"
                          type="text"
                          value={selectedStop.name}
                          onChange={(e) =>
                            setStops(
                              stops.map((s) => (s.id === selectedStop.id ? { ...s, name: e.target.value } : s))
                            )
                          }
                          className="w-full min-h-[44px] px-3 py-2 rounded-md border border-[#D9CDB4] bg-[#F7F1E5]"
                        />
                      </div>
                      <div className="text-xs text-[#46524B] tabular-nums">
                        Posición en plano: ({selectedStop.x}, {selectedStop.y})
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteStop(selectedStop.id)}
                        className="w-full min-h-[44px] px-4 py-2 rounded-md border border-[#C65D3B] text-[#C65D3B] font-semibold hover:bg-[#F7F1E5]"
                      >
                        Eliminar esta parada
                      </button>
                    </>
                  ) : (
                    <p className="text-sm text-[#46524B]">
                      Haz clic sobre cualquier parada del mapa para cambiarle el nombre o eliminarla.
                    </p>
                  )}
                </div>

                <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] p-4 space-y-3">
                  <h3 className="text-lg font-bold">Editar distancia de carretera</h3>
                  {selectedEdge ? (
                    <>
                      <p className="text-sm">
                        Tramo:{' '}
                        <strong>
                          {stops.find((s) => s.id === selectedEdge.a)?.name} —{' '}
                          {stops.find((s) => s.id === selectedEdge.b)?.name}
                        </strong>
                      </p>
                      <div>
                        <label htmlFor="edge-dist-input" className="block text-sm font-semibold mb-1">
                          Distancia en kilómetros (km)
                        </label>
                        <input
                          id="edge-dist-input"
                          type="number"
                          step="0.1"
                          min="0.1"
                          value={selectedEdge.distance}
                          onChange={(e) => {
                            const val = Math.max(0.1, parseFloat(e.target.value) || 0.1);
                            setEdges(
                              edges.map((ed) =>
                                edgeKey(ed.a, ed.b) === selectedEdgeKey ? { ...ed, distance: val, manual: true } : ed
                              )
                            );
                            setComparisonRows([]);
                          }}
                          className="w-full min-h-[44px] px-3 py-2 rounded-md border border-[#D9CDB4] bg-[#F7F1E5] tabular-nums"
                        />
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-[#46524B]">
                      Haz clic sobre cualquier carretera en el mapa para ajustar manualmente su distancia en km.
                    </p>
                  )}
                </div>

                {!closure.connected && stops.length > 1 && (
                  <div className="border border-[#C65D3B] bg-[#FCF9F2] rounded-lg p-4 text-sm text-[#8F3D22]">
                    <strong>Red desconectada:</strong> hay paradas aisladas sin acceso por carretera. Usa "Conectar /
                    desconectar carretera" para unirlas.
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setActiveTab('calcular')}
                  className="w-full min-h-[44px] px-4 py-3 rounded-md bg-[#C65D3B] text-[#FCF9F2] font-bold hover:bg-[#AE4E2F]"
                >
                  Ir a calcular la ruta óptima
                </button>
              </div>
            </div>
          </section>
        )}

        {/* PANTALLA 2: CALCULAR RUTA (+ PSEUDOCÓDIGO DESPLEGABLE) */}
        {activeTab === 'calcular' && (
          <section aria-labelledby="sec-calc-title" className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="sec-calc-title" className="text-2xl font-bold">
                  Calcular y visualizar ruta
                </h2>
                <p className="text-[#46524B]">
                  Escenario: <strong>{scenarioName}</strong> ·{' '}
                  {closure.isComplete
                    ? 'Red completa (conexión directa entre todas las paradas).'
                    : 'Red vial real no completa (Dijkstra calcula enlaces por carretera automáticamente).'}
                </p>
              </div>

              <button
                type="button"
                aria-expanded={showPseudocode}
                onClick={() => setShowPseudocode((v) => !v)}
                className="min-h-[44px] px-4 py-2 rounded-md border border-[#3E7C8C] text-[#285A67] bg-[#FCF9F2] text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#F7F1E5] whitespace-nowrap shrink-0"
              >
                <span>Ver pseudocódigo paso a paso (modo académico)</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${showPseudocode ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>

            <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="calc-mode" className="block text-sm font-semibold mb-1">
                  Tipo de consulta
                </label>
                <select
                  id="calc-mode"
                  value={calcMode}
                  onChange={(e) => setCalcMode(e.target.value as 'tsp' | 'dijkstra')}
                  className="w-full min-h-[44px] px-3 py-2 rounded-md border border-[#D9CDB4] bg-[#F7F1E5] font-semibold"
                >
                  <option value="tsp">Ruta completa de recogida (TSP)</option>
                  <option value="dijkstra">Camino más corto A → B (Dijkstra)</option>
                </select>
              </div>

              <div>
                <label htmlFor="origin-select" className="block text-sm font-semibold mb-1">
                  {calcMode === 'tsp' ? 'Parada de salida y regreso' : 'Parada de origen (A)'}
                </label>
                <select
                  id="origin-select"
                  value={originId}
                  onChange={(e) => setOriginId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-md border border-[#D9CDB4] bg-[#F7F1E5]"
                >
                  {stops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {calcMode === 'tsp' ? (
                <div className="sm:col-span-2">
                  <label htmlFor="algo-select" className="block text-sm font-semibold mb-1">
                    Algoritmo de optimización
                  </label>
                  <select
                    id="algo-select"
                    value={selectedAlgo}
                    onChange={(e) => setSelectedAlgo(e.target.value as TspAlgoId)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-md border border-[#D9CDB4] bg-[#F7F1E5] font-semibold"
                  >
                    <option value="bruteforce">Fuerza bruta (exacto, máximo 10 paradas)</option>
                    <option value="heldkarp">Programación dinámica Held-Karp (exacto, hasta 15 paradas)</option>
                    <option value="nearest">Vecino más cercano (voraz rápido)</option>
                    <option value="twoopt">Vecino más cercano + mejora 2-opt (recomendado)</option>
                  </select>
                </div>
              ) : (
                <div className="sm:col-span-2">
                  <label htmlFor="dest-select" className="block text-sm font-semibold mb-1">
                    Parada de destino (B)
                  </label>
                  <select
                    id="dest-select"
                    value={destId}
                    onChange={(e) => setDestId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-md border border-[#D9CDB4] bg-[#F7F1E5]"
                  >
                    {stops.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="bg-[#FCF9F2] border border-[#D9CDB4] rounded-lg px-4 py-3">
              <span className="font-bold text-[#2F5D46]">Cómo piensa {activeAlgoMeta.nombre}: </span>
              <span>{activeAlgoMeta.resumen}</span>
            </div>

            {showPseudocode && routeResult.ok && (
              <div className="border border-[#3E7C8C] rounded-lg bg-[#FCF9F2] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9CDB4] pb-2">
                  <h3 className="font-bold text-lg text-[#1F2A24]">
                    Pseudocódigo en ejecución: {activeAlgoMeta.nombre}
                  </h3>
                  <span className="text-xs font-semibold text-[#46524B]">
                    Complejidad temporal: <span className="font-mono-code text-[#1F2A24]">{activeAlgoMeta.complejidadTiempo}</span>
                  </span>
                </div>

                <div className="font-mono-code text-sm space-y-1 bg-[#F7F1E5] p-3 rounded border border-[#D9CDB4] overflow-x-auto">
                  {activeAlgoMeta.pseudocodigo.map((lineText, idx) => {
                    const lineNum = idx + 1;
                    const isCurrent = activeStepObj && activeStepObj.pseudoLine === lineNum;
                    return (
                      <div
                        key={lineNum}
                        className={`px-2 py-1 rounded flex items-start gap-2 ${
                          isCurrent
                            ? 'bg-[#E3A72F]/30 font-semibold text-[#1F2A24]'
                            : 'text-[#344039]'
                        }`}
                      >
                        <span className="w-4 shrink-0 text-[#C65D3B]" aria-hidden="true">
                          {isCurrent ? '▶' : ''}
                        </span>
                        <span>{lineText}</span>
                      </div>
                    );
                  })}
                </div>

                {activeStepObj && (
                  <div className="text-sm font-mono-code bg-[#FCF9F2] border border-[#D9CDB4] rounded px-3 py-2 text-[#2F5D46]">
                    <strong>Estado actual:</strong> {activeStepObj.variables}
                  </div>
                )}
              </div>
            )}

            {!routeResult.ok ? (
              <div className="border border-[#C65D3B] bg-[#FCF9F2] rounded-lg p-5 space-y-3">
                <h3 className="text-xl font-bold text-[#C65D3B]">No se pudo calcular con esta configuración</h3>
                <p>{routeResult.error}</p>
                {routeResult.limitExceeded && (
                  <button
                    type="button"
                    onClick={() => setSelectedAlgo('twoopt')}
                    className="min-h-[44px] px-4 py-2 rounded-md bg-[#2F5D46] text-[#FCF9F2] font-semibold"
                  >
                    Cambiar a Vecino Más Cercano + 2-opt
                  </button>
                )}
              </div>
            ) : (
              <div className="grid lg:grid-cols-3 gap-6 items-start">
                <div className="lg:col-span-2 space-y-4">
                  <CommunityMapSVG
                    stops={stops}
                    edges={edges}
                    routeSegments={routeResult.segments}
                    visibleSegmentsCount={activeStepObj ? activeStepObj.segmentsCompleted : routeResult.segments.length}
                    originStopId={originId}
                    activeStopIdx={activeStepObj ? activeStepObj.activeStopIdx : null}
                    ariaSummary={accessibleRouteSummary}
                  />

                  <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (currentStep >= routeResult.steps.length - 1) setCurrentStep(0);
                          setIsPlaying((p) => !p);
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-md bg-[#C65D3B] text-[#FCF9F2] font-semibold inline-flex items-center gap-2 hover:bg-[#AE4E2F] whitespace-nowrap shrink-0"
                      >
                        {isPlaying ? (
                          <Pause className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Play className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>{isPlaying ? 'Pausar' : 'Reproducir'}</span>
                      </button>

                      <button
                        type="button"
                        aria-label="Paso anterior"
                        disabled={currentStep <= 0}
                        onClick={() => {
                          setIsPlaying(false);
                          setCurrentStep((s) => Math.max(0, s - 1));
                        }}
                        className="min-h-[44px] px-3 py-2 rounded-md border border-[#D9CDB4] bg-[#F7F1E5] disabled:opacity-40 inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0"
                      >
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                        <span>Anterior</span>
                      </button>

                      <button
                        type="button"
                        aria-label="Paso siguiente"
                        disabled={currentStep >= routeResult.steps.length - 1}
                        onClick={() => {
                          setIsPlaying(false);
                          setCurrentStep((s) => Math.min(routeResult.steps.length - 1, s + 1));
                        }}
                        className="min-h-[44px] px-3 py-2 rounded-md border border-[#D9CDB4] bg-[#F7F1E5] disabled:opacity-40 inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0"
                      >
                        <span>Siguiente</span>
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        aria-label="Reiniciar animación al inicio"
                        onClick={() => {
                          setIsPlaying(false);
                          setCurrentStep(0);
                        }}
                        className="min-h-[44px] px-3 py-2 rounded-md border border-[#D9CDB4] bg-[#F7F1E5] inline-flex items-center gap-1.5 font-semibold whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="w-4 h-4" aria-hidden="true" />
                        <span>Inicio</span>
                      </button>
                    </div>

                    <div className="text-sm font-semibold tabular-nums">
                      Paso {Math.min(currentStep + 1, routeResult.steps.length)} de {routeResult.steps.length}
                    </div>
                  </div>

                  <p className="sr-only" aria-live="polite">
                    {accessibleRouteSummary}
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] p-4 space-y-2">
                    <div className="text-sm font-semibold text-[#46524B]">Distancia total del recorrido</div>
                    <div className="text-3xl font-bold text-[#C65D3B] tabular-nums">
                      {routeResult.totalDistance.toFixed(1)} km
                    </div>
                    <div className="text-sm text-[#46524B] pt-2 border-t border-[#D9CDB4] flex justify-between tabular-nums">
                      <span>Tiempo de cálculo:</span>
                      <strong>{routeResult.timeMs.toFixed(2)} ms</strong>
                    </div>
                    <div className="text-sm text-[#46524B] flex justify-between tabular-nums">
                      <span>Operaciones contadas:</span>
                      <strong>
                        {routeResult.operations.toLocaleString('es-PA')} {routeResult.opsLabel}
                      </strong>
                    </div>
                  </div>

                  <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] p-4">
                    <h3 className="text-lg font-bold mb-3">Orden de visita y tramos</h3>
                    <ol className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                      {routeResult.segments.map((seg, idx) => {
                        const reached = activeStepObj ? idx < activeStepObj.segmentsCompleted : true;
                        const isCurrentSeg = activeStepObj && idx === activeStepObj.segmentsCompleted - 1;
                        return (
                          <li
                            key={idx}
                            className={`p-2.5 rounded-md border text-sm transition-colors ${
                              isCurrentSeg
                                ? 'border-[#C65D3B] bg-[#E3A72F]/20 font-semibold'
                                : reached
                                ? 'border-[#D9CDB4] bg-[#F7F1E5]'
                                : 'border-[#E6DEC8] bg-[#FCF9F2] opacity-55'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span>
                                <span className="font-bold text-[#2F5D46] mr-1.5 tabular-nums">{idx + 1}.</span>
                                {stops[seg.fromIdx]?.name} → {stops[seg.toIdx]?.name}
                              </span>
                              <span className="font-bold tabular-nums shrink-0">{seg.km.toFixed(1)} km</span>
                            </div>
                            {(seg.isTransit || seg.isReturn) && (
                              <div className="text-xs text-[#3E7C8C] mt-0.5">
                                {seg.isReturn ? 'Tramo de regreso al origen' : 'Paso de tránsito por carretera'}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* PANTALLA 3: COMPARAR ALGORITMOS Y ESCALABILIDAD */}
        {activeTab === 'comparar' && (
          <section aria-labelledby="sec-comp-title" className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="sec-comp-title" className="text-2xl font-bold">
                  Comparación de algoritmos y escalabilidad
                </h2>
                <p className="text-[#46524B]">
                  Mide distancia, milisegundos reales y operaciones contadas sobre el mapa actual ({stops.length}{' '}
                  paradas).
                </p>
              </div>

              <button
                type="button"
                disabled={isBenchmarking || stops.length < 3 || !closure.connected}
                onClick={runComparisonOnCurrent}
                className="min-h-[44px] px-5 py-2.5 rounded-md bg-[#2F5D46] text-[#FCF9F2] font-semibold hover:bg-[#254B38] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isBenchmarking ? 'Midiendo algoritmos...' : 'Volver a comparar sobre mapa actual'}
              </button>
            </div>

            <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D9CDB4] bg-[#F7F1E5] text-sm">
                    <th className="p-3.5 font-bold">Algoritmo</th>
                    <th className="p-3.5 font-bold">Distancia total</th>
                    <th className="p-3.5 font-bold">Tiempo (ms)</th>
                    <th className="p-3.5 font-bold">Operaciones contadas</th>
                    <th className="p-3.5 font-bold">Diferencia vs. óptimo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D9CDB4] text-sm sm:text-base">
                  {comparisonRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-4 text-[#46524B]">
                        {stops.length < 3 || !closure.connected
                          ? 'Asegúrate de tener al menos 3 paradas conectadas en "Mapa y paradas".'
                          : 'Presiona el botón superior para ejecutar la comparación.'}
                      </td>
                    </tr>
                  ) : (
                    comparisonRows.map((row) => (
                      <tr key={row.id}>
                        <td className="p-3.5 font-bold">{row.nombre}</td>
                        {row.skipped ? (
                          <td colSpan={4} className="p-3.5 text-[#8F3D22]">
                            {row.reason}
                          </td>
                        ) : (
                          <>
                            <td className="p-3.5 tabular-nums font-semibold">{row.distance?.toFixed(2)} km</td>
                            <td className="p-3.5 tabular-nums">{row.timeMs?.toFixed(3)} ms</td>
                            <td className="p-3.5 tabular-nums">
                              {row.operations?.toLocaleString('es-PA')} {row.opsLabel}
                            </td>
                            <td className="p-3.5 tabular-nums">
                              {row.gapPct === 0 ? (
                                <span className="font-bold text-[#2F5D46]">0.00% (Óptimo)</span>
                              ) : (
                                <span className="font-semibold text-[#C65D3B]">+{row.gapPct?.toFixed(2)}%</span>
                              )}
                            </td>
                          </>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-xl font-bold">Experimento de escalabilidad (n = 4 hasta n = 15)</h3>
                  <p className="text-sm text-[#46524B]">
                    Fuerza Bruta se detiene en n = 10 para evitar congelar tu navegador; Held-Karp y las heurísticas
                    continúan hasta n = 15.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={useLogScale}
                      onChange={(e) => setUseLogScale(e.target.checked)}
                      className="w-4 h-4 accent-[#2F5D46]"
                    />
                    Eje Y logarítmico
                  </label>

                  {!isScaling ? (
                    <button
                      type="button"
                      onClick={runScalabilityExperiment}
                      className="min-h-[44px] px-5 py-2.5 rounded-md bg-[#C65D3B] text-[#FCF9F2] font-bold hover:bg-[#AE4E2F] whitespace-nowrap shrink-0"
                    >
                      Ejecutar prueba de escalabilidad
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        cancelScalingRef.current = true;
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-md border border-[#C65D3B] text-[#C65D3B] font-bold whitespace-nowrap shrink-0"
                    >
                      Cancelar ({scalabilityProgress}%)
                    </button>
                  )}
                </div>
              </div>

              {isScaling && (
                <div className="w-full bg-[#E8DEC8] rounded-full h-3 overflow-hidden" aria-label="Progreso de la prueba">
                  <div className="bg-[#2F5D46] h-full transition-all" style={{ width: `${scalabilityProgress}%` }} />
                </div>
              )}

              {scalabilityData.length > 0 ? (
                <ScalabilityChartSVG data={scalabilityData} useLogScale={useLogScale} />
              ) : (
                <div className="border border-dashed border-[#D9CDB4] rounded-md p-8 text-center text-[#46524B]">
                  Presiona "Ejecutar prueba de escalabilidad" para medir en tiempo real el crecimiento factorial frente
                  al exponencial y polinomial.
                </div>
              )}
            </div>
          </section>
        )}

        {/* PANTALLA 4: ¿POR QUÉ ES DIFÍCIL? (EDUCATIVA) */}
        {activeTab === 'educativo' && (
          <section aria-labelledby="sec-edu-title" className="space-y-6">
            <div>
              <h2 id="sec-edu-title" className="text-2xl font-bold">
                ¿Por qué optimizar rutas se vuelve tan difícil?
              </h2>
              <p className="text-[#46524B]">
                Explicación de computabilidad y complejidad aplicada al transporte rural de Penonomé.
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] p-5 space-y-2">
                <h3 className="text-xl font-bold text-[#2F5D46]">El Problema del Viajante (TSP) en Coclé</h3>
                <p>
                  Un bus comunitario debe salir de una parada (por ejemplo, la Terminal de Penonomé o el CRU de Coclé en
                  Llano Marín), recoger pasajeros en <em>n</em> comunidades distintas y regresar al origen recorriendo la
                  menor distancia total.
                </p>
                <p className="text-sm text-[#46524B]">
                  Como las carreteras son de doble vía, invertir el sentido de una ruta cuesta lo mismo; por eso existen
                  exactamente <strong>(n − 1)! / 2</strong> rutas circulares distintas.
                </p>
              </div>

              <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] p-5 space-y-2">
                <h3 className="text-xl font-bold text-[#C65D3B]">Decidible, pero Intratable (NP-difícil)</h3>
                <p>
                  <strong>¿Es indecidible? No.</strong> El TSP es <strong>decidible</strong>: para cualquier mapa finito
                  existe un algoritmo (fuerza bruta) que siempre termina en pasos finitos y entrega la respuesta exacta.
                </p>
                <p className="text-sm text-[#46524B]">
                  Sin embargo, la versión de optimización es <strong>NP-difícil</strong> y su versión de decisión es{' '}
                  <strong>NP-completa</strong> (por reducción desde el Ciclo Hamiltoniano). Bajo la hipótesis P ≠ NP, no
                  existe un algoritmo exacto rápido (polinomial) para <em>n</em> grande: el problema es{' '}
                  <strong>intratable</strong> y se resuelve con heurísticas.
                </p>
              </div>
            </div>

            <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] p-5 space-y-4">
              <h3 className="text-xl font-bold">Calculadora interactiva: explosión combinatoria</h3>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <label htmlFor="slider-n" className="font-semibold shrink-0">
                  Número de paradas (n): <span className="text-xl text-[#C65D3B] tabular-nums">{calcN}</span>
                </label>
                <input
                  id="slider-n"
                  type="range"
                  min="3"
                  max="40"
                  value={calcN}
                  onChange={(e) => setCalcN(Number(e.target.value))}
                  className="w-full accent-[#C65D3B] h-3 cursor-pointer"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="border border-[#D9CDB4] rounded-md bg-[#F7F1E5] p-4">
                  <div className="text-sm text-[#46524B]">Rutas circulares únicas ((n − 1)! / 2)</div>
                  <div className="text-2xl font-bold text-[#1F2A24] tabular-nums mt-1">
                    {formatBigIntReadable(eduRoutesBig)}
                  </div>
                </div>
                <div className="border border-[#D9CDB4] rounded-md bg-[#F7F1E5] p-4">
                  <div className="text-sm text-[#46524B]">Tiempo estimado probando 10⁹ rutas por segundo</div>
                  <div className="text-2xl font-bold text-[#C65D3B] mt-1">{eduTimeText}</div>
                </div>
              </div>
            </div>

            <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D9CDB4] bg-[#F7F1E5] text-sm">
                    <th className="p-3.5 font-bold">Algoritmo</th>
                    <th className="p-3.5 font-bold">Complejidad Temporal</th>
                    <th className="p-3.5 font-bold">Complejidad Espacial</th>
                    <th className="p-3.5 font-bold">Garantía de solución</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D9CDB4] text-sm sm:text-base">
                  <tr>
                    <td className="p-3.5 font-bold">Fuerza Bruta</td>
                    <td className="p-3.5 font-mono-code">O(n!)</td>
                    <td className="p-3.5 font-mono-code">O(n)</td>
                    <td className="p-3.5">Exacto (solo práctico hasta n ≤ 10)</td>
                  </tr>
                  <tr>
                    <td className="p-3.5 font-bold">Held-Karp (Prog. Dinámica)</td>
                    <td className="p-3.5 font-mono-code">O(n² · 2ⁿ)</td>
                    <td className="p-3.5 font-mono-code">O(n · 2ⁿ)</td>
                    <td className="p-3.5">Exacto (práctico hasta n ≤ 15 en navegador)</td>
                  </tr>
                  <tr>
                    <td className="p-3.5 font-bold">Vecino Más Cercano</td>
                    <td className="p-3.5 font-mono-code">O(n²)</td>
                    <td className="p-3.5 font-mono-code">O(n)</td>
                    <td className="p-3.5">Aproximado (muy rápido, puede tener desvíos)</td>
                  </tr>
                  <tr>
                    <td className="p-3.5 font-bold">Mejora local 2-opt</td>
                    <td className="p-3.5 font-mono-code">O(n²) por pasada</td>
                    <td className="p-3.5 font-mono-code">O(n)</td>
                    <td className="p-3.5">Óptimo local (muy cercano al óptimo real)</td>
                  </tr>
                  <tr>
                    <td className="p-3.5 font-bold">Dijkstra (camino mínimo)</td>
                    <td className="p-3.5 font-mono-code">O((V + E) log V)</td>
                    <td className="p-3.5 font-mono-code">O(V + E)</td>
                    <td className="p-3.5">Exacto entre pares de paradas</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] p-5">
                <h3 className="text-lg font-bold text-[#2F5D46] mb-2">Cuándo usar un método exacto</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-sm">
                  <li>
                    Cuando la ruta comunitaria tiene <strong>15 paradas o menos</strong> (como la mayoría de las rutas
                    locales en Penonomé).
                  </li>
                  <li>
                    Cuando cada kilómetro ahorrado impacta directamente el costo fijo diario de combustible y se exige
                    certeza matemática.
                  </li>
                  <li>
                    Con <strong>Held-Karp</strong>, logras el mismo óptimo que la fuerza bruta sin esperar siglos.
                  </li>
                </ul>
              </div>

              <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] p-5">
                <h3 className="text-lg font-bold text-[#3E7C8C] mb-2">Cuándo usar una heurística aproximada</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-sm">
                  <li>
                    Cuando el servicio supera las <strong>20 paradas</strong> (por ejemplo, entrega puerta a puerta o
                    rutas distritales extensas).
                  </li>
                  <li>Cuando se necesita recalcular la ruta en segundos desde un celular por cierres de vía o lluvias.</li>
                  <li>
                    <strong>Vecino Más Cercano + 2-opt</strong> entrega rutas excelentes en menos de 1 milisegundo.
                  </li>
                </ul>
              </div>
            </div>
          </section>
        )}

        {/* PANTALLA 5: RESULTADOS E INFORME / HOJA DE RUTA */}
        {activeTab === 'informe' && (
          <section aria-labelledby="sec-rep-title" className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="sec-rep-title" className="text-2xl font-bold">
                  Resultados y hoja de ruta del conductor
                </h2>
                <p className="text-[#46524B]">
                  Exporta los datos del recorrido actual o imprime una hoja clara para llevar en el vehículo.
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={!routeResult.ok}
                  onClick={handleExportCSV}
                  className="min-h-[44px] px-4 py-2 rounded-md border border-[#2F5D46] text-[#2F5D46] bg-[#FCF9F2] font-semibold inline-flex items-center gap-2 hover:bg-[#F7F1E5] disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Exportar a CSV</span>
                </button>

                <button
                  type="button"
                  disabled={!routeResult.ok}
                  onClick={() => window.print()}
                  className="min-h-[44px] px-5 py-2 rounded-md bg-[#C65D3B] text-[#FCF9F2] font-bold inline-flex items-center gap-2 hover:bg-[#AE4E2F] disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Printer className="w-4 h-4" aria-hidden="true" />
                  <span>Imprimir hoja de ruta</span>
                </button>
              </div>
            </div>

            {!routeResult.ok ? (
              <div className="border border-[#C65D3B] bg-[#FCF9F2] rounded-lg p-5">{routeResult.error}</div>
            ) : (
              <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] p-6 space-y-5">
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-4 border-b border-[#D9CDB4]">
                  <div>
                    <div className="text-xs text-[#46524B] font-bold">Comunidad / Ruta</div>
                    <div className="font-bold text-lg">{scenarioName}</div>
                  </div>
                  <div>
                    <div className="text-xs text-[#46524B] font-bold">Punto de salida</div>
                    <div className="font-bold text-lg">{stops.find((s) => s.id === originId)?.name}</div>
                  </div>
                  <div>
                    <div className="text-xs text-[#46524B] font-bold">Método empleado</div>
                    <div className="font-bold text-lg">{routeResult.algoName}</div>
                  </div>
                  <div>
                    <div className="text-xs text-[#46524B] font-bold">Distancia total</div>
                    <div className="font-bold text-2xl text-[#C65D3B] tabular-nums">
                      {routeResult.totalDistance.toFixed(1)} km
                    </div>
                  </div>
                </div>

                <h3 className="text-lg font-bold">Itinerario detallado por tramo</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#D9CDB4] bg-[#F7F1E5] text-sm">
                        <th className="p-3 font-bold">Orden</th>
                        <th className="p-3 font-bold">Sale de</th>
                        <th className="p-3 font-bold">Llega a</th>
                        <th className="p-3 font-bold">Tipo</th>
                        <th className="p-3 font-bold text-right">Distancia</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D9CDB4] text-sm sm:text-base">
                      {routeResult.segments.map((seg, idx) => (
                        <tr key={idx}>
                          <td className="p-3 font-bold tabular-nums">{idx + 1}</td>
                          <td className="p-3">{stops[seg.fromIdx]?.name}</td>
                          <td className="p-3 font-semibold">{stops[seg.toIdx]?.name}</td>
                          <td className="p-3 text-sm text-[#46524B]">
                            {seg.isReturn
                              ? 'Regreso al origen'
                              : seg.isTransit
                              ? 'Tránsito por carretera'
                              : 'Recogida de pasajeros'}
                          </td>
                          <td className="p-3 text-right font-bold tabular-nums">{seg.km.toFixed(1)} km</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Versión imprimible limpia para el conductor (@media print) */}
      {routeResult.ok && (
        <section className="print-only p-6">
          <div className="border-b-2 border-black pb-3 mb-4 flex justify-between items-end">
            <div>
              <h1 className="text-2xl font-bold">RutaComún · Hoja de Ruta para el Conductor</h1>
              <p className="text-sm">Transporte comunitario · Penonomé, Coclé</p>
            </div>
            <div className="text-right text-sm">
              <div>Fecha: {todayStr}</div>
              <div>Método: {routeResult.algoName}</div>
            </div>
          </div>

          <div className="mb-4 text-sm grid grid-cols-3 gap-4 border border-black p-3">
            <div>
              <strong>Ruta:</strong> {scenarioName}
            </div>
            <div>
              <strong>Salida:</strong> {stops.find((s) => s.id === originId)?.name}
            </div>
            <div>
              <strong>Distancia total:</strong> {routeResult.totalDistance.toFixed(1)} km
            </div>
          </div>

          <table className="w-full text-left border-collapse border border-black text-sm">
            <thead>
              <tr className="border-b border-black">
                <th className="p-2 border-r border-black">Listo</th>
                <th className="p-2 border-r border-black">Tramo</th>
                <th className="p-2 border-r border-black">Desde</th>
                <th className="p-2 border-r border-black">Hasta</th>
                <th className="p-2 border-r border-black">Observación</th>
                <th className="p-2 text-right">Km</th>
              </tr>
            </thead>
            <tbody>
              {routeResult.segments.map((seg, idx) => (
                <tr key={idx} className="border-b border-black">
                  <td className="p-2 border-r border-black text-center">[ ]</td>
                  <td className="p-2 border-r border-black tabular-nums">{idx + 1}</td>
                  <td className="p-2 border-r border-black">{stops[seg.fromIdx]?.name}</td>
                  <td className="p-2 border-r border-black font-bold">{stops[seg.toIdx]?.name}</td>
                  <td className="p-2 border-r border-black">
                    {seg.isReturn
                      ? 'Regreso al punto de inicio'
                      : seg.isTransit
                      ? 'Paso de tránsito'
                      : 'Parada de recogida'}
                  </td>
                  <td className="p-2 text-right tabular-nums">{seg.km.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="mt-6 text-xs">
            Generado por RutaComún · Universidad de Panamá · CRU de Coclé · Computabilidad y Complejidad de Algoritmos.
          </p>
        </section>
      )}

      {/* Pie de página */}
      <footer className="no-print border-t border-[#D9CDB4] bg-[#FCF9F2] mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 text-sm text-[#46524B] flex flex-wrap justify-between gap-2">
          <span>Universidad de Panamá · CRU de Coclé · Computabilidad y Complejidad de Algoritmos</span>
          <span>Proyecto de extensión comunitaria · Penonomé</span>
        </div>
      </footer>

      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
    </div>
  );
}
