import { useMemo } from 'react';
import type { ScalabilityPoint, TspAlgoId } from '../types/routing';

interface ScalabilityChartSVGProps {
  data: ScalabilityPoint[];
  useLogScale: boolean;
}

const SERIES: Array<{ key: TspAlgoId; name: string; color: string; dash: string }> = [
  { key: 'bruteforce', name: 'Fuerza Bruta O(n!) (hasta n=10)', color: '#C65D3B', dash: '' },
  { key: 'heldkarp', name: 'Held-Karp O(n²·2ⁿ)', color: '#3E7C8C', dash: '6 3' },
  { key: 'twoopt', name: 'Vecino + 2-opt O(n²)', color: '#2F5D46', dash: '2 2' },
  { key: 'nearest', name: 'Vecino Más Cercano O(n²)', color: '#E3A72F', dash: '8 4 2 4' },
];

export function ScalabilityChartSVG({ data, useLogScale }: ScalabilityChartSVGProps) {
  const width = 760;
  const height = 340;
  const padL = 68;
  const padR = 24;
  const padT = 22;
  const padB = 46;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allVals = useMemo(() => {
    const vals: number[] = [];
    data.forEach((row) => {
      SERIES.forEach((s) => {
        const val = row[s.key];
        if (val !== null && val !== undefined) {
          vals.push(Math.max(0.001, val));
        }
      });
    });
    return vals;
  }, [data]);

  const minVal = useLogScale && allVals.length > 0 ? Math.min(0.001, ...allVals) : 0;
  const maxVal = allVals.length > 0 ? Math.max(1, ...allVals) : 1;

  const nMin = data.length > 0 ? data[0].n : 4;
  const nMax = data.length > 0 ? data[data.length - 1].n : 15;

  const xPos = (n: number) => padL + ((n - nMin) / Math.max(1, nMax - nMin)) * plotW;

  const yPos = (val: number) => {
    const clamped = Math.max(0.001, val);
    if (useLogScale) {
      const logMin = Math.log10(Math.max(0.001, minVal));
      const logMax = Math.log10(maxVal * 1.25);
      const t = (Math.log10(clamped) - logMin) / Math.max(0.1, logMax - logMin);
      return padT + plotH - t * plotH;
    }
    const t = clamped / (maxVal * 1.1);
    return padT + plotH - t * plotH;
  };

  const yTicks = useMemo(() => {
    if (useLogScale) {
      const logMin = Math.floor(Math.log10(Math.max(0.001, minVal)));
      const logMax = Math.ceil(Math.log10(maxVal * 1.2));
      const ticks: Array<{ val: number; y: number; label: string }> = [];
      for (let e = logMin; e <= logMax; e++) {
        const v = Math.pow(10, e);
        const y = yPos(v);
        if (y >= padT - 5 && y <= padT + plotH + 5) {
          ticks.push({ val: v, y, label: v < 1 ? v.toString() : v.toLocaleString('es-PA') });
        }
      }
      return ticks;
    }

    const ticks: Array<{ val: number; y: number; label: string }> = [];
    for (let i = 0; i <= 4; i++) {
      const v = (maxVal * 1.1 * i) / 4;
      ticks.push({ val: v, y: yPos(v), label: v.toFixed(1) });
    }
    return ticks;
  }, [useLogScale, minVal, maxVal]);

  return (
    <div className="border border-[#D9CDB4] rounded-lg bg-[#FCF9F2] p-4">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Gráfica de tiempo de ejecución en milisegundos versus número de paradas n"
        className="w-full h-auto"
      >
        {yTicks.map((t, idx) => (
          <g key={idx}>
            <line x1={padL} y1={t.y} x2={width - padR} y2={t.y} stroke="#E8DEC8" strokeWidth="1" />
            <text x={padL - 8} y={t.y + 4} textAnchor="end" fontSize="11" fill="#46524B" className="tabular-nums">
              {t.label}
            </text>
          </g>
        ))}

        <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#1F2A24" strokeWidth="1.5" />
        <line x1={padL} y1={padT + plotH} x2={width - padR} y2={padT + plotH} stroke="#1F2A24" strokeWidth="1.5" />

        {data.map((row) => (
          <g key={row.n}>
            <line
              x1={xPos(row.n)}
              y1={padT + plotH}
              x2={xPos(row.n)}
              y2={padT + plotH + 5}
              stroke="#1F2A24"
              strokeWidth="1.2"
            />
            <text
              x={xPos(row.n)}
              y={padT + plotH + 20}
              textAnchor="middle"
              fontSize="11.5"
              fill="#1F2A24"
              className="tabular-nums"
            >
              {row.n}
            </text>
          </g>
        ))}

        <text x={padL + plotW / 2} y={height - 6} textAnchor="middle" fontSize="12.5" fontWeight="600" fill="#1F2A24">
          Cantidad de paradas (n)
        </text>
        <text
          x="16"
          y={padT + plotH / 2}
          textAnchor="middle"
          fontSize="12"
          fontWeight="600"
          fill="#1F2A24"
          transform={`rotate(-90 16 ${padT + plotH / 2})`}
        >
          Tiempo (ms) {useLogScale ? '· escala log₁₀' : ''}
        </text>

        {SERIES.map((s) => {
          const pts = data
            .filter((r) => r[s.key] !== null && r[s.key] !== undefined)
            .map((r) => ({ x: xPos(r.n), y: yPos(r[s.key] as number), n: r.n, val: r[s.key] as number }));
          if (pts.length === 0) return null;
          const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
          return (
            <g key={s.key}>
              <path
                d={d}
                fill="none"
                stroke={s.color}
                strokeWidth="2.8"
                strokeDasharray={s.dash}
                strokeLinecap="round"
              />
              {pts.map((p) => (
                <circle key={p.n} cx={p.x} cy={p.y} r="3.8" fill={s.color} stroke="#FCF9F2" strokeWidth="1.2">
                  <title>{`${s.name} (n=${p.n}): ${p.val.toFixed(3)} ms`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap gap-4 mt-3 pt-3 border-t border-[#D9CDB4] text-sm">
        {SERIES.map((s) => (
          <div key={s.key} className="flex items-center gap-2">
            <svg width="26" height="8" aria-hidden="true">
              <line x1="0" y1="4" x2="26" y2="4" stroke={s.color} strokeWidth="3" strokeDasharray={s.dash} />
            </svg>
            <span>{s.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
