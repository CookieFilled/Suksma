import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { KanaUiTarget } from '../utils/kanaBridge';

export interface KanaHighlightState {
  target: KanaUiTarget;
  label?: string;
  nonce: number;
}

interface KanaHighlightOverlayProps {
  highlight: KanaHighlightState | null;
  onClear: () => void;
}

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * Non-blocking glowing beacon ring that Kaṇa places on an allowlisted /workbench
 * control. Never dims the screen, never traps focus, clears on target click or after 5.2s.
 */
export const KanaHighlightOverlay: React.FC<KanaHighlightOverlayProps> = ({
  highlight,
  onClear,
}) => {
  const [rect, setRect] = useState<RectBox | null>(null);

  useEffect(() => {
    if (!highlight) {
      setRect(null);
      return;
    }

    const selector = `[data-kana-target="${highlight.target}"]`;
    const measure = () => {
      const el = document.querySelector<HTMLElement>(selector);
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) {
        setRect(null);
        return;
      }
      const pad = 4;
      setRect({
        top: Math.max(2, r.top - pad),
        left: Math.max(2, r.left - pad),
        width: Math.min(window.innerWidth - 4, r.width + pad * 2),
        height: Math.min(window.innerHeight - 4, r.height + pad * 2),
      });
    };

    const raf = window.requestAnimationFrame(measure);
    const settle = window.setTimeout(measure, 180);
    const clearTimer = window.setTimeout(() => onClear(), 5200);

    const onPointerDown = (e: PointerEvent) => {
      const el = document.querySelector<HTMLElement>(selector);
      if (el && e.target instanceof Node && el.contains(e.target)) {
        onClear();
      }
    };

    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    window.addEventListener('pointerdown', onPointerDown, true);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(settle);
      window.clearTimeout(clearTimer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [highlight, onClear]);

  const showAbove = rect ? rect.top > 38 : false;

  return (
    <AnimatePresence>
      {highlight && rect && (
        <motion.div
          key={`${highlight.target}-${highlight.nonce}`}
          data-testid="kana-highlight-beacon"
          aria-hidden="true"
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow: '0 0 0 2px rgba(232,121,249,0.75), 0 0 24px rgba(139,92,246,0.65)',
          }}
          className="pointer-events-none fixed z-[95] rounded-xl border border-pink-300/90 animate-pulse"
        >
          {highlight.label && (
            <span
              style={{
                ...(showAbove ? { bottom: 'calc(100% + 7px)' } : { top: 'calc(100% + 7px)' }),
                left: Math.min(0, window.innerWidth - rect.left - 180),
              }}
              className="absolute whitespace-nowrap px-2.5 py-0.5 rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-sky-500 text-white text-[10px] font-mono font-semibold shadow-lg"
            >
              Kaṇa → {highlight.label}
            </span>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
