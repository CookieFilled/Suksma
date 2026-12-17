import React, { useCallback, useEffect, useRef } from 'react';
import { MAGNETIC_CONFIG } from '../motion/config';
import { computeMagneticOffset, dampedLerpAlpha, lerp } from '../motion/physics';
import { useMotionEngine, type MotionFrameState } from '../motion/SmoothScrollProvider';

interface MagneticProps {
  children: React.ReactNode;
  className?: string;
  /** Fraction of pointer offset from center mapped into translation. */
  strength?: number;
  /** Maximum pull distance in CSS pixels on each axis. */
  maxOffset?: number;
  /** Damping rate (1/s) governing spring-like attraction and snap-back. */
  damping?: number;
  disabled?: boolean;
}

/**
 * Wraps an interactive control so fine-pointer hovering gently pulls it toward the cursor
 * using translate3d driven by the shared gsap.ticker loop. Automatically disconnects from
 * the ticker once settled back to the origin so idle controls incur zero CPU cost.
 */
export const Magnetic: React.FC<MagneticProps> = ({
  children,
  className = 'inline-flex',
  strength = MAGNETIC_CONFIG.defaultStrength,
  maxOffset = MAGNETIC_CONFIG.maxOffset,
  damping = MAGNETIC_CONFIG.damping,
  disabled = false,
}) => {
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const { reducedMotion, finePointer, subscribeTick } = useMotionEngine();

  const currentRef = useRef({ x: 0, y: 0 });
  const targetRef = useRef({ x: 0, y: 0 });
  const unsubRef = useRef<(() => void) | null>(null);
  const active = !disabled && !reducedMotion && finePointer;

  const stopTicker = useCallback(() => {
    if (unsubRef.current) {
      unsubRef.current();
      unsubRef.current = null;
    }
  }, []);

  const ensureTicker = useCallback(() => {
    if (unsubRef.current) return;
    const node = wrapperRef.current;
    if (!node) return;
    node.style.willChange = 'transform';

    unsubRef.current = subscribeTick((frame: MotionFrameState) => {
      const alpha = dampedLerpAlpha(damping, frame.dt);
      const cur = currentRef.current;
      const tgt = targetRef.current;

      cur.x = lerp(cur.x, tgt.x, alpha);
      cur.y = lerp(cur.y, tgt.y, alpha);

      const distToTarget = Math.hypot(tgt.x - cur.x, tgt.y - cur.y);
      const distToOrigin = Math.hypot(cur.x, cur.y);

      if (distToTarget < MAGNETIC_CONFIG.settleThreshold && Math.hypot(tgt.x, tgt.y) < MAGNETIC_CONFIG.settleThreshold) {
        cur.x = 0;
        cur.y = 0;
        node.style.transform = '';
        node.style.willChange = '';
        stopTicker();
        return;
      }

      if (distToTarget < MAGNETIC_CONFIG.settleThreshold && distToOrigin >= MAGNETIC_CONFIG.settleThreshold) {
        cur.x = tgt.x;
        cur.y = tgt.y;
      }

      node.style.transform = `translate3d(${cur.x.toFixed(2)}px, ${cur.y.toFixed(2)}px, 0)`;
    });
  }, [damping, stopTicker, subscribeTick]);

  useEffect(() => {
    if (!active) {
      stopTicker();
      currentRef.current = { x: 0, y: 0 };
      targetRef.current = { x: 0, y: 0 };
      if (wrapperRef.current) {
        wrapperRef.current.style.transform = '';
        wrapperRef.current.style.willChange = '';
      }
    }
    return () => {
      stopTicker();
    };
  }, [active, stopTicker]);

  const handlePointerMove = (event: React.PointerEvent<HTMLSpanElement>) => {
    if (!active || event.pointerType !== 'mouse') return;
    const node = wrapperRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    // Subtract current translation so offset measures distance from layout rest position.
    const restBounds = {
      left: rect.left - currentRef.current.x,
      top: rect.top - currentRef.current.y,
      width: rect.width,
      height: rect.height,
    };
    targetRef.current = computeMagneticOffset(
      event.clientX,
      event.clientY,
      restBounds,
      strength,
      maxOffset
    );
    ensureTicker();
  };

  const handlePointerLeave = () => {
    if (!active) return;
    targetRef.current = { x: 0, y: 0 };
    ensureTicker();
  };

  return (
    <span
      ref={wrapperRef}
      data-magnetic={active ? 'ready' : 'off'}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerCancel={handlePointerLeave}
      className={className}
    >
      {children}
    </span>
  );
};
