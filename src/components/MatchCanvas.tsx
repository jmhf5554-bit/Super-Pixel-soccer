import React, { useEffect, useRef, useState } from 'react';
import { Gamepad2, Pause, Play, RotateCcw, Volume2, VolumeX, ArrowLeft } from 'lucide-react';
import { sound } from '../game/audio';
import { LOGICAL_VIEW_HEIGHT } from '../game/constants';
import { FootballEngine } from '../game/engine';
import { renderGame } from '../game/renderer';
import {
  CareerMatchContext,
  Club,
  Difficulty,
  HudSnapshot,
  InputState,
  MatchMode,
  PlayerMatchPerformance,
} from '../game/types';
import { ClubJerseyIcon } from './ClubJerseyIcon';
import { TouchControls } from './TouchControls';

interface MatchCanvasProps {
  homeClub: Club;
  awayClub: Club;
  mode: MatchMode;
  difficulty: Difficulty;
  durationSec: number;
  careerContext?: CareerMatchContext;
  onExit: () => void;
  onMatchFinish?: (result: {
    homeScore: number;
    awayScore: number;
    penHome?: number;
    penAway?: number;
    playerPerf?: PlayerMatchPerformance;
  }) => void;
}

function formatMatchClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const MatchCanvas: React.FC<MatchCanvasProps> = ({
  homeClub,
  awayClub,
  mode,
  difficulty,
  durationSec,
  careerContext,
  onExit,
  onMatchFinish,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<FootballEngine | null>(null);

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [muted, setMuted] = useState(sound.muted);
  const [showTouch, setShowTouch] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 820 : false
  );

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const reportedResultRef = useRef(false);

  // Live input state refs
  const keysDown = useRef<Set<string>>(new Set());
  const touchMove = useRef({ x: 0, y: 0 });
  const touchSprint = useRef(false);
  const touchShootDown = useRef(false);
  const shiftDownAt = useRef<number>(0);
  const lastShiftTapAt = useRef<number>(0);
  const queuedActions = useRef({
    shootPressed: false,
    shootReleased: false,
    passPressed: false,
    throughPressed: false,
    switchPressed: false,
    feintPressed: false,
  });

  // Initialize / Reset match engine
  const startNewEngine = () => {
    sound.unlock();
    const eng = new FootballEngine(homeClub, awayClub, mode, difficulty, durationSec, careerContext);
    engineRef.current = eng;
    reportedResultRef.current = false;
    setPaused(false);
    pausedRef.current = false;
    setHud(eng.getHudSnapshot());
  };

  useEffect(() => {
    startNewEngine();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeClub.id, awayClub.id, mode, difficulty, durationSec, careerContext]);

  // Keyboard bindings
  useEffect(() => {
    const isGameKey = (code: string) =>
      [
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
        'KeyJ',
        'KeyK',
        'KeyL',
        'KeyQ',
        'KeyE',
        'ShiftLeft',
        'ShiftRight',
      ].includes(code);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyP' || e.code === 'Escape') {
        e.preventDefault();
        setPaused((prev) => {
          const next = !prev;
          pausedRef.current = next;
          return next;
        });
        return;
      }

      if (isGameKey(e.code)) {
        e.preventDefault();
        sound.unlock();
      }

      if (!keysDown.current.has(e.code)) {
        if (e.code === 'Space' || e.code === 'KeyJ') {
          queuedActions.current.shootPressed = true;
        } else if (e.code === 'KeyK') {
          queuedActions.current.passPressed = true;
        } else if (e.code === 'KeyL') {
          queuedActions.current.throughPressed = true;
        } else if (e.code === 'KeyQ') {
          queuedActions.current.switchPressed = true;
        } else if (e.code === 'KeyE') {
          queuedActions.current.feintPressed = true;
        } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
          const now = performance.now();
          if (now - lastShiftTapAt.current < 320) {
            queuedActions.current.feintPressed = true;
          }
          shiftDownAt.current = now;
        }
      }
      keysDown.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'KeyJ') {
        queuedActions.current.shootReleased = true;
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        const now = performance.now();
        const heldMs = now - shiftDownAt.current;
        if (heldMs > 0 && heldMs < 210) {
          queuedActions.current.feintPressed = true;
        }
        lastShiftTapAt.current = now;
      }
      keysDown.current.delete(e.code);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Main Animation & Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let hudTick = 0;

    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const container = containerRef.current;
      const canvas = canvasRef.current;
      const eng = engineRef.current;

      if (container && canvas && eng) {
        const rect = container.getBoundingClientRect();
        const aspect = rect.width > 0 && rect.height > 0 ? rect.width / rect.height : 16 / 9;
        const viewH = LOGICAL_VIEW_HEIGHT;
        const viewW = Math.max(300, Math.round(viewH * aspect));

        if (canvas.width !== viewW || canvas.height !== viewH) {
          canvas.width = viewW;
          canvas.height = viewH;
        }

        if (!pausedRef.current) {
          const kd = keysDown.current;
          let mx = touchMove.current.x;
          let my = touchMove.current.y;
          if (kd.has('KeyA') || kd.has('ArrowLeft')) mx -= 1;
          if (kd.has('KeyD') || kd.has('ArrowRight')) mx += 1;
          if (kd.has('KeyW') || kd.has('ArrowUp')) my -= 1;
          if (kd.has('KeyS') || kd.has('ArrowDown')) my += 1;

          const input: InputState = {
            moveX: mx,
            moveY: my,
            shootDown: kd.has('Space') || kd.has('KeyJ') || touchShootDown.current,
            shootPressed: queuedActions.current.shootPressed,
            shootReleased: queuedActions.current.shootReleased,
            passPressed: queuedActions.current.passPressed,
            throughPressed: queuedActions.current.throughPressed,
            sprintDown: kd.has('ShiftLeft') || kd.has('ShiftRight') || touchSprint.current,
            switchPressed: queuedActions.current.switchPressed,
            feintPressed: queuedActions.current.feintPressed,
          };

          queuedActions.current = {
            shootPressed: false,
            shootReleased: false,
            passPressed: false,
            throughPressed: false,
            switchPressed: false,
            feintPressed: false,
          };

          eng.update(dt, input, viewW);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderGame(ctx, viewW, viewH, eng.getRenderState());
        }

        hudTick += dt;
        if (hudTick > 0.06 || eng.phase === 'FULLTIME') {
          hudTick = 0;
          const snap = eng.getHudSnapshot();
          setHud(snap);
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const toggleMute = () => {
    sound.muted = !sound.muted;
    setMuted(sound.muted);
  };

  const togglePause = () => {
    setPaused((prev) => {
      const next = !prev;
      pausedRef.current = next;
      return next;
    });
  };

  const handleCompleteContinue = () => {
    if (!hud) return;
    if (onMatchFinish && !reportedResultRef.current) {
      reportedResultRef.current = true;
      const penHome = hud.penalty ? hud.penalty.homeResults.filter((r) => r === 'goal').length : undefined;
      const penAway = hud.penalty ? hud.penalty.awayResults.filter((r) => r === 'goal').length : undefined;
      const playerPerf =
        careerContext?.kind === 'player' ? engineRef.current?.getPlayerMatchPerformance() : undefined;
      onMatchFinish({
        homeScore: hud.homeScore,
        awayScore: hud.awayScore,
        penHome,
        penAway,
        playerPerf,
      });
    } else {
      onExit();
    }
  };

  const totalPoss = (hud?.stats.homePossessionTicks ?? 0) + (hud?.stats.awayPossessionTicks ?? 0);
  const homePossPct = totalPoss > 0 ? Math.round(((hud?.stats.homePossessionTicks ?? 0) / totalPoss) * 100) : 50;

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#0b1117] select-none">
      {/* Compact Broadcast Top Scoreboard */}
      <header className="z-20 flex items-center justify-between gap-3 border-b border-slate-800/90 bg-slate-950/90 px-3 py-2 sm:px-5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
            title="Sair da partida"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Menu</span>
          </button>
        </div>

        {/* Center Broadcast Scorebug */}
        <div className="flex items-center gap-2 sm:gap-3 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1">
          <div className="flex items-center gap-2">
            <ClubJerseyIcon club={homeClub} size={22} />
            <span className="font-display text-base sm:text-lg font-extrabold tracking-wide text-white">
              {homeClub.shortName}
            </span>
          </div>

          <div className="flex items-center gap-1.5 rounded bg-slate-950 px-2.5 py-0.5 font-mono-num text-base sm:text-lg font-bold text-lime-400">
            <span>{hud?.homeScore ?? 0}</span>
            <span className="text-slate-600">-</span>
            <span>{hud?.awayScore ?? 0}</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-display text-base sm:text-lg font-extrabold tracking-wide text-white">
              {awayClub.shortName}
            </span>
            <ClubJerseyIcon club={awayClub} size={22} />
          </div>

          <div className="ml-1 border-l border-slate-700 pl-2 font-mono-num text-xs font-semibold text-slate-300">
            {hud?.phase === 'PENALTY_SHOOTOUT'
              ? 'PEN'
              : `${hud?.half ?? 1}ªP · ${formatMatchClock(hud?.clockSeconds ?? 0)}`}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowTouch((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              showTouch
                ? 'border-lime-500/60 bg-lime-500/15 text-lime-300'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
            title="Mostrar/ocultar controlos tácteis"
          >
            <Gamepad2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Táctil</span>
          </button>

          <button
            type="button"
            onClick={toggleMute}
            className="inline-flex items-center justify-center rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label={muted ? 'Ativar som' : 'Silenciar som'}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={togglePause}
            className="inline-flex items-center justify-center rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label="Pausa (P)"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Pixel-Art Pitch Viewport */}
      <div ref={containerRef} className="relative flex-1 overflow-hidden bg-[#365314]">
        <canvas ref={canvasRef} className="pixel-canvas block h-full w-full" />

        {/* Bottom-left compact player stamina / controls hint */}
        {hud && hud.phase === 'PLAYING' && !showTouch && (
          <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-3 rounded-lg border border-black/30 bg-slate-950/75 px-3 py-1.5 text-xs text-slate-200 backdrop-blur-sm">
            <span className="font-mono-num font-bold text-lime-400">J{hud.controlledNumber}</span>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-slate-400">Fôlego</span>
              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-lime-400 transition-all duration-75"
                  style={{ width: `${Math.round(hud.controlledStamina)}%` }}
                />
              </div>
            </div>
            <span className="hidden lg:inline text-[11px] text-slate-400">
              {careerContext?.kind === 'player'
                ? 'WASD mover · Espaço/J rematar · K pedir passe · L enfiada/carrinho · E finta · Shift sprint'
                : 'WASD/Setas mover · Espaço/J rematar · K passe · L enfiada/carrinho · E finta · Q trocar · Shift sprint'}
            </span>
          </div>
        )}

        {/* Penalty Shootout Scoreboard Strip */}
        {hud?.penalty && hud.phase === 'PENALTY_SHOOTOUT' && (
          <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 rounded-xl border border-slate-700 bg-slate-950/90 px-4 py-2.5 text-center shadow-xl">
            <div className="flex items-center justify-center gap-6 text-xs font-bold">
              <div className="flex items-center gap-2">
                <span className="text-white">{homeClub.shortName}</span>
                <div className="flex gap-1">
                  {Array.from({ length: Math.max(5, hud.penalty.homeResults.length) }).map((_, i) => {
                    const r = hud.penalty!.homeResults[i];
                    return (
                      <span
                        key={i}
                        className={`h-3 w-3 rounded-full border ${
                          r === 'goal'
                            ? 'border-lime-400 bg-lime-500'
                            : r === 'miss'
                            ? 'border-rose-400 bg-rose-500'
                            : 'border-slate-600 bg-slate-800'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-white">{awayClub.shortName}</span>
                <div className="flex gap-1">
                  {Array.from({ length: Math.max(5, hud.penalty.awayResults.length) }).map((_, i) => {
                    const r = hud.penalty!.awayResults[i];
                    return (
                      <span
                        key={i}
                        className={`h-3 w-3 rounded-full border ${
                          r === 'goal'
                            ? 'border-lime-400 bg-lime-500'
                            : r === 'miss'
                            ? 'border-rose-400 bg-rose-500'
                            : 'border-slate-600 bg-slate-800'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Transient Match Event Banner (GOLO!, NA TRAVE!, INTERVALO) */}
        {hud?.bannerText && hud.phase !== 'FULLTIME' && (
          <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 text-center">
            <div className="rounded-xl border border-white/20 bg-slate-950/85 px-6 py-2.5 shadow-2xl backdrop-blur-sm">
              <div className="font-display text-2xl sm:text-4xl font-extrabold tracking-wider text-amber-300 drop-shadow">
                {hud.bannerText}
              </div>
              {hud.bannerSubtext && (
                <div className="mt-0.5 text-xs sm:text-sm font-semibold text-slate-200">
                  {hud.bannerSubtext}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Pause Overlay */}
        {paused && hud?.phase !== 'FULLTIME' && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
              <h2 className="font-display text-3xl font-extrabold text-white">JOGO EM PAUSA</h2>
              <p className="mt-1 text-sm text-slate-400">
                {homeClub.name} vs {awayClub.name}
              </p>

              <div className="mt-4 space-y-1.5 rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs text-slate-300">
                <div className="flex justify-between"><span>Mover</span><span className="font-mono-num text-white">WASD / Setas</span></div>
                <div className="flex justify-between"><span>Rematar (segurar) / Carrinho</span><span className="font-mono-num text-white">Espaço / J</span></div>
                <div className="flex justify-between"><span>Passe rápido</span><span className="font-mono-num text-white">K</span></div>
                <div className="flex justify-between"><span>Enfiada / Carrinho</span><span className="font-mono-num text-white">L</span></div>
                <div className="flex justify-between"><span>Finta / Corte Rápido</span><span className="font-mono-num text-white">E / Toque Shift</span></div>
                <div className="flex justify-between"><span>Sprint</span><span className="font-mono-num text-white">Shift</span></div>
                <div className="flex justify-between"><span>Trocar jogador</span><span className="font-mono-num text-white">Q</span></div>
              </div>

              <div className="mt-5 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={togglePause}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-lime-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-lime-400"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Continuar Partida
                </button>
                <button
                  type="button"
                  onClick={startNewEngine}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reiniciar Partida
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="rounded-lg border border-slate-800 bg-slate-950 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Voltar ao Menu
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Fulltime Match Summary Modal */}
        {hud?.phase === 'FULLTIME' && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
              <div className="text-center">
                <div className="text-xs font-bold tracking-wider text-lime-400">FIM DE JOGO</div>
                <div className="mt-3 flex items-center justify-center gap-5">
                  <div className="flex flex-col items-center gap-1.5">
                    <ClubJerseyIcon club={homeClub} size={42} />
                    <span className="text-sm font-bold text-white">{homeClub.shortName}</span>
                  </div>
                  <div className="font-display text-5xl font-extrabold text-white">
                    {hud.homeScore} <span className="text-slate-600">-</span> {hud.awayScore}
                  </div>
                  <div className="flex flex-col items-center gap-1.5">
                    <ClubJerseyIcon club={awayClub} size={42} />
                    <span className="text-sm font-bold text-white">{awayClub.shortName}</span>
                  </div>
                </div>
                {hud.penalty && (
                  <div className="mt-1 text-xs font-semibold text-amber-300">
                    Penáltis: {hud.penalty.homeResults.filter((r) => r === 'goal').length} -{' '}
                    {hud.penalty.awayResults.filter((r) => r === 'goal').length}
                  </div>
                )}
              </div>

              <div className="mt-5 space-y-2 rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs">
                <div className="flex justify-between font-mono-num">
                  <span className="text-white font-bold">{homePossPct}%</span>
                  <span className="text-slate-400 font-sans">Posse de Bola</span>
                  <span className="text-white font-bold">{100 - homePossPct}%</span>
                </div>
                <div className="flex justify-between font-mono-num">
                  <span className="text-white font-bold">{hud.stats.homeShots}</span>
                  <span className="text-slate-400 font-sans">Remates</span>
                  <span className="text-white font-bold">{hud.stats.awayShots}</span>
                </div>
                <div className="flex justify-between font-mono-num">
                  <span className="text-white font-bold">{hud.stats.homeSaves}</span>
                  <span className="text-slate-400 font-sans">Defesas do GR</span>
                  <span className="text-white font-bold">{hud.stats.awaySaves}</span>
                </div>
                <div className="flex justify-between font-mono-num">
                  <span className="text-white font-bold">{hud.stats.homeTackles}</span>
                  <span className="text-slate-400 font-sans">Carrinhos</span>
                  <span className="text-white font-bold">{hud.stats.awayTackles}</span>
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                {mode !== 'knockout' && !careerContext && (
                  <button
                    type="button"
                    onClick={startNewEngine}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Desforra
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCompleteContinue}
                  className="flex-1 rounded-lg bg-lime-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-lime-400"
                >
                  {careerContext
                    ? 'Continuar Carreira'
                    : mode === 'knockout'
                    ? 'Avançar na Chave'
                    : 'Escolher Equipas'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Mobile / Touch On-Screen Controls */}
      {showTouch && !paused && hud?.phase !== 'FULLTIME' && (
        <TouchControls
          onMove={(x, y) => {
            touchMove.current = { x, y };
          }}
          onShootStart={() => {
            sound.unlock();
            touchShootDown.current = true;
            queuedActions.current.shootPressed = true;
          }}
          onShootEnd={() => {
            touchShootDown.current = false;
            queuedActions.current.shootReleased = true;
          }}
          onPass={() => {
            sound.unlock();
            queuedActions.current.passPressed = true;
          }}
          onThrough={() => {
            sound.unlock();
            queuedActions.current.throughPressed = true;
          }}
          onSprintChange={(down) => {
            touchSprint.current = down;
          }}
          onSwitch={() => {
            sound.unlock();
            queuedActions.current.switchPressed = true;
          }}
          onFeint={() => {
            sound.unlock();
            queuedActions.current.feintPressed = true;
          }}
        />
      )}
    </div>
  );
};
