'use client';

import React, { useEffect, useRef } from 'react';

export function HangingEvilEye() {
  const charmRef = useRef<HTMLDivElement | null>(null);
  const cordRef = useRef<SVGLineElement | null>(null);
  const cordHighlightRef = useRef<SVGLineElement | null>(null);

  const state = useRef({
    x: 0,
    y: 0,
    restX: 0,
    vx: 0,
    vy: 0,
    dragging: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    raf: 0,
    last: 0,
    motionBound: false,
  });

  // Base resting length of the top hanging cord inside the container
  const ANCHOR_X = 28;
  const ANCHOR_Y = 0;
  const REST_Y = 12;

  const paint = () => {
    const s = state.current;
    const endX = ANCHOR_X + s.x;
    const endY = REST_Y + s.y;
    const angleDeg = (Math.atan2(s.x, Math.max(8, endY)) * 180) / Math.PI;

    if (cordRef.current) {
      cordRef.current.setAttribute('x2', endX.toFixed(2));
      cordRef.current.setAttribute('y2', (endY + 1).toFixed(2));
    }
    if (cordHighlightRef.current) {
      cordHighlightRef.current.setAttribute('x2', endX.toFixed(2));
      cordHighlightRef.current.setAttribute('y2', (endY + 1).toFixed(2));
    }
    if (charmRef.current) {
      charmRef.current.style.transform = `translate3d(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px, 0) rotate(${(-angleDeg * 0.65).toFixed(2)}deg)`;
    }
  };

  const step = (now: number) => {
    const s = state.current;
    const dt = s.last ? Math.min(0.032, (now - s.last) / 1000) : 1 / 60;
    s.last = now;

    if (!s.dragging) {
      // Gravity pendulum swing on X (toward phone tilt restX) + elastic cord snap-back on Y
      const kX = 46;
      const dampX = 2.4;
      const kY = 210;
      const dampY = 14;
      const ax = -kX * (s.x - s.restX) - dampX * s.vx;
      const ay = -kY * s.y - dampY * s.vy;
      s.vx += ax * dt;
      s.vy += ay * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }

    paint();

    const moving =
      s.dragging ||
      Math.abs(s.x - s.restX) > 0.08 ||
      Math.abs(s.y) > 0.08 ||
      Math.abs(s.vx) > 0.25 ||
      Math.abs(s.vy) > 0.25;

    if (moving) {
      s.raf = requestAnimationFrame(step);
    } else {
      s.x = s.restX;
      s.y = 0;
      s.vx = 0;
      s.vy = 0;
      s.raf = 0;
      s.last = 0;
      paint();
    }
  };

  const kick = () => {
    const s = state.current;
    if (!s.raf) {
      s.last = 0;
      s.raf = requestAnimationFrame(step);
    }
  };

  const bindPhoneSensors = () => {
    const s = state.current;
    if (s.motionBound || typeof window === 'undefined') return;
    s.motionBound = true;

    let lastAccX = 0;
    let lastAccY = 0;
    let hasLastAcc = false;

    const onMotion = (e: DeviceMotionEvent) => {
      if (s.dragging) return;
      const acc = e.acceleration;
      if (acc && (acc.x !== null || acc.y !== null)) {
        const ax = acc.x ?? 0;
        const ay = acc.y ?? 0;
        if (Math.abs(ax) > 1.2 || Math.abs(ay) > 1.2) {
          s.vx = Math.max(-260, Math.min(260, s.vx - ax * 16));
          s.vy = Math.max(-180, Math.min(180, s.vy + ay * 10));
          kick();
        }
        return;
      }
      const inc = e.accelerationIncludingGravity;
      if (!inc || (inc.x === null && inc.y === null)) return;
      const ix = inc.x ?? 0;
      const iy = inc.y ?? 0;
      if (hasLastAcc) {
        const dx = ix - lastAccX;
        const dy = iy - lastAccY;
        if (Math.abs(dx) > 1.4 || Math.abs(dy) > 1.4) {
          s.vx = Math.max(-260, Math.min(260, s.vx - dx * 14));
          s.vy = Math.max(-180, Math.min(180, s.vy + dy * 8));
          kick();
        }
      }
      lastAccX = ix;
      lastAccY = iy;
      hasLastAcc = true;
    };

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (s.dragging || e.gamma === null) return;
      const tiltedX = Math.max(-28, Math.min(28, (e.gamma / 45) * 28));
      if (Math.abs(tiltedX - s.restX) > 0.6) {
        s.restX = tiltedX;
        kick();
      }
    };

    window.addEventListener('devicemotion', onMotion, { passive: true });
    window.addEventListener('deviceorientation', onOrientation, { passive: true });
  };

  const requestPhoneMotionPermission = async () => {
    if (state.current.motionBound || typeof window === 'undefined') return;
    try {
      const dm = window.DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (dm && typeof dm.requestPermission === 'function') {
        const res = await dm.requestPermission();
        if (res === 'granted') bindPhoneSensors();
        return;
      }
      bindPhoneSensors();
    } catch {
      // Ignore permission errors on unsupported browsers
    }
  };

  useEffect(() => {
    paint();
    const dm =
      typeof window !== 'undefined'
        ? (window.DeviceMotionEvent as unknown as {
            requestPermission?: () => Promise<string>;
          })
        : undefined;
    if (dm && typeof dm.requestPermission !== 'function') {
      bindPhoneSensors();
    }
    const onFirstTouch = () => {
      void requestPhoneMotionPermission();
    };
    window.addEventListener('touchstart', onFirstTouch, { once: true, passive: true });
    return () => {
      window.removeEventListener('touchstart', onFirstTouch);
      if (state.current.raf) cancelAnimationFrame(state.current.raf);
    };
  }, []);

  const rubberBand = (delta: number, maxDist: number) => {
    const sign = delta < 0 ? -1 : 1;
    const abs = Math.abs(delta);
    return sign * (maxDist * (1 - Math.exp(-abs / maxDist)));
  };

  return (
    <div
      className="relative flex h-11 w-14 shrink-0 select-none items-start justify-center overflow-visible"
      title="Evil Eye — drag to pull & sway"
    >
      {/* Elastic Hanging Cord SVG */}
      <svg
        viewBox="0 0 56 140"
        className="pointer-events-none absolute left-0 top-0 h-[140px] w-14 overflow-visible"
        aria-hidden="true"
      >
        <line
          ref={cordRef}
          x1={ANCHOR_X}
          y1={ANCHOR_Y}
          x2={ANCHOR_X}
          y2={REST_Y + 3}
          stroke="#1D3F9E"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <line
          ref={cordHighlightRef}
          x1={ANCHOR_X}
          y1={ANCHOR_Y}
          x2={ANCHOR_X}
          y2={REST_Y + 3}
          stroke="#6A8EF0"
          strokeWidth="1"
          strokeDasharray="2 2"
          strokeLinecap="round"
        />
      </svg>

      {/* Draggable Evil Eye Charm */}
      <div
        ref={charmRef}
        role="button"
        tabIndex={0}
        aria-label="Hanging Evil Eye charm"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          void requestPhoneMotionPermission();
          const s = state.current;
          s.dragging = true;
          s.pointerId = e.pointerId;
          s.startX = e.clientX - s.x;
          s.startY = e.clientY - s.y;
          s.vx = 0;
          s.vy = 0;
          e.currentTarget.setPointerCapture(e.pointerId);
          kick();
        }}
        onPointerMove={(e) => {
          const s = state.current;
          if (!s.dragging || s.pointerId !== e.pointerId) return;
          const rawX = e.clientX - s.startX;
          const rawY = e.clientY - s.startY;
          s.x = rubberBand(rawX, 46);
          s.y = rawY < 0 ? rubberBand(rawY, 8) : rubberBand(rawY, 58);
          paint();
        }}
        onPointerUp={(e) => {
          const s = state.current;
          if (!s.dragging || s.pointerId !== e.pointerId) return;
          s.dragging = false;
          s.pointerId = -1;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          kick();
        }}
        onPointerCancel={(e) => {
          const s = state.current;
          if (s.pointerId !== e.pointerId) return;
          s.dragging = false;
          s.pointerId = -1;
          kick();
        }}
        onLostPointerCapture={() => {
          const s = state.current;
          if (!s.dragging) return;
          s.dragging = false;
          s.pointerId = -1;
          kick();
        }}
        onMouseEnter={() => {
          const s = state.current;
          if (!s.dragging) {
            s.vx += 45;
            kick();
          }
        }}
        className="relative z-30 mt-[12px] cursor-grab touch-none outline-none active:cursor-grabbing"
        style={{ transformOrigin: '50% 0%' }}
      >
        <img
          src="/images/evil-eye.png"
          alt="Evil Eye"
          draggable={false}
          className="h-16 w-auto drop-shadow-sm transition-transform duration-150 hover:scale-105"
        />
      </div>
    </div>
  );
}
