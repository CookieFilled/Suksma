import React, { useState } from 'react';
import { motion } from 'motion/react';

interface BrandMarkProps {
  onClick?: () => void;
  size?: 'header' | 'inline';
}

const PRISM_DOTS = ['#4285F4', '#EA4335', '#FBBC05', '#34A853'] as const;

/**
 * Displays "सूक्ष्म" in Hindi Devanagari script by default and smoothly
 * crossfades/slides into "Sūkṣma" (IAST) on hover or keyboard focus.
 */
export const BrandMark: React.FC<BrandMarkProps> = ({ onClick, size = 'header' }) => {
  const [hovered, setHovered] = useState(false);

  const labelContent = (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
      <span
        aria-hidden="true"
        className="grid grid-cols-2 gap-[2.5px] p-1 rounded-lg bg-white/80 dark:bg-white/10 ring-1 ring-black/[0.06] dark:ring-white/[0.12] shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{
          transform: hovered ? 'rotate(90deg) scale(1.05)' : 'rotate(0deg) scale(1)',
        }}
      >
        {PRISM_DOTS.map((color) => (
          <span
            key={color}
            style={{ backgroundColor: color }}
            className="w-1.5 h-1.5 rounded-full"
          />
        ))}
      </span>

      <span className="relative inline-grid place-items-center min-w-[82px] text-left">
        <motion.span
          lang="hi"
          initial={false}
          animate={{
            opacity: hovered ? 0 : 1,
            y: hovered ? -7 : 0,
          }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="col-start-1 row-start-1 font-devanagari font-bold tracking-normal text-[#1d1d1f] dark:text-[#f5f5f7] leading-none"
        >
          सूक्ष्म
        </motion.span>
        <motion.span
          lang="en"
          initial={false}
          animate={{
            opacity: hovered ? 1 : 0,
            y: hovered ? 0 : 7,
          }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="col-start-1 row-start-1 font-display font-semibold tracking-[-0.025em] brand-suksma-gradient bg-clip-text text-transparent leading-none"
        >
          Sūkṣma
        </motion.span>
      </span>
    </span>
  );

  if (size === 'inline') {
    return (
      <span
        tabIndex={0}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        aria-label="सूक्ष्म · Sūkṣma"
        className="inline-flex items-center cursor-pointer select-none"
      >
        {labelContent}
      </span>
    );
  }

  return (
    <button
      type="button"
      data-testid="brand-mark-btn"
      data-brand-state={hovered ? 'english' : 'hindi'}
      aria-label="सूक्ष्म · Sūkṣma — return to workbench"
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className="group relative inline-flex items-center px-2.5 py-1 -ml-2.5 rounded-full text-[18px] whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4285F4]/50"
    >
      {labelContent}
    </button>
  );
};
