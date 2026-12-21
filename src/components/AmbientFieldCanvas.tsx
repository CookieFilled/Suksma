import React, { useEffect, useRef } from 'react';
import { AMBIENT_FIELD_CONFIG } from '../motion/config';
import { clamp } from '../motion/physics';
import { useMotionEngine, type MotionFrameState } from '../motion/SmoothScrollProvider';

interface FieldNode {
  nx: number;
  ny: number;
  phase: number;
  speed: number;
  radius: number;
  polarity: 1 | -1;
}

function createFieldNodes(count: number): FieldNode[] {
  // Deterministic low-discrepancy distribution so frames start calm and balanced.
  const nodes: FieldNode[] = [];
  const golden = 0.61803398875;
  for (let i = 0; i < count; i++) {
    nodes.push({
      nx: (i * golden + 0.13) % 1,
      ny: ((i + 0.5) / count + 0.04 * Math.sin(i * 1.7) + 1) % 1,
      phase: i * 0.91,
      speed: 0.16 + (i % 5) * 0.045,
      radius: 1.3 + (i % 3) * 0.45,
      polarity: i % 2 === 0 ? 1 : -1,
    });
  }
  return nodes;
}

const FIELD_NODES = createFieldNodes(AMBIENT_FIELD_CONFIG.nodeCount);

/**
 * Lightweight full-viewport scientific dipole-vector lattice rendered on HTML5 2D canvas.
 * Runs exclusively inside SmoothScrollProvider's unified gsap.ticker loop with DPR capping,
 * dark/light theme synchronization, and automatic static fallback for prefers-reduced-motion.
 */
export const AmbientFieldCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { reducedMotion, subscribeTick, getFrameState } = useMotionEngine();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let isDark = document.documentElement.classList.contains('dark');
    let driftY = 0;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, AMBIENT_FIELD_CONFIG.maxDpr);
      width = document.documentElement.clientWidth || window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (state: MotionFrameState, staticMode: boolean) => {
      if (width <= 0 || height <= 0) return;

      ctx.clearRect(0, 0, width, height);

      const {
        gridSpacing,
        mouseRadius,
        mouseDisplacement,
        vectorLength,
        scrollVelocityScale,
      } = AMBIENT_FIELD_CONFIG;

      const t = staticMode ? 0.6 : state.time * 0.45;
      const vel = staticMode ? 0 : clamp(state.scrollVelocity, -65, 65);
      if (!staticMode) {
        driftY = (driftY + vel * scrollVelocityScale * state.dt * 24) % gridSpacing;
      }

      const mx = state.smoothMouseX;
      const my = state.smoothMouseY;
      const pointerGain = !staticMode && state.pointerActive ? 1 : 0.25;
      const radiusSq = mouseRadius * mouseRadius;

      // Subtle prismatic Google-spectrum palette tuned for luminous Light and OLED Dark modes.
      const prismPalette = isDark
        ? ['66, 133, 244', '234, 67, 53', '251, 188, 5', '52, 168, 83']
        : ['66, 133, 244', '234, 67, 53', '245, 158, 11', '52, 168, 83'];
      const baseTickRgb = prismPalette[0];
      const mutedGridRgb = isDark ? '142, 142, 147' : '110, 110, 115';
      const contourAlpha = isDark ? 0.048 : 0.044;

      // Subtle drifting harmonic equipotential contour lines tinted along the rainbow spectrum.
      ctx.lineWidth = 1;
      const contourBands = 3;
      for (let b = 0; b < contourBands; b++) {
        ctx.strokeStyle = `rgba(${prismPalette[b % prismPalette.length]}, ${contourAlpha})`;
        const baseY =
          ((height * (0.2 + b * 0.31) - (staticMode ? 0 : (state.scrollY * (0.04 + b * 0.015)) % (height * 0.45))) +
            height) %
          height;
        ctx.beginPath();
        const stepX = 48;
        for (let x = 0; x <= width + stepX; x += stepX) {
          const dx = x - mx;
          const dy = baseY - my;
          const distSq = dx * dx + dy * dy;
          const influence =
            distSq < radiusSq * 2.2
              ? Math.exp(-distSq / (radiusSq * 1.15)) * mouseDisplacement * 1.25 * pointerGain
              : 0;
          const wave =
            Math.sin(x * 0.0042 + t * (0.7 + b * 0.2) + b * 2.1) * 18 +
            Math.cos(x * 0.0021 - t * 0.45 + b) * 9 +
            vel * 0.22 * (b - 1);
          const y = baseY + wave + (dy >= 0 ? influence : -influence);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Oriented gradient ticks deflected softly around the lerped pointer dipole.
      const offsetY = ((driftY - (staticMode ? 0 : (state.scrollY * 0.14) % gridSpacing)) % gridSpacing + gridSpacing) % gridSpacing;
      const startX = (width % gridSpacing) * 0.5;
      const cols = Math.ceil(width / gridSpacing) + 1;
      const rows = Math.ceil(height / gridSpacing) + 1;

      ctx.lineCap = 'round';
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(${mutedGridRgb}, ${isDark ? 0.085 : 0.07})`;
      ctx.beginPath();

      const activeSegments: Array<[number, number, number, number, number]> = [];
      const tiltFromScroll = vel * 0.0075;

      for (let r = 0; r <= rows; r++) {
        const gy = r * gridSpacing + offsetY - gridSpacing * 0.5;
        for (let c = 0; c <= cols; c++) {
          const gx = startX + c * gridSpacing;
          const dx = gx - mx;
          const dy = gy - my;
          const distSq = dx * dx + dy * dy;

          let angle =
            Math.sin(gx * 0.0055 + t * 0.55) * 0.45 +
            Math.cos(gy * 0.0055 - t * 0.4) * 0.45 +
            tiltFromScroll;
          let px = gx;
          let py = gy;
          let energy = 0;

          if (distSq < radiusSq && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const falloff = 1 - dist / mouseRadius;
            const smoothFalloff = falloff * falloff * pointerGain;
            const radialAngle = Math.atan2(dy, dx);
            angle = radialAngle + Math.PI * 0.5 * 0.35 + tiltFromScroll;
            const push = smoothFalloff * mouseDisplacement;
            px += (dx / dist) * push;
            py += (dy / dist) * push;
            energy = smoothFalloff;
          }

          const halfLen = (vectorLength * (0.45 + energy * 0.72)) * 0.5;
          const vx = Math.cos(angle) * halfLen;
          const vy = Math.sin(angle) * halfLen;

          if (energy > 0.14) {
            activeSegments.push([px - vx, py - vy, px + vx, py + vy, energy]);
          } else {
            ctx.moveTo(px - vx, py - vy);
            ctx.lineTo(px + vx, py + vy);
          }
        }
      }
      ctx.stroke();

      // Batch highlighted ticks inside the cursor radius into 2 strokes to minimize draw calls.
      if (activeSegments.length > 0) {
        ctx.strokeStyle = `rgba(${baseTickRgb}, ${isDark ? 0.22 : 0.18})`;
        ctx.beginPath();
        for (let i = 0; i < activeSegments.length; i++) {
          const [x1, y1, x2, y2, energy] = activeSegments[i];
          if (energy <= 0.48) {
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
          }
        }
        ctx.stroke();

        ctx.strokeStyle = `rgba(${prismPalette[3]}, ${isDark ? 0.32 : 0.24})`;
        ctx.beginPath();
        for (let i = 0; i < activeSegments.length; i++) {
          const [x1, y1, x2, y2, energy] = activeSegments[i];
          if (energy > 0.48) {
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
          }
        }
        ctx.stroke();
      }

      // Sparse drifting field nodes with delicate rainbow spectrum dots.
      for (let i = 0; i < FIELD_NODES.length; i++) {
        const node = FIELD_NODES[i];
        const baseX = node.nx * width + Math.sin(t * node.speed + node.phase) * 18;
        const scrollShift = staticMode ? 0 : state.scrollY * (0.06 + (i % 4) * 0.025);
        const baseY =
          ((node.ny * height - scrollShift + Math.cos(t * node.speed * 0.8 + node.phase) * 14) % height +
            height) %
          height;

        const dx = baseX - mx;
        const dy = baseY - my;
        const distSq = dx * dx + dy * dy;
        let x = baseX;
        let y = baseY;
        let alpha = isDark ? 0.14 : 0.11;

        if (distSq < radiusSq && distSq > 1) {
          const dist = Math.sqrt(distSq);
          const falloff = (1 - dist / mouseRadius) * pointerGain;
          x += (dx / dist) * falloff * 12 * node.polarity;
          y += (dy / dist) * falloff * 12 * node.polarity;
          alpha += falloff * 0.18;
        }

        const nodeRgb = prismPalette[i % prismPalette.length];
        ctx.fillStyle = `rgba(${nodeRgb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, node.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const themeObserver = new MutationObserver(() => {
      isDark = document.documentElement.classList.contains('dark');
      if (reducedMotion) {
        drawFrame(getFrameState(), true);
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    const onResize = () => {
      resize();
      if (reducedMotion || window.innerWidth < 768) {
        drawFrame(getFrameState(), true);
      }
    };

    const isMobileStatic = window.innerWidth < 768;
    resize();
    window.addEventListener('resize', onResize, { passive: true });

    let unsubscribe = () => {};
    if (reducedMotion || isMobileStatic) {
      drawFrame(getFrameState(), true);
    } else {
      drawFrame(getFrameState(), false);
      unsubscribe = subscribeTick((frameState) => {
        drawFrame(frameState, false);
      });
    }

    return () => {
      unsubscribe();
      themeObserver.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [reducedMotion, subscribeTick, getFrameState]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="ambient-field-canvas"
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
    />
  );
};
