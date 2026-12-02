/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameMenus } from './components/GameMenus';
import { RaceHud } from './components/RaceHud';
import { SantaRushEngine } from './game/engine';
import { CameraMode, HudSnapshot, SLEIGH_THEMES, SleighTheme, TouchInputState } from './game/types';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SantaRushEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [trackPoints, setTrackPoints] = useState<Array<{ x: number; z: number }>>([]);
  const [selectedTheme, setSelectedTheme] = useState<SleighTheme>(SLEIGH_THEMES[0]);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new SantaRushEngine(mountEl, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    setTrackPoints(engine.getTrackMinimapPoints());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectTheme = useCallback((theme: SleighTheme) => {
    setSelectedTheme(theme);
    engineRef.current?.setTheme(theme);
  }, []);

  const handleStartRace = useCallback(() => {
    engineRef.current?.startRace();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleReturnToMenu = useCallback(() => {
    engineRef.current?.returnToMenu();
  }, []);

  const handleCycleCamera = useCallback(() => {
    const next = engineRef.current?.cycleCameraMode();
    if (next) setCameraMode(next);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleThrowGift = useCallback(() => {
    engineRef.current?.throwGift();
  }, []);

  const handleResetToRoad = useCallback(() => {
    engineRef.current?.resetPlayerToRoad();
  }, []);

  const handleTouchInput = useCallback((partial: Partial<TouchInputState>) => {
    engineRef.current?.setTouchInput(partial);
  }, []);

  const handleViewportClick = useCallback(() => {
    if (hud?.phase === 'racing') {
      engineRef.current?.throwGift();
    }
  }, [hud?.phase]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#091224]">
      {/* Isolated WebGL Canvas Mount */}
      <div
        ref={canvasMountRef}
        onClick={handleViewportClick}
        className="absolute inset-0 w-full h-full cursor-crosshair"
      />

      {/* Graceful WebGL Fallback */}
      {hud?.webglError && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#091224] p-6 text-center">
          <div className="max-w-md rounded-2xl bg-slate-900 border border-white/15 p-6 shadow-xl">
            <h2 className="font-display text-2xl font-bold text-white">Santa Rush 3D</h2>
            <p className="text-sm text-slate-300 mt-2">{hud.webglError}</p>
          </div>
        </div>
      )}

      {/* Racing & Countdown HUD */}
      {hud && (hud.phase === 'racing' || hud.phase === 'countdown') && (
        <RaceHud
          hud={hud}
          trackPoints={trackPoints}
          cameraMode={cameraMode}
          muted={muted}
          onCycleCamera={handleCycleCamera}
          onToggleMute={handleToggleMute}
          onTogglePause={handleResume}
          onThrowGift={handleThrowGift}
          onResetToRoad={handleResetToRoad}
          onTouchInput={handleTouchInput}
        />
      )}

      {/* Menus: Start Garage, Countdown, Pause, Finish Podium */}
      {hud && (
        <GameMenus
          hud={hud}
          selectedTheme={selectedTheme}
          onSelectTheme={handleSelectTheme}
          onStartRace={handleStartRace}
          onResume={handleResume}
          onReturnToMenu={handleReturnToMenu}
        />
      )}
    </main>
  );
}
