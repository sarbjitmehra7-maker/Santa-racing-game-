import React from 'react';
import { Gift, Play, RotateCcw, Trophy } from 'lucide-react';
import { HudSnapshot, SLEIGH_THEMES, SleighTheme } from '../game/types';

interface GameMenusProps {
  hud: HudSnapshot;
  selectedTheme: SleighTheme;
  onSelectTheme: (theme: SleighTheme) => void;
  onStartRace: () => void;
  onResume: () => void;
  onReturnToMenu: () => void;
}

function formatFinishTime(seconds: number | null): string {
  if (seconds === null) return '--:--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;
}

export const GameMenus: React.FC<GameMenusProps> = ({
  hud,
  selectedTheme,
  onSelectTheme,
  onStartRace,
  onResume,
  onReturnToMenu,
}) => {
  if (hud.phase === 'countdown') {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center">
        <div className="rounded-2xl bg-[#091224]/88 border border-amber-400/40 px-10 py-6 text-center shadow-2xl">
          <div className="text-xs font-semibold text-amber-300 tracking-wide">Christmas Street Loop · 1.5 km</div>
          <div className="font-display text-7xl font-bold text-white tabular-nums mt-1">
            {hud.countdownValue > 0 ? hud.countdownValue : 'GO'}
          </div>
          <div className="text-sm text-slate-300 mt-1">Deliver all 12 gifts & beat 7 rival Santas</div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'menu') {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex items-end sm:items-center justify-start p-5 sm:p-10">
        <div className="pointer-events-auto w-full max-w-[440px] rounded-2xl bg-[#091224]/92 border border-white/15 p-6 sm:p-7 shadow-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
            <span>Christmas Street Racing 2026</span>
            <span aria-hidden="true">·</span>
            <span>8 Santas</span>
            <span aria-hidden="true">·</span>
            <span>1.5 km Loop</span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight mt-2 leading-tight">
            Santa Rush
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed mt-2">
            Christmas morning arrives in 5 minutes. Drift your turbo sleigh-kart down a fully decorated snow street, launch gifts onto all 12 glowing porches, and beat 7 rival Santas to the finish arch.
          </p>

          <div className="mt-5">
            <div className="text-xs font-semibold text-slate-300 mb-2">Choose Sleigh-Kart</div>
            <div className="grid grid-cols-2 gap-2">
              {SLEIGH_THEMES.map((theme) => {
                const active = theme.id === selectedTheme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onSelectTheme(theme)}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-800 border-amber-400 text-white'
                        : 'bg-slate-900/70 border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/30"
                      style={{ backgroundColor: theme.bodyColor }}
                    />
                    <span className="truncate">{theme.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2 text-center rounded-xl bg-slate-900/80 border border-white/10 py-2.5 px-2 text-xs">
            <div>
              <div className="font-display text-base font-bold text-white tabular-nums">12</div>
              <div className="text-[11px] text-slate-400">Houses</div>
            </div>
            <div>
              <div className="font-display text-base font-bold text-white tabular-nums">5:00</div>
              <div className="text-[11px] text-slate-400">Time Limit</div>
            </div>
            <div>
              <div className="font-display text-base font-bold text-white tabular-nums">195</div>
              <div className="text-[11px] text-slate-400">Max km/h</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartRace}
            className="mt-5 w-full flex items-center justify-center gap-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold py-3.5 px-5 text-sm shadow-lg transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start Race</span>
          </button>
        </div>
      </div>
    );
  }

  if (hud.phase === 'paused') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
        <div className="w-full max-w-sm rounded-2xl bg-[#091224]/95 border border-white/15 p-6 shadow-2xl text-center">
          <h2 className="font-display text-2xl font-bold text-white">Race Paused</h2>
          <p className="text-sm text-slate-300 mt-1">
            {hud.giftsDelivered} of {hud.totalHouses} gifts delivered
          </p>
          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="w-full rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold py-2.5 text-sm cursor-pointer"
            >
              Resume Race
            </button>
            <button
              type="button"
              onClick={onStartRace}
              className="w-full rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold py-2.5 text-sm cursor-pointer"
            >
              Restart Race
            </button>
            <button
              type="button"
              onClick={onReturnToMenu}
              className="w-full rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 font-semibold py-2.5 text-sm cursor-pointer"
            >
              Back to Garage
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'finished') {
    const won = hud.rank === 1 && hud.finishReason === 'completed';
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4">
        <div className="w-full max-w-lg rounded-2xl bg-[#091224]/95 border border-white/15 p-6 shadow-2xl">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-amber-400">
                {hud.finishReason === 'timeout' ? 'Christmas Morning Arrived' : 'Finish Arch Crossed'}
              </div>
              <h2 className="font-display text-3xl font-bold text-white mt-0.5">
                {won ? '1st Place · Christmas Saved!' : `Finished #${hud.rank} of ${hud.totalRacers}`}
              </h2>
            </div>
            <div className="w-12 h-12 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center">
              <Trophy className="w-6 h-6 text-amber-400" />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2.5 rounded-xl bg-slate-900/80 border border-white/10 p-3 text-center">
            <div>
              <div className="text-[11px] text-slate-400">Gifts Delivered</div>
              <div className="font-display text-lg font-bold text-white tabular-nums mt-0.5">
                {hud.giftsDelivered} / {hud.totalHouses}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Top Speed</div>
              <div className="font-display text-lg font-bold text-white tabular-nums mt-0.5">
                {hud.topSpeedKmh} km/h
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Style & Drift</div>
              <div className="font-display text-lg font-bold text-amber-400 tabular-nums mt-0.5">
                {hud.driftScore}
              </div>
            </div>
          </div>

          <div className="mt-4 max-h-56 overflow-y-auto rounded-xl border border-white/10 divide-y divide-white/10">
            {hud.standings.map((r) => (
              <div
                key={r.id}
                className={`flex items-center justify-between px-3.5 py-2 text-xs ${
                  r.isPlayer ? 'bg-amber-400/15 text-white font-semibold' : 'text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-display w-5 text-slate-400 tabular-nums">#{r.rank}</span>
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: r.color }} />
                  <span>{r.name}</span>
                </div>
                <div className="flex items-center gap-4 tabular-nums">
                  <span className="flex items-center gap-1 text-slate-300">
                    <Gift className="w-3 h-3 text-amber-400" />
                    {r.giftsDelivered}/12
                  </span>
                  <span className="w-14 text-right text-slate-400">
                    {r.finished ? formatFinishTime(r.finishTime) : 'Racing'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              onClick={onStartRace}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold py-3 text-sm cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Race Again</span>
            </button>
            <button
              type="button"
              onClick={onReturnToMenu}
              className="rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold py-3 px-4 text-sm cursor-pointer"
            >
              Garage
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
