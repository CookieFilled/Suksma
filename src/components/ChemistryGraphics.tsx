import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';

type Elem = 'C' | 'O' | 'H';

interface AtomNode {
  x: number;
  y: number;
  el: Elem;
  r: number;
  show: boolean;
}

interface BondEdge {
  a: number;
  b: number;
  order: 1 | 2;
  dashed?: boolean;
}

interface MorphMoleculeSpec {
  id: 'water' | 'acetone' | 'benzene' | 'methane';
  label: string;
  formula: string;
  pointGroup: string;
  note: string;
  accent: string;
  showAromaticRing?: boolean;
  dipole?: { x1: number; y1: number; x2: number; y2: number; label: string };
  atoms: AtomNode[];
  bonds: BondEdge[];
}

const ELEM_STYLE: Record<Elem, { fill: string; stroke: string; text: string }> = {
  O: { fill: 'url(#chem-grad-o)', stroke: 'rgba(255,255,255,0.45)', text: '#ffffff' },
  C: { fill: 'url(#chem-grad-c)', stroke: 'rgba(255,255,255,0.32)', text: '#f8fafc' },
  H: { fill: 'url(#chem-grad-h)', stroke: 'rgba(148,163,184,0.6)', text: '#0f172a' },
};

const CX = 210;
const CY = 158;

// 12 reusable atom slots so atoms smoothly glide & morph between Water, Acetone, Benzene, and Methane.
const hidden = (x = CX, y = CY, el: Elem = 'H'): AtomNode => ({ x, y, el, r: 0, show: false });

const MORPH_MOLECULES: MorphMoleculeSpec[] = [
  {
    id: 'water',
    label: 'Water',
    formula: 'H₂O',
    pointGroup: 'C₂v · 104.5°',
    note: 'Bent polar · μ = 1.85 D',
    accent: '#38bdf8',
    dipole: { x1: CX, y1: CY - 24, x2: CX, y2: CY - 84, label: 'μ = 1.85 D' },
    atoms: [
      { x: CX, y: CY - 24, el: 'O', r: 28, show: true },
      { x: CX - 72, y: CY + 36, el: 'H', r: 17, show: true },
      { x: CX + 72, y: CY + 36, el: 'H', r: 17, show: true },
      hidden(CX - 30, CY - 55, 'C'),
      hidden(CX + 30, CY - 55, 'C'),
      hidden(CX, CY + 20, 'C'),
      hidden(CX - 40, CY + 20),
      hidden(CX + 40, CY + 20),
      hidden(CX - 70, CY - 10),
      hidden(CX + 70, CY - 10),
      hidden(CX - 25, CY + 60),
      hidden(CX + 25, CY + 60),
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 0, b: 2, order: 1 },
    ],
  },
  {
    id: 'acetone',
    label: 'Acetone',
    formula: 'CH₃COCH₃',
    pointGroup: 'C₂v · C=O Carbonyl',
    note: 'Polar ketone · μ = 2.88 D',
    accent: '#fb7185',
    dipole: { x1: CX, y1: CY - 58, x2: CX, y2: CY - 104, label: 'C=O π*' },
    atoms: [
      { x: CX, y: CY - 58, el: 'O', r: 24, show: true }, // 0 carbonyl O
      { x: CX - 122, y: CY + 42, el: 'H', r: 13, show: true }, // 1
      { x: CX + 122, y: CY + 42, el: 'H', r: 13, show: true }, // 2
      { x: CX, y: CY + 12, el: 'C', r: 23, show: true }, // 3 central C
      { x: CX - 72, y: CY + 54, el: 'C', r: 20, show: true }, // 4 left methyl C
      { x: CX + 72, y: CY + 54, el: 'C', r: 20, show: true }, // 5 right methyl C
      { x: CX - 76, y: CY + 108, el: 'H', r: 13, show: true }, // 6
      { x: CX + 76, y: CY + 108, el: 'H', r: 13, show: true }, // 7
      { x: CX - 110, y: CY + 6, el: 'H', r: 13, show: true }, // 8
      { x: CX + 110, y: CY + 6, el: 'H', r: 13, show: true }, // 9
      hidden(CX - 36, CY + 82),
      hidden(CX + 36, CY + 82),
    ],
    bonds: [
      { a: 3, b: 0, order: 2 },
      { a: 3, b: 4, order: 1 },
      { a: 3, b: 5, order: 1 },
      { a: 4, b: 1, order: 1 },
      { a: 4, b: 6, order: 1 },
      { a: 4, b: 8, order: 1 },
      { a: 5, b: 2, order: 1 },
      { a: 5, b: 7, order: 1 },
      { a: 5, b: 9, order: 1 },
    ],
  },
  {
    id: 'benzene',
    label: 'Benzene',
    formula: 'C₆H₆',
    pointGroup: 'D₆h · Aromatic π',
    note: 'Delocalized sextet · μ = 0.00 D',
    accent: '#818cf8',
    showAromaticRing: true,
    atoms: [
      // 6 Ring Carbons (indices 0..5)
      ...Array.from({ length: 6 }, (_, i): AtomNode => {
        const ang = (Math.PI / 3) * i - Math.PI / 2;
        return { x: CX + Math.cos(ang) * 66, y: CY + Math.sin(ang) * 66, el: 'C', r: 19, show: true };
      }),
      // 6 Outer Hydrogens (indices 6..11)
      ...Array.from({ length: 6 }, (_, i): AtomNode => {
        const ang = (Math.PI / 3) * i - Math.PI / 2;
        return { x: CX + Math.cos(ang) * 114, y: CY + Math.sin(ang) * 114, el: 'H', r: 12.5, show: true };
      }),
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 1, b: 2, order: 1 },
      { a: 2, b: 3, order: 1 },
      { a: 3, b: 4, order: 1 },
      { a: 4, b: 5, order: 1 },
      { a: 5, b: 0, order: 1 },
      { a: 0, b: 6, order: 1 },
      { a: 1, b: 7, order: 1 },
      { a: 2, b: 8, order: 1 },
      { a: 3, b: 9, order: 1 },
      { a: 4, b: 10, order: 1 },
      { a: 5, b: 11, order: 1 },
    ],
  },
  {
    id: 'methane',
    label: 'Methane',
    formula: 'CH₄',
    pointGroup: 'T_d · 109.5°',
    note: 'Tetrahedral · μ = 0.00 D',
    accent: '#34d399',
    atoms: [
      { x: CX, y: CY, el: 'C', r: 27, show: true }, // 0 center C
      { x: CX, y: CY - 84, el: 'H', r: 16, show: true }, // 1 top
      { x: CX - 80, y: CY + 42, el: 'H', r: 16, show: true }, // 2 left-front
      { x: CX + 80, y: CY + 42, el: 'H', r: 16, show: true }, // 3 right-front
      { x: CX + 34, y: CY - 34, el: 'H', r: 14, show: true }, // 4 back-wedge
      hidden(CX - 34, CY + 24, 'C'),
      hidden(CX, CY - 50),
      hidden(CX - 48, CY + 24),
      hidden(CX + 48, CY + 24),
      hidden(CX + 18, CY - 24),
      hidden(CX - 18, CY + 54),
      hidden(CX + 18, CY + 54),
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
      { a: 0, b: 4, order: 1, dashed: true },
    ],
  },
];

const SPRING = { type: 'spring', stiffness: 105, damping: 18, mass: 0.9 } as const;

export const HeroMoleculeMorph: React.FC = () => {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % MORPH_MOLECULES.length);
    }, 3200);
    return () => window.clearInterval(id);
  }, [paused]);

  const mol = MORPH_MOLECULES[index];

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative w-full max-w-[490px] mx-auto rounded-3xl border border-black/[0.1] dark:border-white/[0.14] bg-white/55 dark:bg-[#0f1422]/65 backdrop-blur-2xl shadow-[0_28px_80px_-24px_rgba(37,99,235,0.28)] overflow-hidden"
    >
      {/* Subtle top prism aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full blur-3xl opacity-35 transition-colors duration-700"
        style={{ backgroundColor: mol.accent }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 w-56 h-56 rounded-full blur-3xl opacity-20 bg-[#4285F4]"
      />

      {/* Top micro header */}
      <div className="relative px-4 pt-3.5 pb-1 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[10.5px] font-mono uppercase tracking-wider text-[#5c6370] dark:text-[#94a3b8]">
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full ${paused ? 'bg-amber-400' : 'animate-pulse'}`}
            style={paused ? undefined : { backgroundColor: mol.accent }}
          />
          {paused ? 'Paused · hover out to resume' : 'Live Molecular Morph'}
        </div>
        <span className="text-[10.5px] font-mono text-[#475569] dark:text-[#cbd5e1] px-2 py-0.5 rounded-full border border-black/[0.08] dark:border-white/[0.1] bg-white/60 dark:bg-white/[0.05]">
          {mol.pointGroup}
        </span>
      </div>

      {/* Animated Morphing SVG Stage */}
      <div className="relative px-2 py-1">
        <svg
          viewBox="0 0 420 316"
          role="img"
          aria-label={`Animated molecular diagram morphing into ${mol.label} (${mol.formula})`}
          className="w-full h-auto block select-none"
        >
          <defs>
            <radialGradient id="chem-grad-o" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#ff8a7a" />
              <stop offset="55%" stopColor="#ef4444" />
              <stop offset="100%" stopColor="#991b1b" />
            </radialGradient>
            <radialGradient id="chem-grad-c" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#94a3b8" />
              <stop offset="55%" stopColor="#475569" />
              <stop offset="100%" stopColor="#1e293b" />
            </radialGradient>
            <radialGradient id="chem-grad-h" cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#e2e8f0" />
              <stop offset="100%" stopColor="#94a3b8" />
            </radialGradient>
          </defs>

          {/* Soft orbiting electron rings */}
          <motion.g
            style={{ originX: `${CX}px`, originY: `${CY}px` }}
            animate={{ rotate: 360 }}
            transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
          >
            <ellipse
              cx={CX}
              cy={CY}
              rx={158}
              ry={62}
              transform={`rotate(-22 ${CX} ${CY})`}
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              strokeDasharray="4 7"
              className="text-[#4285F4]/25 dark:text-[#7dd3fc]/20"
            />
            <circle cx={CX + 146} cy={CY - 58} r={3.5} fill={mol.accent} opacity="0.85" />
          </motion.g>

          <motion.g
            style={{ originX: `${CX}px`, originY: `${CY}px` }}
            animate={{ rotate: -360 }}
            transition={{ duration: 36, repeat: Infinity, ease: 'linear' }}
          >
            <ellipse
              cx={CX}
              cy={CY}
              rx={150}
              ry={58}
              transform={`rotate(26 ${CX} ${CY})`}
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              strokeDasharray="2 8"
              className="text-[#8b5cf6]/25 dark:text-[#a78bfa]/20"
            />
            <circle cx={CX - 134} cy={CY - 64} r={3} fill="#34d399" opacity="0.8" />
          </motion.g>

          {/* Benzene glowing aromatic pi ring */}
          <motion.circle
            cx={CX}
            cy={CY}
            r={39}
            fill="none"
            stroke="#818cf8"
            strokeWidth="3.5"
            strokeDasharray="10 6"
            initial={false}
            animate={{
              opacity: mol.showAromaticRing ? 0.78 : 0,
              scale: mol.showAromaticRing ? 1 : 0.4,
            }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            style={{ originX: `${CX}px`, originY: `${CY}px` }}
          />

          {/* Dynamic covalent bonds */}
          {mol.bonds.map((bond, i) => {
            const a = mol.atoms[bond.a];
            const b = mol.atoms[bond.b];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const nx = (-dy / len) * 5;
            const ny = (dx / len) * 5;

            if (bond.order === 2) {
              return (
                <g key={`${mol.id}-b-${i}`}>
                  <motion.line
                    initial={{ opacity: 0 }}
                    animate={{ x1: a.x + nx, y1: a.y + ny, x2: b.x + nx, y2: b.y + ny, opacity: 0.9 }}
                    transition={SPRING}
                    stroke="currentColor"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    className="text-[#475569]/75 dark:text-[#cbd5e1]/80"
                  />
                  <motion.line
                    initial={{ opacity: 0 }}
                    animate={{ x1: a.x - nx, y1: a.y - ny, x2: b.x - nx, y2: b.y - ny, opacity: 0.9 }}
                    transition={SPRING}
                    stroke={mol.accent}
                    strokeWidth="4"
                    strokeLinecap="round"
                    opacity="0.85"
                  />
                </g>
              );
            }

            return (
              <motion.line
                key={`${mol.id}-b-${i}`}
                initial={{ opacity: 0 }}
                animate={{ x1: a.x, y1: a.y, x2: b.x, y2: b.y, opacity: bond.dashed ? 0.55 : 0.85 }}
                transition={SPRING}
                stroke="currentColor"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={bond.dashed ? '6 6' : undefined}
                className="text-[#64748b]/75 dark:text-[#cbd5e1]/75"
              />
            );
          })}

          {/* Dipole / carbonyl vector indicator */}
          {mol.dipole && (
            <motion.g
              key={`dip-${mol.id}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 0.92, y: 0 }}
              transition={{ duration: 0.45, delay: 0.15 }}
            >
              <line
                x1={mol.dipole.x1}
                y1={mol.dipole.y1}
                x2={mol.dipole.x2}
                y2={mol.dipole.y2}
                stroke={mol.accent}
                strokeWidth="2.5"
                strokeDasharray="4 4"
                strokeLinecap="round"
              />
              <circle cx={mol.dipole.x2} cy={mol.dipole.y2} r="3.5" fill={mol.accent} />
              <text
                x={mol.dipole.x2 + 10}
                y={mol.dipole.y2 + 4}
                fill={mol.accent}
                fontSize="11"
                fontFamily="IBM Plex Mono, monospace"
                fontWeight="600"
              >
                {mol.dipole.label}
              </text>
            </motion.g>
          )}

          {/* 12 Smoothly Morphing Atoms */}
          {mol.atoms.map((atom, i) => {
            const st = ELEM_STYLE[atom.el];
            return (
              <motion.g
                key={`atom-${i}`}
                initial={false}
                animate={{
                  x: atom.x,
                  y: atom.y,
                  scale: atom.show ? 1 : 0,
                  opacity: atom.show ? 1 : 0,
                }}
                transition={SPRING}
              >
                <circle r={atom.r + 6} fill={st.fill} opacity={atom.el === 'H' ? 0.1 : 0.18} />
                <motion.circle
                  initial={false}
                  animate={{ r: atom.r || 1 }}
                  transition={SPRING}
                  fill={st.fill}
                  stroke={st.stroke}
                  strokeWidth="1.2"
                />
                {atom.show && atom.r >= 13 && (
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={st.text}
                    fontSize={atom.r >= 22 ? '14' : '9.5'}
                    fontFamily="IBM Plex Mono, monospace"
                    fontWeight="700"
                  >
                    {atom.el}
                  </text>
                )}
              </motion.g>
            );
          })}
        </svg>
      </div>

      {/* Bottom molecule pill switcher + live descriptor */}
      <div className="relative px-4 pb-4 pt-2 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <span className="text-base font-display font-bold text-[#0f172a] dark:text-white">
              {mol.label}
            </span>
            <span className="ml-2 text-xs font-mono font-semibold" style={{ color: mol.accent }}>
              {mol.formula}
            </span>
          </div>
          <span className="text-[10.5px] font-mono text-[#5c6370] dark:text-[#94a3b8]">
            {mol.note}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="Choose hero molecule">
          {MORPH_MOLECULES.map((item, idx) => {
            const active = idx === index;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setIndex(idx)}
                className={`relative py-1 px-1.5 rounded-lg text-[10.5px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#0f172a] dark:text-white font-semibold'
                    : 'text-[#64748b] dark:text-[#94a3b8] hover:text-[#0f172a] dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="hero-mol-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg border border-black/[0.1] dark:border-white/[0.16] bg-white/80 dark:bg-white/[0.1] -z-10"
                  />
                )}
                {item.id === 'acetone' ? 'Acetone' : item.formula}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/** Subtle animated orbital-lobe illustration for Beat 2 (Physics) */
export const OrbitalLobeGraphic: React.FC = () => (
  <svg
    viewBox="0 0 180 120"
    aria-hidden="true"
    className="w-40 h-28 shrink-0 select-none"
  >
    <defs>
      <radialGradient id="lobe-pos" cx="40%" cy="35%" r="70%">
        <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.9" />
        <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.3" />
      </radialGradient>
      <radialGradient id="lobe-neg" cx="40%" cy="35%" r="70%">
        <stop offset="0%" stopColor="#fb7185" stopOpacity="0.9" />
        <stop offset="100%" stopColor="#be123c" stopOpacity="0.3" />
      </radialGradient>
    </defs>
    <motion.ellipse
      cx="62"
      cy="60"
      rx="38"
      ry="24"
      fill="url(#lobe-pos)"
      animate={{ rx: [36, 40, 36], ry: [22, 26, 22] }}
      transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
    />
    <motion.ellipse
      cx="118"
      cy="60"
      rx="38"
      ry="24"
      fill="url(#lobe-neg)"
      animate={{ rx: [40, 36, 40], ry: [26, 22, 26] }}
      transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
    />
    <line x1="90" y1="14" x2="90" y2="106" stroke="currentColor" strokeDasharray="3 4" className="text-[#94a3b8]/55" />
    <circle cx="90" cy="60" r="5" fill="#f8fafc" stroke="#475569" strokeWidth="1.5" />
    <text x="58" y="64" fill="#eff6ff" fontSize="13" fontWeight="700" fontFamily="IBM Plex Mono, monospace">+</text>
    <text x="115" y="64" fill="#fff1f2" fontSize="13" fontWeight="700" fontFamily="IBM Plex Mono, monospace">−</text>
  </svg>
);

/** Animated covalent signal-flow diagram for Beat 1 (Multi-Agent Network) */
export const AgentNetworkGraphic: React.FC = () => (
  <svg
    viewBox="0 0 680 120"
    role="img"
    aria-label="Multi-agent handoff network linking Quantum Coordinator to specialists and CiteGuard Desk"
    className="w-full h-auto max-h-[120px] select-none"
  >
    {[
      { d: 'M140,60 C215,60 225,23 305,23', color: '#10b981', delay: 0 },
      { d: 'M140,60 L305,60', color: '#f59e0b', delay: 0.7 },
      { d: 'M140,60 C215,60 225,95 305,95', color: '#8b5cf6', delay: 1.4, dashed: true },
      { d: 'M435,23 C495,23 505,60 556,60', color: '#38bdf8', delay: 0.35 },
      { d: 'M435,60 L556,60', color: '#34a853', delay: 1.05 },
    ].map((edge, idx) => (
      <g key={idx}>
        <path
          d={edge.d}
          fill="none"
          stroke={edge.color}
          strokeWidth="2"
          strokeOpacity="0.4"
          strokeDasharray={edge.dashed ? '5 5' : undefined}
        />
        <motion.circle
          r="4"
          fill={edge.color}
          initial={{ offsetDistance: '0%', opacity: 0 }}
          animate={{ offsetDistance: ['0%', '100%'], opacity: [0, 1, 1, 0] }}
          transition={{ duration: 2.6, repeat: Infinity, delay: edge.delay, ease: 'easeInOut' }}
          style={{ offsetPath: `path('${edge.d}')` }}
        />
      </g>
    ))}

    {/* Coordinator */}
    <rect x="20" y="40" width="120" height="40" rx="10" fill="rgba(66,133,244,0.16)" stroke="#4285F4" strokeWidth="1.5" />
    <text x="80" y="64" textAnchor="middle" fill="currentColor" fontSize="11.5" fontFamily="IBM Plex Mono, monospace" fontWeight="600" className="text-[#0f172a] dark:text-white">
      Coordinator
    </text>

    {/* Specialists */}
    {[
      { y: 6, label: 'Calculation', color: '#10b981', fill: 'rgba(16,185,129,0.14)' },
      { y: 42, label: 'Benchmark', color: '#f59e0b', fill: 'rgba(245,158,11,0.14)' },
      { y: 78, label: 'CiteGuard Peer', color: '#8b5cf6', fill: 'rgba(139,92,246,0.14)' },
    ].map((n) => (
      <g key={n.label}>
        <rect x="305" y={n.y} width="130" height="34" rx="9" fill={n.fill} stroke={n.color} strokeWidth="1.4" />
        <text x="370" y={n.y + 21} textAnchor="middle" fill="currentColor" fontSize="11" fontFamily="IBM Plex Mono, monospace" fontWeight="600" className="text-[#0f172a] dark:text-white">
          {n.label}
        </text>
      </g>
    ))}

    {/* Grounded engine */}
    <rect x="556" y="40" width="108" height="40" rx="10" fill="rgba(56,189,248,0.15)" stroke="#38bdf8" strokeWidth="1.5" />
    <text x="610" y="64" textAnchor="middle" fill="currentColor" fontSize="11" fontFamily="IBM Plex Mono, monospace" fontWeight="600" className="text-[#0f172a] dark:text-white">
      PySCF + PDF
    </text>
  </svg>
);

/** Miniature animated 2D HOMO/LUMO contour slice preview for Beat 3 (Reports) */
export const ContourReportGraphic: React.FC = () => (
  <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-white/80 dark:bg-[#0b101b]/80 p-3 flex flex-col gap-2 w-full sm:w-56 shrink-0">
    <div className="flex items-center justify-between text-[9.5px] font-mono text-[#64748b] dark:text-[#94a3b8]">
      <span>2D HOMO CONTOUR</span>
      <span className="text-emerald-600 dark:text-emerald-400">z = 0.00 Å</span>
    </div>
    <svg viewBox="0 0 200 100" aria-hidden="true" className="w-full h-auto rounded-md bg-slate-50 dark:bg-[#0f172a]">
      {[36, 26, 16].map((r, i) => (
        <motion.ellipse
          key={`pos-${r}`}
          cx="66"
          cy="50"
          rx={r}
          ry={r * 0.72}
          fill="#2563eb"
          fillOpacity={0.14 + i * 0.14}
          stroke="#3b82f6"
          strokeWidth="0.9"
          animate={{ scale: [1, 1.06, 1] }}
          transition={{ duration: 3.4, delay: i * 0.2, repeat: Infinity, ease: 'easeInOut' }}
          style={{ originX: '66px', originY: '50px' }}
        />
      ))}
      {[36, 26, 16].map((r, i) => (
        <motion.ellipse
          key={`neg-${r}`}
          cx="134"
          cy="50"
          rx={r}
          ry={r * 0.72}
          fill="#dc2626"
          fillOpacity={0.14 + i * 0.14}
          stroke="#ef4444"
          strokeWidth="0.9"
          animate={{ scale: [1.06, 1, 1.06] }}
          transition={{ duration: 3.4, delay: i * 0.2, repeat: Infinity, ease: 'easeInOut' }}
          style={{ originX: '134px', originY: '50px' }}
        />
      ))}
      <line x1="100" y1="6" x2="100" y2="94" stroke="#94a3b8" strokeDasharray="3 3" strokeWidth="0.8" />
    </svg>
    <div className="flex items-center justify-between text-[9px] font-mono text-[#64748b] dark:text-[#94a3b8]">
      <span className="text-blue-600 dark:text-blue-400">● +ψ lobe</span>
      <span className="text-rose-600 dark:text-rose-400">● −ψ lobe</span>
    </div>
  </div>
);

/** Subtle floating benzene ring watermark decorating story sections */
export const BenzeneWatermark: React.FC<{ className?: string }> = ({ className = '' }) => (
  <motion.svg
    viewBox="0 0 180 180"
    aria-hidden="true"
    animate={{ rotate: 360 }}
    transition={{ duration: 90, repeat: Infinity, ease: 'linear' }}
    className={`pointer-events-none select-none ${className}`}
  >
    <polygon
      points="90,14 156,52 156,128 90,166 24,128 24,52"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    />
    <circle cx="90" cy="90" r="46" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="8 6" />
    {[
      [90, 14], [156, 52], [156, 128], [90, 166], [24, 128], [24, 52],
    ].map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r="5" fill="currentColor" />
    ))}
  </motion.svg>
);
