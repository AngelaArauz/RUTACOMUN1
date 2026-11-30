import React, { useMemo, useRef, useState } from 'react';
import { edgeKey } from '../data/penonomeScenarios';
import type { MapEditMode, RoadEdge, RouteSegment, Stop } from '../types/routing';

interface CommunityMapSVGProps {
  stops: Stop[];
  edges: RoadEdge[];
  routeSegments?: RouteSegment[];
  visibleSegmentsCount?: number;
  originStopId?: string | null;
  activeStopIdx?: number | null;
  interactiveMode?: MapEditMode;
  selectedStopId?: string | null;
  pendingRoadStartId?: string | null;
  selectedEdgeKey?: string | null;
  onMapClick?: (x: number, y: number) => void;
  onStopClick?: (stop: Stop) => void;
  onStopDrag?: (stopId: string, x: number, y: number) => void;
  onEdgeClick?: (idA: string, idB: string) => void;
  showRiverGuide?: boolean;
  ariaSummary?: string;
}

export function CommunityMapSVG({
  stops,
  edges,
  routeSegments = [],
  visibleSegmentsCount = 0,
  originStopId = null,
  activeStopIdx = null,
  interactiveMode = 'view',
  selectedStopId = null,
  pendingRoadStartId = null,
  selectedEdgeKey = null,
  onMapClick,
  onStopClick,
  onStopDrag,
  onEdgeClick,
  showRiverGuide = true,
  ariaSummary = 'Mapa esquemático de paradas comunitarias en Penonomé',
}: CommunityMapSVGProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragMovedRef = useRef(false);

  const getSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 400, y: 250 };
    const rect = svg.getBoundingClientRect();
    const x = Math.max(42, Math.min(758, ((clientX - rect.left) / rect.width) * 800));
    const y = Math.max(40, Math.min(460, ((clientY - rect.top) / rect.height) * 500));
    return { x: Math.round(x), y: Math.round(y) };
  };

  const stopMap = useMemo(() => {
    const m = new Map<string, Stop & { idx: number }>();
    stops.forEach((s, idx) => m.set(s.id, { ...s, idx }));
    return m;
  }, [stops]);

  const activeSet = useMemo(() => {
    const s = new Set<string>();
    edges.forEach((e) => s.add(edgeKey(e.a, e.b)));
    return s;
  }, [edges]);

  const stopOrderBadge = useMemo(() => {
    const badges = new Map<string, string>();
    if (originStopId) badges.set(originStopId, 'Inicio');
    const slice = routeSegments.slice(0, visibleSegmentsCount);
    slice.forEach((seg) => {
      if (seg.pickupOrder && stops[seg.toIdx]) {
        badges.set(stops[seg.toIdx].id, String(seg.pickupOrder));
      }
    });
    return badges;
  }, [routeSegments, visibleSegmentsCount, originStopId, stops]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingId || interactiveMode !== 'move') return;
    dragMovedRef.current = true;
    const coords = getSvgCoords(e.clientX, e.clientY);
    onStopDrag?.(draggingId, coords.x, coords.y);
  };

  const handlePointerUp = () => {
    if (draggingId) {
      setDraggingId(null);
    }
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (interactiveMode === 'add' && onMapClick) {
      const target = e.target as Element;
      if (e.target === svgRef.current || target.getAttribute('data-canvas-bg') === 'true') {
        const coords = getSvgCoords(e.clientX, e.clientY);
        onMapClick(coords.x, coords.y);
      }
    }
  };

  const visibleSegments = routeSegments.slice(0, visibleSegmentsCount);

  return (
    <div className="relative border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] overflow-hidden">
      <svg
        ref={svgRef}
        viewBox="0 0 800 500"
        role="img"
        aria-label={ariaSummary}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onClick={handleSvgClick}
        className={`w-full h-auto block select-none ${
          interactiveMode === 'add' ? 'cursor-crosshair' : 'cursor-default'
        }`}
      >
        <defs>
          <pattern id="paperGrid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#EAE1CE" strokeWidth="0.9" />
          </pattern>

          <marker
            id="arrowTerracotta"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6.5"
            markerHeight="6.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#C65D3B" />
          </marker>
        </defs>

        <rect width="800" height="500" fill="#F9F4E9" data-canvas-bg="true" />
        <rect width="800" height="500" fill="url(#paperGrid)" data-canvas-bg="true" />

        {showRiverGuide && (
          <g pointerEvents="none" opacity="0.45">
            <path
              d="M 330 15 Q 250 115 215 185 T 145 360 T 65 485"
              fill="none"
              stroke="#9EC0C8"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <text x="150" y="340" fontSize="11" fill="#3E7C8C" fontWeight="600" transform="rotate(-55 150 340)">
              Río Zaratí
            </text>
            <path
              d="M 30 345 Q 290 305 510 280 T 780 250"
              fill="none"
              stroke="#DFD2B9"
              strokeWidth="11"
              strokeDasharray="10 6"
            />
            <text x="530" y="299" fontSize="10.5" fill="#746953" fontWeight="600">
              Eje Vía Interamericana
            </text>
          </g>
        )}

        {interactiveMode === 'road' &&
          stops.map((sA, i) =>
            stops.slice(i + 1).map((sB) => {
              const k = edgeKey(sA.id, sB.id);
              if (activeSet.has(k)) return null;
              return (
                <line
                  key={`off_${k}`}
                  x1={sA.x}
                  y1={sA.y}
                  x2={sB.x}
                  y2={sB.y}
                  stroke="#D7CCB4"
                  strokeWidth="1.5"
                  strokeDasharray="4 5"
                  className="cursor-pointer hover:stroke-[#3E7C8C]"
                  onClick={() => onEdgeClick?.(sA.id, sB.id)}
                />
              );
            })
          )}

        {edges.map((e) => {
          const sA = stopMap.get(e.a);
          const sB = stopMap.get(e.b);
          if (!sA || !sB) return null;
          const k = edgeKey(e.a, e.b);
          const isSelected = selectedEdgeKey === k;
          const mx = (sA.x + sB.x) / 2;
          const my = (sA.y + sB.y) / 2;

          return (
            <g
              key={k}
              className={onEdgeClick ? 'cursor-pointer' : ''}
              onClick={() => onEdgeClick?.(e.a, e.b)}
            >
              <line x1={sA.x} y1={sA.y} x2={sB.x} y2={sB.y} stroke="transparent" strokeWidth="14" />
              <line
                x1={sA.x}
                y1={sA.y}
                x2={sB.x}
                y2={sB.y}
                stroke={isSelected ? '#3E7C8C' : '#C9BCA0'}
                strokeWidth={isSelected ? 7 : 5.5}
                strokeLinecap="round"
              />
              <rect
                x={mx - 19}
                y={my - 9}
                width="38"
                height="18"
                rx="4"
                fill="#FCF9F2"
                stroke={isSelected ? '#3E7C8C' : '#D9CDB4'}
                strokeWidth="1"
              />
              <text
                x={mx}
                y={my + 3.5}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="600"
                fill="#46524B"
                className="tabular-nums"
              >
                {e.distance.toFixed(1)}
              </text>
            </g>
          );
        })}

        {visibleSegments.map((seg, idx) => {
          const sA = stops[seg.fromIdx];
          const sB = stops[seg.toIdx];
          if (!sA || !sB) return null;

          const dx = sB.x - sA.x;
          const dy = sB.y - sA.y;
          const len = Math.hypot(dx, dy) || 1;
          const offsetStart = 15 / len;
          const offsetEnd = 19 / len;
          const x1 = sA.x + dx * offsetStart;
          const y1 = sA.y + dy * offsetStart;
          const x2 = sB.x - dx * offsetEnd;
          const y2 = sB.y - dy * offsetEnd;
          const isLatest = idx === visibleSegments.length - 1;

          return (
            <g key={`route_${idx}`} pointerEvents="none">
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={seg.isReturn ? '#3E7C8C' : '#C65D3B'}
                strokeWidth={isLatest ? 4.5 : 3.4}
                strokeDasharray={seg.isReturn ? '7 4' : seg.isTransit ? '3 3' : undefined}
                markerEnd="url(#arrowTerracotta)"
              />
            </g>
          );
        })}

        {stops.map((stop, idx) => {
          const isOrigin = stop.id === originStopId;
          const isSelected = stop.id === selectedStopId || stop.id === pendingRoadStartId;
          const isActiveStep = activeStopIdx === idx;
          const badge = stopOrderBadge.get(stop.id);

          let fill = '#2F5D46';
          if (isOrigin) fill = '#C65D3B';
          if (isActiveStep) fill = '#E3A72F';

          return (
            <g
              key={stop.id}
              transform={`translate(${stop.x}, ${stop.y})`}
              className={
                interactiveMode === 'move'
                  ? 'cursor-grab active:cursor-grabbing'
                  : interactiveMode === 'road' || interactiveMode === 'view'
                  ? 'cursor-pointer'
                  : ''
              }
              onPointerDown={(e) => {
                if (interactiveMode === 'move') {
                  e.stopPropagation();
                  dragMovedRef.current = false;
                  setDraggingId(stop.id);
                }
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (!dragMovedRef.current && onStopClick) {
                  onStopClick(stop);
                }
              }}
            >
              {(isSelected || isActiveStep) && (
                <circle
                  r="19"
                  fill="none"
                  stroke={isActiveStep ? '#C65D3B' : '#E3A72F'}
                  strokeWidth="3"
                />
              )}

              <circle r="13.5" fill={fill} stroke="#FCF9F2" strokeWidth="2.5" />

              <text
                y="4"
                textAnchor="middle"
                fontSize={badge === 'Inicio' ? '9' : '11'}
                fontWeight="700"
                fill={isActiveStep ? '#1F2A24' : '#FCF9F2'}
              >
                {badge && badge !== 'Inicio' ? badge : idx + 1}
              </text>

              <g transform="translate(0, 24)">
                <rect
                  x={-(stop.name.length * 3.4 + 8)}
                  y="-10"
                  width={stop.name.length * 6.8 + 16}
                  height="19"
                  rx="4"
                  fill="#FCF9F2"
                  fillOpacity="0.95"
                  stroke={isOrigin ? '#C65D3B' : '#D9CDB4'}
                  strokeWidth="1"
                />
                <text
                  y="3"
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight={isOrigin || isActiveStep ? '700' : '600'}
                  fill="#1F2A24"
                >
                  {stop.name}
                </text>
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
