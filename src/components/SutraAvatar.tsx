import React from 'react';
import { motion } from 'motion/react';

export type SutraMood = 'idle' | 'working' | 'stern';

interface SutraAvatarProps {
  mood?: SutraMood;
  size?: number;
  className?: string;
}

const PORTRAITS: Record<SutraMood, string> = {
  idle: '/images/sutra-idle.webp',
  working: '/images/sutra-working.webp',
  stern: '/images/sutra-stern.webp',
};

const MOOD_THEME: Record<
  SutraMood,
  {
    ringPrimary: string;
    ringSecondary: string;
    electronA: string;
    electronB: string;
    haloA: string;
    haloB: string;
    bezel: string;
    dot: string;
    spinDur: number;
  }
> = {
  idle: {
    ringPrimary: '#34d399',
    ringSecondary: '#38bdf8',
    electronA: '#6ee7b7',
    electronB: '#7dd3fc',
    haloA: 'rgba(16,185,129,0.42)',
    haloB: 'rgba(56,189,248,0.16)',
    bezel: 'rgba(52,211,153,0.68)',
    dot: '#10b981',
    spinDur: 7.4,
  },
  working: {
    ringPrimary: '#22d3ee',
    ringSecondary: '#34d399',
    electronA: '#a5f3fc',
    electronB: '#6ee7b7',
    haloA: 'rgba(34,211,238,0.58)',
    haloB: 'rgba(16,185,129,0.28)',
    bezel: 'rgba(34,211,238,0.9)',
    dot: '#22d3ee',
    spinDur: 2.3,
  },
  stern: {
    ringPrimary: '#fb7185',
    ringSecondary: '#f59e0b',
    electronA: '#fda4af',
    electronB: '#fcd34d',
    haloA: 'rgba(244,63,94,0.46)',
    haloB: 'rgba(245,158,11,0.2)',
    bezel: 'rgba(251,113,133,0.82)',
    dot: '#fb7185',
    spinDur: 5.2,
  },
};

function ellipseKeyframes(rx: number, ry: number, steps = 24, dir: 1 | -1 = 1) {
  const cx: number[] = [];
  const cy: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (dir * i * 2 * Math.PI) / steps;
    cx.push(Number((50 + rx * Math.cos(theta)).toFixed(2)));
    cy.push(Number((50 + ry * Math.sin(theta)).toFixed(2)));
  }
  return { cx, cy };
}

const ORBIT_A_KF = ellipseKeyframes(46, 16.5, 24, 1);
const ORBIT_B_KF = ellipseKeyframes(44, 15, 24, -1);

/**
 * Sūtra — high-detail 3-mood cross-fading WebP portrait wrapped in live
 * split-depth back/front Motion SVG orbital rings, glass sheen, and state aura.
 */
export const SutraAvatar: React.FC<SutraAvatarProps> = ({
  mood = 'idle',
  size = 44,
  className = '',
}) => {
  const theme = MOOD_THEME[mood];
  const isMini = size <= 24;
  const isLarge = size >= 64;
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');

  // Inner circular portrait occupies ~74% of outer SVG box so 3D rings sweep freely around her.
  const corePct = isMini ? 92 : 74;
  const coreOffsetPct = (100 - corePct) / 2;
  const electronAR = isLarge ? 3.2 : 3.8;
  const electronBR = isLarge ? 2.6 : 3.2;

  const renderOrbitingElectrons = () => (
    <>
      <g transform="rotate(-24 50 50)">
        <motion.circle
          r={electronAR * 1.95}
          fill={theme.electronA}
          fillOpacity="0.24"
          animate={{ cx: ORBIT_A_KF.cx, cy: ORBIT_A_KF.cy }}
          transition={{ duration: theme.spinDur, repeat: Infinity, ease: 'linear' }}
        />
        <motion.circle
          r={electronAR}
          fill={theme.electronA}
          style={{ filter: `drop-shadow(0 0 4px ${theme.electronA})` }}
          animate={{ cx: ORBIT_A_KF.cx, cy: ORBIT_A_KF.cy }}
          transition={{ duration: theme.spinDur, repeat: Infinity, ease: 'linear' }}
        />
      </g>
      <g transform="rotate(28 50 50)">
        <motion.circle
          r={electronBR * 1.95}
          fill={theme.electronB}
          fillOpacity="0.22"
          animate={{ cx: ORBIT_B_KF.cx, cy: ORBIT_B_KF.cy }}
          transition={{ duration: theme.spinDur * 1.35, repeat: Infinity, ease: 'linear' }}
        />
        <motion.circle
          r={electronBR}
          fill={theme.electronB}
          style={{ filter: `drop-shadow(0 0 4px ${theme.electronB})` }}
          animate={{ cx: ORBIT_B_KF.cx, cy: ORBIT_B_KF.cy }}
          transition={{ duration: theme.spinDur * 1.35, repeat: Infinity, ease: 'linear' }}
        />
      </g>
    </>
  );

  return (
    <motion.div
      role="img"
      aria-label={`Sūtra (${mood})`}
      style={{ width: size, height: size }}
      className={`relative shrink-0 select-none overflow-visible ${className}`}
      animate={
        isLarge
          ? { y: mood === 'working' ? [-1.5, 1.5, -1.5] : [-2, 2, -2] }
          : undefined
      }
      transition={
        isLarge
          ? { duration: mood === 'working' ? 2.4 : 4.2, repeat: Infinity, ease: 'easeInOut' }
          : undefined
      }
    >
      {/* Layer 1: State-reactive ambient halo */}
      {!isMini && (
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle, ${theme.haloA} 0%, ${theme.haloB} 46%, transparent 72%)`,
          }}
          className={`pointer-events-none absolute -inset-[18%] rounded-full blur-md transition-all duration-500 ${
            mood === 'working' ? 'opacity-100 scale-105' : 'opacity-80'
          }`}
        />
      )}

      {/* Layer 2: Back orbital arcs + upper-arc electrons (sit BEHIND the portrait so face stays unobstructed) */}
      {!isMini && (
        <svg
          viewBox="0 0 100 100"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
        >
          <defs>
            <clipPath id={`sutra-back-${uid}`}>
              <rect x="-24" y="-24" width="148" height="74" />
            </clipPath>
          </defs>
          <g clipPath={`url(#sutra-back-${uid})`}>
            <g transform="rotate(-24 50 50)">
              <ellipse
                cx="50"
                cy="50"
                rx="46"
                ry="16.5"
                stroke={theme.ringPrimary}
                strokeOpacity={mood === 'working' ? '0.8' : '0.48'}
                strokeWidth="1.5"
              />
            </g>
            <g transform="rotate(28 50 50)">
              <ellipse
                cx="50"
                cy="50"
                rx="44"
                ry="15"
                stroke={theme.ringSecondary}
                strokeOpacity="0.38"
                strokeWidth="1.2"
              />
            </g>
            {renderOrbitingElectrons()}
          </g>
        </svg>
      )}

      {/* Layer 3: Precision dashed calibration ring when large (spins cleanly while working) */}
      {isLarge && (
        <motion.svg
          viewBox="0 0 100 100"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[6%] w-[112%] h-[112%]"
          animate={{ rotate: mood === 'working' ? 360 : 90 }}
          transition={
            mood === 'working'
              ? { duration: 10, repeat: Infinity, ease: 'linear' }
              : { duration: 1.2, ease: 'easeOut' }
          }
        >
          <circle
            cx="50"
            cy="50"
            r="46"
            stroke={theme.ringPrimary}
            strokeOpacity={mood === 'working' ? '0.6' : '0.26'}
            strokeWidth="0.9"
            strokeDasharray="4 6"
          />
        </motion.svg>
      )}

      {/* Layer 4: Circular dark-glass portrait frame with 0 ms stacked opacity cross-fade */}
      <div
        style={{
          top: `${coreOffsetPct}%`,
          left: `${coreOffsetPct}%`,
          width: `${corePct}%`,
          height: `${corePct}%`,
          boxShadow: `0 0 0 1.4px ${theme.bezel}, 0 8px 24px -8px rgba(0,0,0,0.75)`,
        }}
        className="absolute rounded-full overflow-hidden bg-[#060d12] transition-shadow duration-500"
      >
        {(['idle', 'working', 'stern'] as const).map((m) => (
          <img
            key={m}
            src={PORTRAITS[m]}
            alt=""
            aria-hidden="true"
            decoding="async"
            loading="eager"
            style={{
              opacity: mood === m ? 1 : 0,
              transform:
                mood === m && mood === 'working' ? 'scale(1.13)' : 'scale(1.09)',
            }}
            className="absolute inset-0 w-full h-full object-cover object-[50%_20%] transition-all duration-300 ease-out"
          />
        ))}

        {/* Subtle glossy upper-rim reflection */}
        <div
          aria-hidden="true"
          style={{
            background:
              'linear-gradient(155deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 38%)',
          }}
          className="pointer-events-none absolute inset-0"
        />

        {/* Diagonal holographic scan sheen sweeping across while computing */}
        {mood === 'working' && !isMini && (
          <motion.div
            aria-hidden="true"
            initial={{ x: '-140%' }}
            animate={{ x: '220%' }}
            transition={{ duration: 1.7, repeat: Infinity, ease: 'easeInOut', repeatDelay: 0.4 }}
            style={{
              background:
                'linear-gradient(105deg, transparent 20%, rgba(165,243,252,0.34) 50%, transparent 80%)',
            }}
            className="pointer-events-none absolute inset-0 w-full h-full"
          />
        )}
      </div>

      {/* Layer 5: Front orbital arcs + lower-arc electrons sweeping IN FRONT of collar/shoulders */}
      {!isMini && (
        <svg
          viewBox="0 0 100 100"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
        >
          <defs>
            <clipPath id={`sutra-front-${uid}`}>
              <rect x="-24" y="50" width="148" height="74" />
            </clipPath>
          </defs>
          <g clipPath={`url(#sutra-front-${uid})`}>
            <g transform="rotate(-24 50 50)">
              <ellipse
                cx="50"
                cy="50"
                rx="46"
                ry="16.5"
                stroke={theme.ringPrimary}
                strokeOpacity={mood === 'working' ? '0.92' : '0.7'}
                strokeWidth="1.7"
              />
            </g>
            <g transform="rotate(28 50 50)">
              <ellipse
                cx="50"
                cy="50"
                rx="44"
                ry="15"
                stroke={theme.ringSecondary}
                strokeOpacity="0.62"
                strokeWidth="1.35"
              />
            </g>
            {renderOrbitingElectrons()}
          </g>
        </svg>
      )}

      {/* Subtle corner status pip on large sizes */}
      {isLarge && (
        <span
          aria-hidden="true"
          style={{ backgroundColor: theme.dot, boxShadow: `0 0 10px ${theme.dot}` }}
          className={`absolute bottom-[10%] right-[12%] w-3 h-3 rounded-full border-2 border-white dark:border-[#0b1220] transition-colors duration-300 ${
            mood === 'working' ? 'animate-pulse' : ''
          }`}
        />
      )}
    </motion.div>
  );
};
