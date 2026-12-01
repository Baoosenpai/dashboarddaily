// Lucian UX/UI Prompt #465 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#465
'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import styles from './PullCordLamp.module.css';

export interface PullCordLampProps {
  isOn: boolean;
  onToggle: () => void;
  paused?: boolean;
  className?: string;
}

interface SpringState {
  p: number;
  v: number;
  t: number;
}

const PX = 150;
const PY = -40;
const AX = 176;
const AY = 126;
const RX = 176;
const RY = 206;
const PULL = 26;
const SUB_STEPS = 4;
const DT = 1 / 240;

function stepSpring(s: SpringState, k: number, c: number, dt: number): void {
  const a = (s.t - s.p) * k - s.v * c;
  s.v += a * dt;
  s.p += s.v * dt;
}

function isSettled(s: SpringState): boolean {
  return Math.abs(s.t - s.p) < 0.02 && Math.abs(s.v) < 0.05;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function PullCordLamp({
  isOn,
  onToggle,
  paused = false,
  className,
}: PullCordLampProps) {
  const uid = useId().replace(/:/g, '');
  const coneId = `u465-cone-${uid}`;
  const glowId = `u465-glow-${uid}`;
  const poolId = `u465-pool-${uid}`;
  const shadeId = `u465-sh-${uid}`;
  const brassId = `u465-br-${uid}`;

  const lampRef = useRef<SVGGElement | null>(null);
  const cordRef = useRef<SVGPathElement | null>(null);
  const beadRef = useRef<HTMLButtonElement | null>(null);

  const rafRef = useRef<number | null>(null);
  const tickTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerHandledRef = useRef(false);

  const physicsRef = useRef<{
    bx: SpringState;
    by: SpringState;
    lm: SpringState;
    drag: {
      pointerId: number;
      startX: number;
      startY: number;
      startBx: number;
      startBy: number;
      moved: boolean;
      ticked: boolean;
    } | null;
  }>({
    bx: { p: 0, v: 0, t: 0 },
    by: { p: 0, v: 0, t: 0 },
    lm: { p: 0, v: 0, t: 0 },
    drag: null,
  });

  const paintDom = useCallback(() => {
    const { bx, by, lm } = physicsRef.current;
    const lampAngleDeg = clamp(lm.p * 0.22, -10, 10);
    const rad = (lampAngleDeg * Math.PI) / 180;
    const vx = AX - PX;
    const vy = AY - PY;
    const ax = PX + vx * Math.cos(rad) - vy * Math.sin(rad);
    const ay = PY + vx * Math.sin(rad) + vy * Math.cos(rad);
    const tx = RX + bx.p;
    const ty = RY + by.p;
    const midX = (ax + tx) / 2 - clamp(bx.v * 0.015, -8, 8);
    const midY = (ay + ty) / 2;
    const beadRot = clamp(
      (Math.atan2(-(tx - ax), Math.max(16, ty - ay)) * 180) / Math.PI,
      -34,
      34,
    );

    lampRef.current?.setAttribute(
      'transform',
      `rotate(${lampAngleDeg.toFixed(2)} ${PX} ${PY})`,
    );
    cordRef.current?.setAttribute(
      'd',
      `M${ax.toFixed(1)} ${ay.toFixed(1)} Q${midX.toFixed(1)} ${midY.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}`,
    );

    const beadEl = beadRef.current;
    if (beadEl) {
      beadEl.style.setProperty('--u465-bx', `${bx.p.toFixed(2)}px`);
      beadEl.style.setProperty('--u465-by', `${by.p.toFixed(2)}px`);
      beadEl.style.setProperty('--u465-br', `${beadRot.toFixed(2)}deg`);
    }
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const startLoop = useCallback(() => {
    if (paused || rafRef.current !== null || typeof window === 'undefined') {
      return;
    }

    const tick = () => {
      const state = physicsRef.current;
      if (!state.drag) {
        for (let i = 0; i < SUB_STEPS; i += 1) {
          stepSpring(state.by, 210, 6.5, DT);
          stepSpring(state.bx, 34, 1.6, DT);
          stepSpring(state.lm, 26, 2.2, DT);
        }
      }

      paintDom();

      if (
        !state.drag &&
        isSettled(state.bx) &&
        isSettled(state.by) &&
        isSettled(state.lm)
      ) {
        state.bx.p = 0;
        state.bx.v = 0;
        state.by.p = 0;
        state.by.v = 0;
        state.lm.p = 0;
        state.lm.v = 0;
        paintDom();
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [paintDom, paused]);

  const triggerTick = useCallback(() => {
    const beadEl = beadRef.current;
    const tickClass = styles['is-tick'];
    if (!beadEl || !tickClass) return;
    beadEl.classList.remove(tickClass);
    void beadEl.offsetWidth;
    beadEl.classList.add(tickClass);
    if (tickTimeoutRef.current !== null) {
      clearTimeout(tickTimeoutRef.current);
    }
    tickTimeoutRef.current = setTimeout(() => {
      beadEl.classList.remove(tickClass);
      tickTimeoutRef.current = null;
    }, 300);
  }, []);

  const release = useCallback(
    (vy: number, vx: number) => {
      const state = physicsRef.current;
      state.by.t = 0;
      state.bx.t = 0;
      state.lm.t = 0;
      state.by.v = vy;
      state.bx.v = vx;
      state.lm.v += clamp(-vx * 0.25, -45, 45);
      startLoop();
    },
    [startLoop],
  );

  useEffect(() => {
    if (paused) {
      stopLoop();
      return;
    }
    const state = physicsRef.current;
    if (
      state.drag ||
      !isSettled(state.bx) ||
      !isSettled(state.by) ||
      !isSettled(state.lm)
    ) {
      startLoop();
    }
  }, [paused, startLoop, stopLoop]);

  useEffect(() => {
    return () => {
      stopLoop();
      if (tickTimeoutRef.current !== null) {
        clearTimeout(tickTimeoutRef.current);
      }
    };
  }, [stopLoop]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.focus();
    e.currentTarget.setPointerCapture?.(e.pointerId);

    const state = physicsRef.current;
    state.drag = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startBx: state.bx.p,
      startBy: state.by.p,
      moved: false,
      ticked: state.by.p >= PULL,
    };
    startLoop();
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const state = physicsRef.current;
    if (!state.drag || state.drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - state.drag.startX;
    const dy = e.clientY - state.drag.startY;
    if (Math.hypot(dx, dy) > 4) {
      state.drag.moved = true;
    }

    const nextBx = clamp(state.drag.startBx + dx * 0.65, -48, 48);
    const nextBy = clamp(state.drag.startBy + dy, -10, 62);
    state.bx.v = (nextBx - state.bx.p) * 18;
    state.by.v = (nextBy - state.by.p) * 18;
    state.bx.p = nextBx;
    state.by.p = nextBy;
    state.lm.p = clamp(nextBx * 0.25, -8, 8);

    if (nextBy >= PULL && !state.drag.ticked) {
      state.drag.ticked = true;
      triggerTick();
    } else if (nextBy < PULL * 0.7 && state.drag.ticked) {
      state.drag.ticked = false;
    }

    paintDom();
  };

  const finishPointerDrag = (
    e: ReactPointerEvent<HTMLButtonElement>,
    cancelled: boolean,
  ) => {
    const state = physicsRef.current;
    if (!state.drag || state.drag.pointerId !== e.pointerId) return;

    const { moved } = state.drag;
    state.drag = null;

    pointerHandledRef.current = true;
    setTimeout(() => {
      pointerHandledRef.current = false;
    }, 0);

    if (cancelled) {
      release(state.by.v, state.bx.v);
      return;
    }

    if (moved) {
      if (state.by.p >= PULL) {
        triggerTick();
        onToggle();
        release(state.by.v, state.bx.v * -2 + 40);
      } else {
        release(state.by.v, state.bx.v);
      }
      return;
    }

    triggerTick();
    onToggle();
    release(40, 46);
  };

  const handleClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    // Allow direct synthetic clicks in tests and keyboard activation (detail === 0),
    // while ignoring the redundant click emitted right after pointerup.
    if (pointerHandledRef.current && e.detail !== 0) {
      pointerHandledRef.current = false;
      return;
    }
    pointerHandledRef.current = false;
    triggerTick();
    onToggle();
    release(40, 46);
  };

  return (
    <div
      data-testid="focus-pull-cord-lamp"
      data-lamp-on={isOn ? 'true' : 'false'}
      className={`${styles.u465} ${isOn ? styles['is-on'] : ''}${className ? ` ${className}` : ''}`}
    >
      <svg
        className={styles['u465-sv']}
        viewBox="0 0 340 300"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={coneId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFD58A" stopOpacity=".68" />
            <stop offset=".55" stopColor="#FFC56E" stopOpacity=".26" />
            <stop offset="1" stopColor="#FFB85C" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={glowId} cx=".5" cy=".5" r=".5">
            <stop offset="0" stopColor="#FFE3A0" stopOpacity=".82" />
            <stop offset=".4" stopColor="#FFC977" stopOpacity=".30" />
            <stop offset="1" stopColor="#FFB45C" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={poolId} cx=".5" cy=".5" r=".5">
            <stop offset="0" stopColor="#FFCF80" stopOpacity=".46" />
            <stop offset="1" stopColor="#FFCF80" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={shadeId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#F6C861" />
            <stop offset=".6" stopColor="#E4A436" />
            <stop offset="1" stopColor="#C98722" />
          </linearGradient>
          <linearGradient id={brassId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#9C7432" />
            <stop offset=".4" stopColor="#E8C77F" />
            <stop offset="1" stopColor="#8E672A" />
          </linearGradient>
        </defs>
        <g transform="translate(20 0)">
          <g ref={lampRef} className="u465-lamp">
            <g className={styles['u465-ln']}>
              <path d="M98 130h104l106 230H-8z" fill={`url(#${coneId})`} />
              <ellipse
                cx="150"
                cy="340"
                rx="142"
                ry="22"
                fill={`url(#${poolId})`}
              />
              <circle cx="150" cy="132" r="96" fill={`url(#${glowId})`} />
            </g>
            <path className={styles['u465-cd']} d="M150 -240V58" />
            <rect
              x="141"
              y="54"
              width="18"
              height="16"
              rx="3"
              fill={`url(#${brassId})`}
            />
            <path
              d="M86 128c0-34 26-60 64-60s64 26 64 60z"
              fill={`url(#${shadeId})`}
            />
            <path
              d="M141 70.5c3 1.6 15 1.6 18 0"
              fill="none"
              stroke="#9C6E22"
              strokeOpacity=".45"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M100 112c4-20 20-34 40-38"
              fill="none"
              stroke="#FFF2C8"
              strokeOpacity=".55"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <ellipse
              className={styles['u465-in']}
              cx="150"
              cy="128"
              rx="64"
              ry="7"
              fill="#7E5A22"
            />
            <circle
              className={styles['u465-bu']}
              cx="150"
              cy="132"
              r="12"
              fill="#EEE8DA"
            />
            <path
              d="M145 130c2-3 8-3 10 0"
              fill="none"
              stroke="#C9A35F"
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity=".8"
            />
          </g>
          <path ref={cordRef} className={styles['u465-pc']} d="M176 126V206" />
        </g>
      </svg>

      <button
        ref={beadRef}
        type="button"
        role="switch"
        aria-checked={isOn}
        aria-label={isOn ? 'Tắt đèn dây kéo Focus Mode' : 'Bật đèn dây kéo Focus Mode'}
        data-testid="focus-lamp-switch"
        className={styles['u465-bd']}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointerDrag(e, false)}
        onPointerCancel={(e) => finishPointerDrag(e, true)}
        onClick={handleClick}
      >
        <svg viewBox="0 0 18 28" aria-hidden="true">
          <path
            d="M9 1.5c1.2 0 2 .9 2 2.2v1.6c3.6 1.6 5.6 5.6 5.6 10.4 0 6-3.4 10.3-7.6 10.3S1.4 21.7 1.4 15.7c0-4.8 2-8.8 5.6-10.4V3.7c0-1.3.8-2.2 2-2.2z"
            fill="#B97A42"
          />
          <path
            d="M5.2 11.5c-1 1.6-1.4 3.4-1.3 5.4"
            fill="none"
            stroke="#E8B884"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M12.6 9.6c1.4 1.4 2.2 3.4 2.4 5.6M3.4 19.4c1.6.8 3.4 1.2 5.6 1.2"
            fill="none"
            stroke="#8E5A2C"
            strokeWidth=".9"
            strokeLinecap="round"
            opacity=".6"
          />
        </svg>
      </button>
    </div>
  );
}
