/**
 * Pure spine integration math for the sleek tapered cursor glow-shadow ribbon.
 */

import { clamp, dampedLerpAlpha, lerp } from './physics.ts';

export interface TrailPoint {
  x: number;
  y: number;
}

export function createTrailPoints(count: number, x: number, y: number): TrailPoint[] {
  const safeCount = Math.max(2, Math.floor(count));
  const points: TrailPoint[] = [];
  for (let i = 0; i < safeCount; i++) {
    points.push({ x, y });
  }
  return points;
}

/**
 * Advances the head toward (targetX, targetY) and pulls each trailing node
 * smoothly along its predecessor with frame-rate independent damping.
 */
export function stepTrailPoints(
  points: TrailPoint[],
  targetX: number,
  targetY: number,
  dt: number,
  headDamping: number,
  tailFollowRate: number
): void {
  if (points.length === 0) return;

  const headAlpha = dampedLerpAlpha(headDamping, dt);
  points[0].x = lerp(points[0].x, targetX, headAlpha);
  points[0].y = lerp(points[0].y, targetY, headAlpha);

  for (let i = 1; i < points.length; i++) {
    // Slightly soften tail damping further down the chain for a sleek whipping taper.
    const progress = i / Math.max(points.length - 1, 1);
    const localRate = tailFollowRate * (1 - progress * 0.24);
    const segAlpha = dampedLerpAlpha(localRate, dt);
    points[i].x = lerp(points[i].x, points[i - 1].x, segAlpha);
    points[i].y = lerp(points[i].y, points[i - 1].y, segAlpha);
  }
}

/**
 * Returns total polyline length along the trail so rendering can sleep cleanly at rest.
 */
export function measureTrailLength(points: TrailPoint[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return length;
}

/**
 * Shifts the ribbon emission anchor from the raw OS pointer hotspot (top-left arrow tip)
 * to the pointer's rear tail stem so the filament never covers or leads the cursor head.
 */
export function resolveCursorTailAnchor(
  mouseX: number,
  mouseY: number,
  offsetX: number,
  offsetY: number
): TrailPoint {
  return {
    x: mouseX + offsetX,
    y: mouseY + offsetY,
  };
}

/**
 * Computes normalized width and opacity factors for a segment index in [0, 1].
 * Eases smoothly from 0 right at the cursor's rear tail stem up to a crisp crest,
 * then draws backward into a long razor-thin trailing filament ending at 0.
 */
export function computeTaper(normalizedIndex: number): { widthFactor: number; alphaFactor: number } {
  const u = clamp(normalizedIndex, 0, 1);
  if (u <= 0 || u >= 1) {
    return { widthFactor: 0, alphaFactor: 0 };
  }
  const leadWindow = 0.11;
  const s = clamp(u / leadWindow, 0, 1);
  const entry = s * s * (3 - 2 * s); // smoothstep fade-in right behind the cursor tail
  const decay = 1 - u;
  return {
    widthFactor: Math.min(1, entry * Math.pow(decay, 1.85) * 1.24),
    alphaFactor: Math.min(1, entry * Math.pow(decay, 3.25) * 1.44),
  };
}
