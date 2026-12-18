import React, { useState } from 'react';
import { motion } from 'motion/react';

interface BrandMarkProps {
  onClick?: () => void;
  size?: 'header' | 'inline';
}

const PRISM_DOTS = ['#3794ff', '#4ec9b0', '#dcdcaa', '#c586c0'] as const;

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
        className="grid grid-cols-2 gap-[2px] p-[3px] rounded-[4px] bg-[#ececec] dark:bg-[#252526] border border-[#cecece] dark:border-[#3c3c3c] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{
          transform: hovered ? 'rotate(90deg) scale(1.04)' : 'rotate(0deg) scale(1)',
        }}
      >
        {PRISM_DOTS.map((color) => (
          <span
            key={color}
            style={{ backgroundColor: color }}
            className="w-1 h-1 rounded-[1px]"
          />
        ))}
      </span>

      <span className="relative inline-grid place-items-center min-w-[66px] text-left">
        <motion.span
          lang="hi"
          initial={false}
          animate={{
            opacity: hovered ? 0 : 1,
            y: hovered ? -5 : 0,
          }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="col-start-1 row-start-1 font-devanagari font-bold tracking-normal text-[#1f2328] dark:text-[#cccccc] leading-none"
        >
          सूक्ष्म
        </motion.span>
        <motion.span
          lang="en"
          initial={false}
          animate={{
            opacity: hovered ? 1 : 0,
            y: hovered ? 0 : 5,
          }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="col-start-1 row-start-1 font-display font-semibold tracking-[-0.02em] brand-suksma-gradient bg-clip-text text-transparent leading-none"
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
      className="group relative inline-flex items-center px-2 py-1 rounded text-[13px] whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#e8e8e8] dark:hover:bg-[#2a2d2e] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#0078d4]"
    >
      {labelContent}
    </button>
  );
};
