import React, { useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { REVEAL_CONFIG } from '../motion/config';
import { splitWords } from '../motion/physics';
import { useMotionEngine } from '../motion/SmoothScrollProvider';

gsap.registerPlugin(ScrollTrigger);

interface MaskedTextProps {
  as?: 'h1' | 'h2' | 'h3' | 'p';
  text: string;
  className?: string;
  /** Play reveal immediately on mount (recommended for above-the-fold hero display titles). */
  immediate?: boolean;
  delay?: number;
}

/**
 * Splits a headline into overflow-clipped word masks that lift upward from yPercent: 110
 * with a subtle skew/rotate settle using only GPU-composited properties (transform, opacity).
 * Preserves an intact screen-reader heading node for clean accessibility semantics.
 */
export const MaskedText: React.FC<MaskedTextProps> = ({
  as: Tag = 'h2',
  text,
  className = '',
  immediate = false,
  delay = 0,
}) => {
  const containerRef = useRef<HTMLElement | null>(null);
  const { reducedMotion } = useMotionEngine();
  const words = useMemo(() => splitWords(text), [text]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const wordNodes = el.querySelectorAll<HTMLElement>('[data-masked-word]');
    if (wordNodes.length === 0) return;

    if (reducedMotion) {
      gsap.set(wordNodes, { clearProps: 'transform,opacity,willChange' });
      return;
    }

    const ctx = gsap.context(() => {
      const animVars: gsap.TweenVars = {
        yPercent: 0,
        skewY: 0,
        rotate: 0,
        opacity: 1,
        duration: REVEAL_CONFIG.duration,
        stagger: REVEAL_CONFIG.stagger,
        ease: REVEAL_CONFIG.ease,
        delay,
        clearProps: 'willChange',
      };

      if (!immediate) {
        animVars.scrollTrigger = {
          trigger: el,
          start: REVEAL_CONFIG.triggerStart,
          once: true,
        };
      }

      gsap.fromTo(
        wordNodes,
        {
          yPercent: REVEAL_CONFIG.yPercent,
          skewY: REVEAL_CONFIG.skewY,
          rotate: REVEAL_CONFIG.rotate,
          opacity: 0.001,
          willChange: 'transform, opacity',
        },
        animVars
      );
    }, el);

    return () => {
      ctx.revert();
    };
  }, [immediate, delay, reducedMotion, text]);

  return (
    <Tag
      ref={containerRef as React.RefObject<never>}
      className={className}
      data-masked-reveal="true"
    >
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="inline">
        {words.map((word, index) => (
          <React.Fragment key={`${word}-${index}`}>
            {/* Vertical padding with matched negative margin protects descenders during clipping */}
            <span className="inline-block overflow-hidden align-bottom py-[0.08em] -my-[0.08em]">
              <span data-masked-word className="inline-block origin-bottom-left">
                {word}
              </span>
            </span>
            {index < words.length - 1 ? ' ' : ''}
          </React.Fragment>
        ))}
      </span>
    </Tag>
  );
};
