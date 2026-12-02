import React, { useRef, useState } from 'react';

interface TouchControlsProps {
  onMove: (x: number, y: number) => void;
  onShootStart: () => void;
  onShootEnd: () => void;
  onPass: () => void;
  onThrough: () => void;
  onSprintChange: (down: boolean) => void;
  onSwitch: () => void;
  onFeint: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  onMove,
  onShootStart,
  onShootEnd,
  onPass,
  onThrough,
  onSprintChange,
  onSwitch,
  onFeint,
}) => {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const activePointerId = useRef<number | null>(null);

  const updateStick = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const d = Math.hypot(dx, dy);
    const clampedD = Math.min(maxR, d);
    const nx = d > 0 ? (dx / d) * (clampedD / maxR) : 0;
    const ny = d > 0 ? (dy / d) * (clampedD / maxR) : 0;
    setKnob({ x: nx * maxR, y: ny * maxR });
    onMove(nx, ny);
  };

  const resetStick = () => {
    activePointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between px-4 pb-4 sm:px-6 sm:pb-6 select-none">
      {/* Left Virtual Analog D-Pad */}
      <div
        ref={stickRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          activePointerId.current = e.pointerId;
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointerId.current === e.pointerId) {
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => {
          if (activePointerId.current === e.pointerId) resetStick();
        }}
        onPointerCancel={resetStick}
        className="pointer-events-auto relative flex h-28 w-28 touch-none items-center justify-center rounded-full border-2 border-white/25 bg-slate-950/55 backdrop-blur-sm"
        aria-label="Direcional táctil"
      >
        <div className="h-12 w-12 rounded-full border border-white/15 bg-white/5" />
        <div
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          className="absolute h-11 w-11 rounded-full border-2 border-lime-300/80 bg-lime-500/75 shadow-lg"
        />
      </div>

      {/* Right Arcade Action Buttons */}
      <div className="pointer-events-auto grid grid-cols-3 gap-2 touch-none">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onFeint();
          }}
          className="flex h-12 w-14 items-center justify-center rounded-xl border border-cyan-400/60 bg-cyan-500/80 text-[11px] font-extrabold tracking-tight text-slate-950 active:scale-95"
        >
          FINTA
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onThrough();
          }}
          className="flex h-12 w-14 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/75 text-[11px] font-bold tracking-tight text-slate-950 active:scale-95"
        >
          ENFIADA
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onSprintChange(true);
          }}
          onPointerUp={() => onSprintChange(false)}
          onPointerCancel={() => onSprintChange(false)}
          onPointerLeave={() => onSprintChange(false)}
          className="flex h-12 w-14 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-500/75 text-[11px] font-bold tracking-tight text-slate-950 active:scale-95"
        >
          SPRINT
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onSwitch();
          }}
          className="flex h-14 w-14 items-center justify-center rounded-xl border border-white/25 bg-slate-900/75 text-[11px] font-bold tracking-tight text-slate-100 active:scale-95"
        >
          TROCA
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onPass();
          }}
          className="flex h-14 w-14 items-center justify-center rounded-xl border-2 border-emerald-300/60 bg-emerald-500/80 text-xs font-extrabold text-slate-950 active:scale-95"
        >
          PASSE
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onShootStart();
          }}
          onPointerUp={(e) => {
            e.preventDefault();
            onShootEnd();
          }}
          onPointerCancel={() => onShootEnd()}
          className="flex h-14 w-14 items-center justify-center rounded-xl border-2 border-rose-300/70 bg-rose-600/85 text-[10px] font-extrabold tracking-tight text-white active:scale-95"
        >
          REMATE
        </button>
      </div>
    </div>
  );
};
