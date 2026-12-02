import React, { useEffect, useState } from 'react';
import { Camera, ChevronDown, ChevronUp, Gift, Pause, RotateCcw, Volume2, VolumeX, Zap } from 'lucide-react';
import { CameraMode, HudSnapshot, TouchInputState } from '../game/types';
import { Minimap } from './Minimap';

interface RaceHudProps {
  hud: HudSnapshot;
  trackPoints: Array<{ x: number; z: number }>;
  cameraMode: CameraMode;
  muted: boolean;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onThrowGift: () => void;
  onResetToRoad: () => void;
  onTouchInput: (partial: Partial<TouchInputState>) => void;
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function ordinalSuffix(rank: number): string {
  if (rank === 1) return 'st';
  if (rank === 2) return 'nd';
  if (rank === 3) return 'rd';
  return 'th';
}

export const RaceHud: React.FC<RaceHudProps> = ({
  hud,
  trackPoints,
  cameraMode,
  muted,
  onCycleCamera,
  onToggleMute,
  onTogglePause,
  onThrowGift,
  onResetToRoad,
  onTouchInput,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') setDockCollapsed((prev) => !prev);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const urgentTime = hud.timeRemaining <= 60;
  const allDelivered = hud.giftsDelivered >= hud.totalHouses;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-5">
      {/* Top Row: Left Telemetry & Right Minimap + Quick Actions */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Position, Gifts, 5-Min Countdown */}
        <div className="pointer-events-auto flex flex-wrap items-stretch gap-3">
          <div className="rounded-xl bg-[#091224]/88 border border-white/15 px-4 py-2.5 shadow-lg">
            <div className="text-[11px] font-medium text-slate-400">Position</div>
            <div className="font-display text-2xl sm:text-3xl font-bold leading-none text-white tabular-nums mt-0.5">
              {hud.rank}
              <span className="text-sm font-semibold text-amber-400">{ordinalSuffix(hud.rank)}</span>
              <span className="text-sm font-normal text-slate-400"> / {hud.totalRacers}</span>
            </div>
          </div>

          <div className="rounded-xl bg-[#091224]/88 border border-white/15 px-4 py-2.5 shadow-lg">
            <div className="text-[11px] font-medium text-slate-400">Gifts Delivered</div>
            <div className="flex items-center gap-2 mt-0.5">
              <Gift className={`w-5 h-5 ${allDelivered ? 'text-emerald-400' : 'text-amber-400'}`} />
              <span className="font-display text-2xl sm:text-3xl font-bold leading-none text-white tabular-nums">
                {hud.giftsDelivered}
                <span className="text-sm font-normal text-slate-400"> / {hud.totalHouses}</span>
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-[#091224]/88 border border-white/15 px-4 py-2.5 shadow-lg">
            <div className="text-[11px] font-medium text-slate-400">Christmas Morning</div>
            <div
              className={`font-display text-2xl sm:text-3xl font-bold leading-none tabular-nums mt-0.5 ${
                urgentTime ? 'text-red-400' : 'text-white'
              }`}
            >
              {formatTimer(hud.timeRemaining)}
            </div>
          </div>
        </div>

        {/* Top-Right: Minimap + Utility Buttons */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCycleCamera}
              className="flex items-center gap-1.5 rounded-lg bg-[#091224]/88 border border-white/15 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-800/90 transition-colors cursor-pointer whitespace-nowrap"
              title="Switch Camera (C)"
            >
              <Camera className="w-3.5 h-3.5 text-amber-400" />
              <span className="capitalize">{cameraMode}</span>
            </button>
            <button
              type="button"
              onClick={onResetToRoad}
              className="flex items-center gap-1.5 rounded-lg bg-[#091224]/88 border border-white/15 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-800/90 transition-colors cursor-pointer whitespace-nowrap"
              title="Reset to Road (R)"
            >
              <RotateCcw className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">Reset</span>
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="rounded-lg bg-[#091224]/88 border border-white/15 p-2 text-slate-100 hover:bg-slate-800/90 transition-colors cursor-pointer"
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            >
              {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>
            <button
              type="button"
              onClick={onTogglePause}
              className="rounded-lg bg-[#091224]/88 border border-white/15 p-2 text-slate-100 hover:bg-slate-800/90 transition-colors cursor-pointer"
              aria-label="Pause race"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
          <div className="hidden sm:block">
            <Minimap trackPoints={trackPoints} houses={hud.houses} racers={hud.minimapRacers} />
          </div>
        </div>
      </div>

      {/* Subtle Event Banner (Top-Center, non-blocking) */}
      {hud.lastEventText && (
        <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-20">
          <div className="rounded-lg bg-[#091224]/92 border border-amber-400/40 px-4 py-1.5 text-sm font-semibold text-amber-200 shadow-lg whitespace-nowrap">
            {hud.lastEventText}
          </div>
        </div>
      )}

      {/* Bottom Row: Touch Controls (mobile), Collapsible Controls Dock, Speedometer + Nitro */}
      <div className="flex items-end justify-between gap-4">
        {/* Touch / On-screen Steering (mobile/tablet) */}
        <div className="pointer-events-auto flex sm:hidden items-center gap-2">
          <button
            type="button"
            onPointerDown={() => onTouchInput({ left: true })}
            onPointerUp={() => onTouchInput({ left: false })}
            onPointerLeave={() => onTouchInput({ left: false })}
            className="w-12 h-12 rounded-xl bg-[#091224]/88 border border-white/20 text-white font-bold active:bg-amber-500 active:text-slate-950"
          >
            L
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchInput({ right: true })}
            onPointerUp={() => onTouchInput({ right: false })}
            onPointerLeave={() => onTouchInput({ right: false })}
            className="w-12 h-12 rounded-xl bg-[#091224]/88 border border-white/20 text-white font-bold active:bg-amber-500 active:text-slate-950"
          >
            R
          </button>
        </div>

        <div className="hidden sm:block w-36" />

        {/* Center: Lock-on Delivery Prompt + Collapsible Controls Dock */}
        <div className="pointer-events-auto flex flex-col items-center gap-2 mx-auto">
          {hud.nearHouse && (
            <button
              type="button"
              onClick={onThrowGift}
              className="flex items-center gap-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-5 py-2.5 text-sm font-bold shadow-lg transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <Gift className="w-4 h-4" />
              <span>Throw Gift (E) · {hud.nearHouse.name}</span>
              <span className="tabular-nums text-xs opacity-80">{hud.nearHouse.distance}m</span>
            </button>
          )}

          {!hud.nearHouse && allDelivered && (
            <div className="rounded-lg bg-emerald-500/95 text-slate-950 px-4 py-1.5 text-xs font-bold shadow-md whitespace-nowrap">
              All 12 Gifts Delivered · Cross the Finish Arch!
            </div>
          )}

          <div className="hidden md:flex flex-col items-center">
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="flex items-center gap-1 rounded-t-lg bg-[#091224]/88 border border-b-0 border-white/15 px-3 py-0.5 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
            >
              {dockCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              <span>{dockCollapsed ? 'Show Controls (H)' : 'Hide Controls (H)'}</span>
            </button>
            {!dockCollapsed && (
              <div className="flex items-center gap-4 rounded-xl bg-[#091224]/88 border border-white/15 px-4 py-2 text-xs text-slate-300 shadow-lg whitespace-nowrap">
                <span>
                  <strong className="text-white">WASD / Arrows</strong> Drive
                </span>
                <span className="text-slate-600">·</span>
                <span>
                  <strong className="text-white">Space</strong> Drift
                </span>
                <span className="text-slate-600">·</span>
                <span>
                  <strong className="text-amber-400">E / Click</strong> Throw Gift
                </span>
                <span className="text-slate-600">·</span>
                <span>
                  <strong className="text-sky-400">Shift</strong> Nitro
                </span>
                <span className="text-slate-600">·</span>
                <span>
                  <strong className="text-white">R</strong> Reset
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Bottom-Right: Speedometer + Nitro + Mobile Action Buttons */}
        <div className="pointer-events-auto flex items-end gap-2">
          <div className="flex sm:hidden flex-col gap-2">
            <button
              type="button"
              onClick={onThrowGift}
              className="px-3 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
            >
              Gift
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchInput({ forward: true, boost: true })}
              onPointerUp={() => onTouchInput({ forward: false, boost: false })}
              onPointerLeave={() => onTouchInput({ forward: false, boost: false })}
              className="px-3 py-3 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
            >
              Gas
            </button>
          </div>

          <div className="rounded-xl bg-[#091224]/88 border border-white/15 px-4 py-3 shadow-lg min-w-[164px]">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-display text-3xl sm:text-4xl font-bold leading-none text-white tabular-nums">
                {hud.speedKmh}
              </span>
              <span className="text-xs font-semibold text-slate-400">km/h</span>
            </div>

            <div className="mt-2.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-300 mb-1">
                <span className="flex items-center gap-1">
                  <Zap className={`w-3 h-3 ${hud.isBoosting ? 'text-sky-400' : 'text-amber-400'}`} />
                  Nitro
                </span>
                <span className="tabular-nums text-slate-400">{hud.nitro}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 ${
                    hud.isBoosting ? 'bg-sky-400' : 'bg-gradient-to-r from-amber-500 to-yellow-300'
                  }`}
                  style={{ width: `${hud.nitro}%` }}
                />
              </div>
            </div>

            {hud.isDrifting && (
              <div className="mt-2">
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-75"
                    style={{ width: `${Math.round(hud.driftCharge * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
