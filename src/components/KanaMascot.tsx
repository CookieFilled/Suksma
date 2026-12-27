import React from 'react';
import { motion } from 'motion/react';

export type KanaMood =
  | 'invite'
  | 'curious'
  | 'look-left'
  | 'look-right'
  | 'look-down'
  | 'excited'
  | 'happy';

interface KanaMascotProps {
  mood?: KanaMood;
  size?: number;
  className?: string;
}

const EYE_OFFSET: Record<KanaMood, { x: number; y: number; tilt: number }> = {
  invite: { x: 0.4, y: -0.2, tilt: -6 },
  curious: { x: 0, y: -1.1, tilt: -9 },
  'look-left': { x: -3.6, y: 0.4, tilt: -6 },
  'look-right': { x: 3.6, y: 0.4, tilt: 6 },
  'look-down': { x: 0, y: 2.8, tilt: 0 },
  excited: { x: 0, y: -0.6, tilt: 5 },
  happy: { x: 0, y: 0, tilt: 0 },
};

/**
 * Kaṇa — Sūkṣma's sleek optical-glass quantum-core mascot (she/her).
 * Pure inline SVG + Motion: zero external assets, zero innerHTML, CSP-safe.
 */
export const KanaMascot: React.FC<KanaMascotProps> = ({
  mood = 'invite',
  size = 48,
  className = '',
}) => {
  const pose = EYE_OFFSET[mood];
  const isHappy = mood === 'happy';
  const isExcited = mood === 'excited' || mood === 'happy';
  const isMini = size <= 24;
  const ringDur = isExcited ? 2.2 : 4.4;
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      role="img"
      aria-label="Kaṇa quantum tour guide"
      className={`shrink-0 overflow-visible select-none ${className}`}
      animate={
        isMini
          ? undefined
          : {
              y: mood === 'happy' ? [0, -3.5, 0] : mood === 'invite' ? [0, -2.6, 0] : [0, -2, 0],
              rotate: pose.tilt,
            }
      }
      transition={{
        y: { duration: isExcited ? 1.65 : 2.6, repeat: Infinity, ease: 'easeInOut' },
        rotate: { type: 'spring', stiffness: 260, damping: 18 },
      }}
      style={{ transformOrigin: '40px 40px' }}
    >
      <defs>
        <radialGradient id={`kana-core-${uid}`} cx="34%" cy="26%" r="74%">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="28%" stopColor="#4f46e5" />
          <stop offset="68%" stopColor="#1e1b4b" />
          <stop offset="100%" stopColor="#090d1a" />
        </radialGradient>
        <radialGradient id={`kana-halo-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={isHappy ? '#34d399' : '#c084fc'} stopOpacity="0.46" />
          <stop offset="60%" stopColor="#38bdf8" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`kana-bow-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f472b6" />
          <stop offset="55%" stopColor="#c084fc" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
      </defs>

      {/* Soft luminous ambient halo */}
      <circle cx="40" cy="40" r="37" fill={`url(#kana-halo-${uid})`} />

      {/* Tilted orbital ring A (-26 deg) */}
      <g transform="rotate(-26 40 40)">
        <ellipse
          cx="40"
          cy="40"
          rx="32"
          ry="11"
          stroke="#7dd3fc"
          strokeOpacity="0.6"
          strokeWidth="1.65"
        />
        <motion.g
          animate={isMini ? undefined : { rotate: 360 }}
          transition={{ duration: ringDur, repeat: Infinity, ease: 'linear' }}
          style={{ transformOrigin: '40px 40px' }}
        >
          <circle cx="72" cy="40" r="3.4" fill="#7dd3fc" />
        </motion.g>
      </g>

      {/* Tilted orbital ring B (+34 deg) */}
      <g transform="rotate(34 40 40)">
        <ellipse
          cx="40"
          cy="40"
          rx="30"
          ry="10.2"
          stroke={isHappy ? '#34d399' : '#e879f9'}
          strokeOpacity="0.54"
          strokeWidth="1.5"
        />
        <motion.g
          animate={isMini ? undefined : { rotate: -360 }}
          transition={{ duration: ringDur * 1.25, repeat: Infinity, ease: 'linear' }}
          style={{ transformOrigin: '40px 40px' }}
        >
          <circle cx="10" cy="40" r="3" fill={isHappy ? '#6ee7b7' : '#f472b6'} />
        </motion.g>
      </g>

      {/* Glossy smoked-glass quantum core */}
      <circle
        cx="40"
        cy="40"
        r="19.5"
        fill={`url(#kana-core-${uid})`}
        stroke="rgba(224,231,255,0.58)"
        strokeWidth="1.15"
      />

      {/* Sleek holographic prism hair-star / bow accent on upper-right rim */}
      <g transform="translate(52.5 23.5) rotate(26)">
        <path
          d="M0 0 C-4.8 -4.2 -8.2 -1.2 -6.8 2.2 C-5.4 5 -1.8 2.8 0 0 Z"
          fill={`url(#kana-bow-${uid})`}
          fillOpacity="0.95"
        />
        <path
          d="M0 0 C4.8 -4.2 8.2 -1.2 6.8 2.2 C5.4 5 1.8 2.8 0 0 Z"
          fill={`url(#kana-bow-${uid})`}
          fillOpacity="0.95"
        />
        <circle cx="0" cy="0.3" r="2.1" fill="#ffffff" />
      </g>

      {/* Top specular glass glint */}
      <ellipse
        cx="33"
        cy="28"
        rx="7.5"
        ry="3.1"
        transform="rotate(-24 33 28)"
        fill="rgba(255,255,255,0.4)"
      />

      {/* Curved dark optical visor plate */}
      <rect
        x="25.5"
        y="31.5"
        width="29"
        height="17"
        rx="8.5"
        fill="#050814"
        fillOpacity="0.88"
        stroke="rgba(192,132,252,0.34)"
        strokeWidth="0.95"
      />

      {/* Expressive eyes, eyelashes, rosy blush & tiny smile */}
      <motion.g
        animate={{ x: pose.x, y: pose.y }}
        transition={{ type: 'spring', stiffness: 360, damping: 24 }}
      >
        {/* Soft holographic blush cheeks */}
        {!isMini && (
          <>
            <ellipse cx="29.6" cy="43.3" rx="2.7" ry="1.35" fill="#fb7185" fillOpacity={isHappy ? '0.68' : '0.45'} />
            <ellipse cx="50.4" cy="43.3" rx="2.7" ry="1.35" fill="#fb7185" fillOpacity={isHappy ? '0.68' : '0.45'} />
          </>
        )}

        {isHappy ? (
          <>
            {/* Joyful smiling ^ ^ eyes with tiny outer lashes */}
            <path d="M30.8 40.4 Q34.2 35.6 37.6 40.4" stroke="#6ee7b7" strokeWidth="2.35" strokeLinecap="round" fill="none" />
            <path d="M30.6 38.7 L28.9 37.4" stroke="#a7f3d0" strokeWidth="1.25" strokeLinecap="round" />
            <path d="M42.4 40.4 Q45.8 35.6 49.2 40.4" stroke="#6ee7b7" strokeWidth="2.35" strokeLinecap="round" fill="none" />
            <path d="M49.4 38.7 L51.1 37.4" stroke="#a7f3d0" strokeWidth="1.25" strokeLinecap="round" />
            {/* Happy open smile */}
            <path d="M37.5 43.1 Q40 45.8 42.5 43.1" stroke="#f9a8d4" strokeWidth="1.4" strokeLinecap="round" fill="none" />
          </>
        ) : mood === 'invite' ? (
          <>
            {/* Left eye open & sparkling (with delicate curved eyelashes + catchlights) */}
            <motion.g
              animate={{ scaleY: [1, 1, 0.14, 1, 1] }}
              transition={{ duration: 4.4, times: [0, 0.56, 0.6, 0.64, 1], repeat: Infinity }}
              style={{ transformOrigin: '34.2px 39.2px' }}
            >
              <rect x="31.5" y="35.3" width="5.4" height="7.6" rx="2.7" fill="#7dd3fc" />
              <circle cx="33.2" cy="37.2" r="1.35" fill="#ffffff" />
              <circle cx="35.3" cy="40.2" r="0.65" fill="#e0f2fe" />
              <path d="M31.9 35.8 L29.7 34.4 M33.3 35.2 L32.2 33.4" stroke="#e0f2fe" strokeWidth="1.2" strokeLinecap="round" />
            </motion.g>
            {/* Right eye playful wink! */}
            <motion.g
              animate={{ scaleY: [1, 0.16, 0.16, 1, 1] }}
              transition={{ duration: 3.4, times: [0, 0.14, 0.34, 0.44, 1], repeat: Infinity }}
              style={{ transformOrigin: '45.8px 39.2px' }}
            >
              <rect x="43.1" y="35.3" width="5.4" height="7.6" rx="2.7" fill="#7dd3fc" />
              <circle cx="44.8" cy="37.2" r="1.35" fill="#ffffff" />
              <circle cx="46.9" cy="40.2" r="0.65" fill="#e0f2fe" />
              <path d="M48.1 35.8 L50.3 34.4 M46.7 35.2 L47.8 33.4" stroke="#e0f2fe" strokeWidth="1.2" strokeLinecap="round" />
            </motion.g>
            {/* Cheeky playful smile */}
            {!isMini && (
              <path d="M37.8 43.3 Q40.2 45.2 42.6 43.0" stroke="#f9a8d4" strokeWidth="1.35" strokeLinecap="round" fill="none" />
            )}
          </>
        ) : (
          <>
            {/* Glossy expressive eyes with eyelashes + starlight catchlights */}
            <g>
              <rect
                x="31.5"
                y="35.3"
                width="5.4"
                height={mood === 'curious' ? 8.1 : 7.6}
                rx="2.7"
                fill={mood === 'excited' ? '#6ee7b7' : '#7dd3fc'}
              />
              <circle cx="33.2" cy="37.2" r="1.35" fill="#ffffff" />
              <circle cx="35.2" cy="40.2" r="0.65" fill="#e0f2fe" />
              <path d="M31.9 35.8 L29.7 34.4 M33.3 35.2 L32.2 33.4" stroke="#e0f2fe" strokeWidth="1.2" strokeLinecap="round" />
            </g>
            <g>
              <rect
                x="43.1"
                y="35.3"
                width="5.4"
                height={mood === 'curious' ? 8.1 : 7.6}
                rx="2.7"
                fill={mood === 'excited' ? '#6ee7b7' : '#7dd3fc'}
              />
              <circle cx="44.8" cy="37.2" r="1.35" fill="#ffffff" />
              <circle cx="46.8" cy="40.2" r="0.65" fill="#e0f2fe" />
              <path d="M48.1 35.8 L50.3 34.4 M46.7 35.2 L47.8 33.4" stroke="#e0f2fe" strokeWidth="1.2" strokeLinecap="round" />
            </g>
            {!isMini && (
              <path
                d={
                  mood === 'curious'
                    ? 'M38.5 43.9 Q40 44.5 41.5 43.7'
                    : mood === 'excited'
                      ? 'M37.4 43.1 Q40 45.7 42.6 43.1'
                      : 'M38 43.4 Q40 44.9 42 43.4'
                }
                stroke="#f9a8d4"
                strokeWidth="1.3"
                strokeLinecap="round"
                fill="none"
              />
            )}
          </>
        )}
      </motion.g>

      {/* Subtle prism sparkle stars when inviting or celebrating */}
      {(isHappy || mood === 'invite') && !isMini && (
        <g>
          {[
            { cx: 14, cy: 17, r: 2.1, c: isHappy ? '#6ee7b7' : '#f472b6', d: 0 },
            { cx: 67, cy: 18, r: 2.3, c: '#7dd3fc', d: 0.25 },
            ...(isHappy
              ? [
                  { cx: 68, cy: 59, r: 2.0, c: '#fbbf24', d: 0.35 },
                  { cx: 13, cy: 61, r: 1.9, c: '#c084fc', d: 0.15 },
                ]
              : []),
          ].map((sp) => (
            <motion.circle
              key={`${sp.cx}-${sp.cy}`}
              cx={sp.cx}
              cy={sp.cy}
              r={sp.r}
              fill={sp.c}
              animate={{ scale: [0.45, 1.3, 0.45], opacity: [0.25, 1, 0.25] }}
              transition={{ duration: 1.6, delay: sp.d, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: `${sp.cx}px ${sp.cy}px` }}
            />
          ))}
        </g>
      )}
    </motion.svg>
  );
};
