/**
 * Pure frame-rate independent motion and geometry math helpers.
 * Kept DOM-free so they remain deterministic and directly unit-testable.
 */

export interface Offset2D {
  x: number;
  y: number;
}

export interface RectBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function clamp(value: number, min: number, max: number): number {
  if (min > max) return min;
  return Math.min(max, Math.max(min, value));
}

export function lerp(current: number, target: number, alpha: number): number {
  return current + (target - current) * clamp(alpha, 0, 1);
}

/**
 * Converts a continuous decay rate (lambda, 1/s) and frame delta (seconds)
 * into a frame-rate independent linear interpolation factor in [0, 1].
 */
export function dampedLerpAlpha(lambda: number, deltaSeconds: number): number {
  if (lambda <= 0 || deltaSeconds <= 0) return 0;
  const safeDt = Math.min(deltaSeconds, 0.1);
  return 1 - Math.exp(-lambda * safeDt);
}

/**
 * Computes target magnetic translation relative to an element's bounding box center,
 * clamped radially/per-axis so elements pull gently without leaving their layout zone.
 */
export function computeMagneticOffset(
  pointerX: number,
  pointerY: number,
  bounds: RectBounds,
  strength: number,
  maxOffset: number
): Offset2D {
  if (bounds.width <= 0 || bounds.height <= 0 || strength <= 0 || maxOffset <= 0) {
    return { x: 0, y: 0 };
  }
  const centerX = bounds.left + bounds.width / 2;
  const centerY = bounds.top + bounds.height / 2;
  const rawX = (pointerX - centerX) * strength;
  const rawY = (pointerY - centerY) * strength;

  return {
    x: clamp(rawX, -maxOffset, maxOffset),
    y: clamp(rawY, -maxOffset, maxOffset),
  };
}

/**
 * Maps normalized pinned scroll progress [0, 1] into a discrete stage index [0, stageCount - 1].
 */
export function progressToStageIndex(progress: number, stageCount: number): number {
  if (stageCount <= 1) return 0;
  const clamped = clamp(progress, 0, 0.999999);
  return Math.floor(clamped * stageCount);
}

/**
 * Splits display copy into trimmed non-empty words for accessible masked reveal spans.
 */
export function splitWords(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0);
}
