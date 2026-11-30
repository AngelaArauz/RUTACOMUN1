import type { AlgoId, AlgoMetadata, RoadEdge, Scenario, ScenarioId, Stop } from '../types/routing';

export const KM_PER_PX = 0.016; // Escala aproximada del plano comunitario

export function calcGeoDistKm(a: Pick<Stop, 'x' | 'y'>, b: Pick<Stop, 'x' | 'y'>): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const km = Math.sqrt(dx * dx + dy * dy) * KM_PER_PX;
  return Math.max(0.3, Math.round(km * 10) / 10);
}

export function edgeKey(idA: string | number, idB: string | number): string {
  const sA = String(idA);
  const sB = String(idB);
  return sA < sB ? `${sA}__${sB}` : `${sB}__${sA}`;
}

export const PENONOME_SCENARIOS: Record<ScenarioId, Scenario> = {
  urbano: {
    id: 'urbano',
    nombre: 'Penonomé Urbano y Llano Marín',
    descripcion:
      'Red vial entre el centro de Penonomé, Chigoré, Balneario Las Mendozas, el eje de la Vía Interamericana hacia Llano Marín (CRU de Coclé) y El Coco. Varias paradas no tienen calle directa entre sí.',
    stops: [
      { id: 's0', name: 'Terminal de Transporte', x: 290, y: 295 },
      { id: 's1', name: 'Parque 8 de Diciembre', x: 245, y: 220 },
      { id: 's2', name: 'Barrio San Antonio', x: 125, y: 255 },
      { id: 's3', name: 'Chigoré', x: 325, y: 155 },
      { id: 's4', name: 'Balneario Las Mendozas', x: 295, y: 65 },
      { id: 's5', name: 'El Prado', x: 465, y: 275 },
      { id: 's6', name: 'Llano Marín (CRU Coclé)', x: 650, y: 260 },
      { id: 's7', name: 'El Coco', x: 585, y: 405 },
    ],
    edges: [
      { a: 's0', b: 's1', distance: 1.3, manual: true },
      { a: 's0', b: 's2', distance: 2.4, manual: true },
      { a: 's0', b: 's5', distance: 2.8, manual: true },
      { a: 's0', b: 's7', distance: 4.9, manual: true },
      { a: 's1', b: 's2', distance: 1.9, manual: true },
      { a: 's1', b: 's3', distance: 1.6, manual: true },
      { a: 's1', b: 's4', distance: 3.1, manual: true },
      { a: 's1', b: 's5', distance: 3.5, manual: true },
      { a: 's3', b: 's4', distance: 2.1, manual: true },
      { a: 's3', b: 's5', distance: 2.9, manual: true },
      { a: 's5', b: 's6', distance: 3.0, manual: true },
      { a: 's5', b: 's7', distance: 3.0, manual: true },
      { a: 's6', b: 's7', distance: 2.6, manual: true },
    ],
  },
  rural: {
    id: 'rural',
    nombre: 'Comunidades Rurales de Penonomé',
    descripcion:
      'Corredor hacia el norte y suroeste rural de Penonomé: Cañaveral, Las Lomas, Churuquita Chiquita, La Negrita, Pajonal, Chiguirí Arriba y Toabré, modelado con ramales montañosos reales.',
    stops: [
      { id: 'r0', name: 'Terminal de Penonomé', x: 365, y: 420 },
      { id: 'r1', name: 'Cañaveral', x: 145, y: 425 },
      { id: 'r2', name: 'Las Lomas', x: 330, y: 315 },
      { id: 'r3', name: 'Churuquita Chiquita', x: 205, y: 215 },
      { id: 'r4', name: 'La Negrita', x: 465, y: 255 },
      { id: 'r5', name: 'Pajonal', x: 615, y: 185 },
      { id: 'r6', name: 'Chiguirí Arriba', x: 525, y: 75 },
      { id: 'r7', name: 'Toabré', x: 255, y: 85 },
    ],
    edges: [
      { a: 'r0', b: 'r1', distance: 3.6, manual: true },
      { a: 'r0', b: 'r2', distance: 2.1, manual: true },
      { a: 'r1', b: 'r3', distance: 4.1, manual: true },
      { a: 'r2', b: 'r3', distance: 2.7, manual: true },
      { a: 'r2', b: 'r4', distance: 2.5, manual: true },
      { a: 'r3', b: 'r7', distance: 2.8, manual: true },
      { a: 'r4', b: 'r5', distance: 2.9, manual: true },
      { a: 'r4', b: 'r6', distance: 3.4, manual: true },
      { a: 'r5', b: 'r6', distance: 2.4, manual: true },
      { a: 'r6', b: 'r7', distance: 4.5, manual: true },
    ],
  },
};

export function generateRandomCommunity(count: number, sparse: boolean): { stops: Stop[]; edges: RoadEdge[] } {
  const namesPool = [
    'Cruce Principal',
    'Escuela Rural',
    'Centro de Salud',
    'Capilla',
    'Cancha Comunal',
    'Tienda El Progreso',
    'Quebrada Honda',
    'Mirador',
    'Llano Grande',
    'La Pintada Sur',
    'El Tambo',
    'Río Grande',
    'Sabana Larga',
    'Cerro Centenario',
    'Paso Real',
  ];

  const stops: Stop[] = [];
  for (let i = 0; i < count; i++) {
    let x = 400;
    let y = 250;
    let tries = 0;
    do {
      x = Math.round(70 + Math.random() * 660);
      y = Math.round(55 + Math.random() * 390);
      tries++;
    } while (tries < 40 && stops.some((s) => Math.hypot(s.x - x, s.y - y) < 75));

    stops.push({
      id: `rand_${Date.now()}_${i}`,
      name: namesPool[i] || `Parada ${i + 1}`,
      x,
      y,
    });
  }

  const edges: RoadEdge[] = [];
  const seen = new Set<string>();
  const addEdge = (i: number, j: number) => {
    if (i === j) return;
    const k = edgeKey(stops[i].id, stops[j].id);
    if (seen.has(k)) return;
    seen.add(k);
    edges.push({
      a: stops[i].id,
      b: stops[j].id,
      distance: calcGeoDistKm(stops[i], stops[j]),
      manual: false,
    });
  };

  if (!sparse) {
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        addEdge(i, j);
      }
    }
  } else {
    // Primero asegurar conectividad con un árbol generador mínimo simple (Prim)
    const inTree = new Set<number>([0]);
    while (inTree.size < count) {
      let bestU = -1;
      let bestV = -1;
      let bestD = Infinity;
      for (const u of inTree) {
        for (let v = 0; v < count; v++) {
          if (inTree.has(v)) continue;
          const d = calcGeoDistKm(stops[u], stops[v]);
          if (d < bestD) {
            bestD = d;
            bestU = u;
            bestV = v;
          }
        }
      }
      if (bestV !== -1) {
        inTree.add(bestV);
        addEdge(bestU, bestV);
      } else {
        break;
      }
    }

    // Luego agregar algunas carreteras adicionales a los vecinos cercanos
    for (let i = 0; i < count; i++) {
      const sorted = stops
        .map((s, idx) => ({ idx, d: calcGeoDistKm(stops[i], s) }))
        .filter((item) => item.idx !== i)
        .sort((a, b) => a.d - b.d);
      const extra = Math.min(2, sorted.length);
      for (let k = 0; k < extra; k++) {
        if (Math.random() < 0.7 || k === 0) {
          addEdge(i, sorted[k].idx);
        }
      }
    }
  }

  return { stops, edges };
}

export const ALGO_INFO: Record<AlgoId, AlgoMetadata> = {
  bruteforce: {
    id: 'bruteforce',
    nombre: 'Fuerza Bruta',
    resumen: 'Prueba absolutamente todas las rutas posibles sin repetir paradas y se queda con la más corta.',
    complejidadTiempo: 'O(n!)',
    complejidadEspacio: 'O(n)',
    maxParadas: 10,
    pseudocodigo: [
      '1. Fijar parada de origen v₀ y poner mejorCosto ← ∞',
      '2. Generar cada permutación única π de las demás paradas',
      '3.   Calcular costo(π) sumando cada tramo D[πᵢ][πᵢ₊₁] + retorno',
      '4.   Si costo(π) < mejorCosto entonces:',
      '5.     mejorCosto ← costo(π); mejorRuta ← π',
      '6. Devolver mejorRuta y mejorCosto',
    ],
  },
  heldkarp: {
    id: 'heldkarp',
    nombre: 'Held-Karp (Prog. Dinámica)',
    resumen: 'Guarda el mejor camino para cada subconjunto de paradas visitadas evitando repetir cálculos ya hechos.',
    complejidadTiempo: 'O(n² · 2ⁿ)',
    complejidadEspacio: 'O(n · 2ⁿ)',
    maxParadas: 15,
    pseudocodigo: [
      '1. Inicializar dp[mask][u] ← ∞; dp[1 << 0][0] ← 0',
      '2. Para cada subconjunto mask que incluye al origen:',
      '3.   Para cada parada u ∈ mask y cada parada v ∉ mask:',
      '4.     nuevoCosto ← dp[mask][u] + D[u][v]',
      '5.     Si nuevoCosto < dp[mask | (1<<v)][v] entonces actualizar dp',
      '6. Elegir min sobre u de (dp[todas][u] + D[u][0]) y reconstruir ruta',
    ],
  },
  nearest: {
    id: 'nearest',
    nombre: 'Vecino Más Cercano',
    resumen: 'Este método va siempre desde la parada actual hacia la parada más cercana que aún no ha visitado.',
    complejidadTiempo: 'O(n²)',
    complejidadEspacio: 'O(n)',
    maxParadas: Infinity,
    pseudocodigo: [
      '1. Iniciar ruta ← [origen], visitados ← {origen}, actual ← origen',
      '2. Mientras queden paradas sin visitar:',
      '3.   Buscar parada v ∉ visitados con menor distancia D[actual][v]',
      '4.   Agregar v a ruta y marcar v en visitados',
      '5.   Actualizar actual ← v',
      '6. Regresar desde actual hasta origen para cerrar el recorrido',
    ],
  },
  twoopt: {
    id: 'twoopt',
    nombre: 'Vecino Más Cercano + 2-opt',
    resumen: 'Arma una ruta rápida inicial y luego busca pares de tramos cruzados para invertirlos y acortar distancia.',
    complejidadTiempo: 'O(n²) por pasada',
    complejidadEspacio: 'O(n)',
    maxParadas: Infinity,
    pseudocodigo: [
      '1. Construir ruta inicial con Vecino Más Cercano',
      '2. Repetir mientras exista alguna mejora:',
      '3.   Para cada par de tramos no adyacentes (a, b) y (c, d):',
      '4.     Si D[a][c] + D[b][d] < D[a][b] + D[c][d] entonces:',
      '5.       Invertir el subsegmento entre b y c',
      '6.       Marcar mejora encontrada',
      '7. Devolver la ruta mejorada (óptimo local)',
    ],
  },
  dijkstra: {
    id: 'dijkstra',
    nombre: 'Dijkstra (Punto a Punto)',
    resumen: 'Explora primero los caminos acumulados más cortos desde el origen hasta alcanzar el destino deseado.',
    complejidadTiempo: 'O((V + E) log V)',
    complejidadEspacio: 'O(V + E)',
    maxParadas: Infinity,
    pseudocodigo: [
      '1. Inicializar dist[v] ← ∞ para todo v; dist[origen] ← 0',
      '2. Insertar (0, origen) en la cola de prioridad',
      '3. Mientras la cola no esté vacía:',
      '4.   Extraer nodo u con menor distancia acumulada',
      '5.   Para cada vecino v conectado por carretera con u:',
      '6.     Si dist[u] + peso(u,v) < dist[v], actualizar dist[v] y previo[v]',
      '7. Reconstruir el camino mínimo siguiendo previo desde destino',
    ],
  },
};
