import React, { useEffect, useRef } from 'react';
import { CURSOR_TRAIL_CONFIG } from '../motion/config';
import { clamp } from '../motion/physics';
import { useMotionEngine, type MotionFrameState } from '../motion/SmoothScrollProvider';
import {
  computeTaper,
  createTrailPoints,
  measureTrailLength,
  resolveCursorTailAnchor,
  stepTrailPoints,
  type TrailPoint,
} from '../motion/trail';

/**
 * Sleek, fine light-grey glow-shadow cursor filament layered above panels (pointer-events: none).
 * Reuses SmoothScrollProvider's unified gsap.ticker loop with multi-pass layered strokes
 * (avoiding costly shadowBlur repaints) and skips redraws entirely once retracted at rest.
 */
export const CursorTrailCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { reducedMotion, finePointer, subscribeTick } = useMotionEngine();
  const enabled = !reducedMotion && finePointer;

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let isDark = document.documentElement.classList.contains('dark');
    let initialized = false;
    let canvasDirty = false;
    let visibility = 0;
    let points: TrailPoint[] = [];

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, CURSOR_TRAIL_CONFIG.maxDpr);
      width = document.documentElement.clientWidth || window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      canvasDirty = false;
    };

    const drawQuadraticSegment = (
      p0: TrailPoint,
      ctrl: TrailPoint,
      p1: TrailPoint,
      lineWidth: number,
      strokeStyle: string
    ) => {
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = strokeStyle;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.quadraticCurveTo(ctrl.x, ctrl.y, p1.x, p1.y);
      ctx.stroke();
    };

    const onTick = (state: MotionFrameState) => {
      if (width <= 0 || height <= 0) return;

      const anchor = resolveCursorTailAnchor(
        state.mouseX,
        state.mouseY,
        CURSOR_TRAIL_CONFIG.tailOffsetX,
        CURSOR_TRAIL_CONFIG.tailOffsetY
      );

      if (!initialized) {
        if (!state.pointerActive) return;
        points = createTrailPoints(CURSOR_TRAIL_CONFIG.pointCount, anchor.x, anchor.y);
        initialized = true;
      }

      stepTrailPoints(
        points,
        anchor.x,
        anchor.y,
        state.dt,
        CURSOR_TRAIL_CONFIG.headDamping,
        CURSOR_TRAIL_CONFIG.tailFollowRate
      );

      const totalLength = measureTrailLength(points);
      const targetVis = state.pointerActive
        ? clamp((totalLength - 0.8) / 14, 0, 1)
        : 0;
      const fadeRate = targetVis > visibility ? 18 : 16;
      visibility += (targetVis - visibility) * Math.min(1, state.dt * fadeRate);

      if (totalLength < 0.85 && visibility < 0.018) {
        visibility = 0;
        if (canvasDirty) {
          ctx.clearRect(0, 0, width, height);
          canvasDirty = false;
        }
        return;
      }

      ctx.clearRect(0, 0, width, height);
      canvasDirty = true;

      if (visibility < 0.015 || points.length < 3) return;

      // Pure Apple Space Gray / Silver filament: slightly noticeable near the pointer tail, very dim toward the end.
      const outerRgb = isDark ? '152, 152, 157' : '142, 142, 147';
      const midRgb = isDark ? '174, 174, 178' : '120, 120, 128';
      const coreRgb = isDark ? '218, 218, 224' : '99, 99, 102';

      const passes = [
        {
          rgb: outerRgb,
          peak: (isDark ? 0.048 : 0.036) * visibility,
          width: CURSOR_TRAIL_CONFIG.outerGlowWidth,
          minWidth: 0.35,
          alphaPow: 1.5,
        },
        {
          rgb: midRgb,
          peak: (isDark ? 0.11 : 0.08) * visibility,
          width: CURSOR_TRAIL_CONFIG.midGlowWidth * 0.85,
          minWidth: 0.25,
          alphaPow: 1.25,
        },
        {
          rgb: coreRgb,
          peak: (isDark ? 0.25 : 0.18) * visibility,
          width: CURSOR_TRAIL_CONFIG.coreWidth * 0.85,
          minWidth: 0.18,
          alphaPow: 1.0,
        },
      ] as const;

      const count = points.length;
      ctx.lineJoin = 'round';

      // Separate layer passes with butt caps between interior joints prevent bead stacking and keep edges razor-sleek.
      for (const pass of passes) {
        for (let i = count - 2; i >= 1; i--) {
          const prev = points[i - 1];
          const curr = points[i];
          const next = points[i + 1];

          const startX = i === 1 ? prev.x : (prev.x + curr.x) * 0.5;
          const startY = i === 1 ? prev.y : (prev.y + curr.y) * 0.5;
          const endX = i === count - 2 ? next.x : (curr.x + next.x) * 0.5;
          const endY = i === count - 2 ? next.y : (curr.y + next.y) * 0.5;

          const norm = (i - 1) / Math.max(count - 3, 1);
          const { widthFactor, alphaFactor } = computeTaper(norm);
          const shapedAlpha = pass.alphaPow === 1 ? alphaFactor : Math.pow(alphaFactor, pass.alphaPow);
          const alpha = pass.peak * shapedAlpha;
          if (alpha < 0.004 || widthFactor < 0.015) continue;

          ctx.lineCap = 'butt';
          drawQuadraticSegment(
            { x: startX, y: startY },
            curr,
            { x: endX, y: endY },
            Math.max(pass.minWidth, pass.width * widthFactor),
            `rgba(${pass.rgb}, ${alpha.toFixed(3)})`
          );
        }
      }
    };

    const themeObserver = new MutationObserver(() => {
      isDark = document.documentElement.classList.contains('dark');
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    resize();
    window.addEventListener('resize', resize, { passive: true });
    const unsubscribe = subscribeTick(onTick);

    return () => {
      unsubscribe();
      themeObserver.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [enabled, subscribeTick]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      data-testid="cursor-trail-canvas"
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-40"
    />
  );
};
