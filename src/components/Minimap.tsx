import React, { useMemo } from 'react';
import { HouseStatus, MinimapRacer } from '../game/types';

interface MinimapProps {
  trackPoints: Array<{ x: number; z: number }>;
  houses: HouseStatus[];
  racers: MinimapRacer[];
}

export const Minimap: React.FC<MinimapProps> = ({ trackPoints, houses, racers }) => {
  const { pathD, project } = useMemo(() => {
    if (trackPoints.length === 0) {
      return {
        pathD: '',
        project: (x: number, z: number) => ({ mx: x, my: z }),
      };
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (const p of trackPoints) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }

    const pad = 22;
    const width = maxX - minX || 1;
    const height = maxZ - minZ || 1;
    const scale = Math.min((156 - pad * 2) / width, (156 - pad * 2) / height);
    const offsetX = (156 - width * scale) / 2 - minX * scale;
    const offsetY = (156 - height * scale) / 2 - minZ * scale;

    const proj = (x: number, z: number) => ({
      mx: x * scale + offsetX,
      my: z * scale + offsetY,
    });

    const d =
      trackPoints
        .map((p, idx) => {
          const { mx, my } = proj(p.x, p.z);
          return `${idx === 0 ? 'M' : 'L'}${mx.toFixed(1)},${my.toFixed(1)}`;
        })
        .join(' ') + ' Z';

    return { pathD: d, project: proj };
  }, [trackPoints]);

  return (
    <div className="rounded-xl bg-[#091224]/88 border border-white/15 p-2 shadow-lg">
      <div className="flex items-center justify-between px-1 pb-1 text-[11px] font-medium text-slate-300">
        <span>Christmas Street</span>
        <span className="tabular-nums text-slate-400">1.5 km</span>
      </div>
      <svg width={156} height={156} viewBox="0 0 156 156" className="block">
        {/* Track Loop */}
        <path d={pathD} fill="none" stroke="#334155" strokeWidth="7" strokeLinejoin="round" />
        <path d={pathD} fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinejoin="round" strokeDasharray="4 4" />

        {/* 12 Houses */}
        {houses.map((h) => {
          const { mx, my } = project(h.worldX, h.worldZ);
          return (
            <rect
              key={h.id}
              x={mx - 3}
              y={my - 3}
              width={6}
              height={6}
              rx={1.5}
              fill={h.deliveredByPlayer ? '#22c55e' : '#fbbf24'}
              stroke="#091224"
              strokeWidth={1}
            />
          );
        })}

        {/* AI Santas */}
        {racers
          .filter((r) => !r.isPlayer)
          .map((r) => {
            const { mx, my } = project(r.x, r.z);
            return <circle key={r.id} cx={mx} cy={my} r={3.4} fill={r.color} stroke="#091224" strokeWidth={1} />;
          })}

        {/* Player Santa */}
        {racers
          .filter((r) => r.isPlayer)
          .map((r) => {
            const { mx, my } = project(r.x, r.z);
            const deg = (-r.heading * 180) / Math.PI + 180;
            return (
              <g key={r.id} transform={`translate(${mx.toFixed(1)}, ${my.toFixed(1)}) rotate(${deg.toFixed(1)})`}>
                <polygon points="0,-6.5 4.8,5.5 0,3 -4.8,5.5" fill="#ffffff" stroke="#ef4444" strokeWidth={1.6} />
              </g>
            );
          })}
      </svg>
    </div>
  );
};
