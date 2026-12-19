import React, { useState } from 'react';
import { motion } from 'motion/react';
import type { CalculationOutput } from '../types/quantum';

interface OrbitalAndScfProps {
  calculation: CalculationOutput | null;
  mode?: 'orbitals' | 'scf' | 'both';
  fillHeight?: boolean;
}

export const OrbitalAndScfCharts: React.FC<OrbitalAndScfProps> = ({
  calculation,
  mode = 'both',
  fillHeight = false,
}) => {
  const [spinChannel, setSpinChannel] = useState<'alpha' | 'beta'>('alpha');

  if (!calculation) {
    return (
      <div className="py-6 text-sm text-[#6e6e73] dark:text-[#98989d]">
        Select any molecule or element to compute frontier molecular orbitals and SCF DIIS convergence.
      </div>
    );
  }

  const isOpenShell = Boolean(calculation.mo_energies_beta_ev?.length);
  const activeChannel = isOpenShell && spinChannel === 'beta' ? 'beta' : 'alpha';

  const energies =
    activeChannel === 'beta' && calculation.mo_energies_beta_ev
      ? calculation.mo_energies_beta_ev
      : calculation.mo_energies_ev;
  const occupations =
    activeChannel === 'beta' && calculation.mo_occupations_beta
      ? calculation.mo_occupations_beta
      : calculation.mo_occupations;
  const nOcc = activeChannel === 'beta' ? calculation.n_beta : calculation.n_alpha;
  const channelGapEv =
    activeChannel === 'beta' && calculation.mo_energies_beta_ev
      ? nOcc > 0 && nOcc < energies.length
        ? Math.max(0, energies[nOcc] - energies[nOcc - 1])
        : 0
      : calculation.gap_ev;

  const startIdx = Math.max(0, nOcc - 3);
  const endIdx = Math.min(energies.length, Math.max(nOcc + 3, 2));
  const windowMOs = energies.slice(startIdx, endIdx).map((e, offset) => {
    const idx = startIdx + offset;
    const occ = occupations[idx] ?? 0;
    let label = `MO ${idx + 1}`;
    if (nOcc > 0 && idx === nOcc - 1) label = 'HOMO';
    else if (nOcc > 1 && idx === nOcc - 2) label = 'HOMO-1';
    else if (idx === nOcc) label = 'LUMO';
    else if (idx === nOcc + 1) label = 'LUMO+1';
    return {
      idx,
      energy: e,
      occ,
      label,
      isHomo: nOcc > 0 && idx === nOcc - 1,
      isLumo: idx === nOcc,
    };
  });

  const minE = Math.min(...windowMOs.map((m) => m.energy), -15);
  const maxE = Math.max(...windowMOs.map((m) => m.energy), 10);
  const spanE = Math.max(maxE - minE, 1);
  const mapY = (e: number) => 205 - ((e - minE) / spanE) * 165;

  // Stagger labels vertically so degenerate/near-degenerate MOs (e.g. Benzene, CO2, CH4) never collide.
  const minLabelGap = 14;
  const labelTopBound = 24;
  const labelBottomBound = 222;
  const positionedMOs = windowMOs
    .map((mo) => ({ ...mo, y: mapY(mo.energy), labelY: mapY(mo.energy) }))
    .sort((a, b) => a.y - b.y);
  for (let i = 0; i < positionedMOs.length; i++) {
    if (i === 0) {
      positionedMOs[i].labelY = Math.max(labelTopBound, positionedMOs[i].labelY);
    } else {
      positionedMOs[i].labelY = Math.max(
        positionedMOs[i].labelY,
        positionedMOs[i - 1].labelY + minLabelGap
      );
    }
  }
  for (let i = positionedMOs.length - 1; i >= 0; i--) {
    const cap = i === positionedMOs.length - 1 ? labelBottomBound : positionedMOs[i + 1].labelY - minLabelGap;
    if (positionedMOs[i].labelY > cap) {
      positionedMOs[i].labelY = Math.max(labelTopBound + i * minLabelGap * 0.5, cap);
    }
  }

  const history = calculation.scf_history;
  const maxIter = Math.max(history.length, 2);
  const logDeltas = history.map((h) => Math.log10(Math.max(Math.abs(h.delta_e), 1e-10)));
  const minLog = Math.min(...logDeltas, -8);
  const maxLog = Math.max(...logDeltas, 2);
  const logSpan = Math.max(maxLog - minLog, 1);

  const scfPoints = history
    .map((h, idx) => {
      const x = 44 + (idx / Math.max(maxIter - 1, 1)) * 226;
      const ld = Math.log10(Math.max(Math.abs(h.delta_e), 1e-10));
      const y = 175 - ((ld - minLog) / logSpan) * 140;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const showOrbitals = mode === 'orbitals' || mode === 'both';
  const showScf = mode === 'scf' || mode === 'both';

  return (
    <div
      className={
        mode === 'both'
          ? 'grid grid-cols-1 xl:grid-cols-2 gap-6'
          : fillHeight
            ? 'h-full min-h-0 flex flex-col'
            : 'space-y-2'
      }
    >
      {showOrbitals && (
        <div className={fillHeight && mode === 'orbitals' ? 'h-full min-h-0 flex flex-col' : ''}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5 shrink-0">
            <h3 className="text-sm font-display font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
              Frontier Orbitals
            </h3>
            <div className="flex items-center gap-2">
              {isOpenShell && (
                <div className="relative inline-flex rounded-md rainbow-glass-track p-0.5 text-[10px] font-mono">
                  {(
                    [
                      { id: 'alpha', label: `Alpha (${calculation.n_alpha})` },
                      { id: 'beta', label: `Beta (${calculation.n_beta})` },
                    ] as const
                  ).map((ch) => {
                    const active = activeChannel === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setSpinChannel(ch.id)}
                        className={`relative px-2 py-0.5 rounded-[5px] transition-colors z-10 cursor-pointer ${
                          active
                            ? 'text-[#0f172a] dark:text-[#ffffff] font-medium'
                            : 'text-[#5c6370] dark:text-[#8b93a6]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="orbital-spin-pill"
                            transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                            className="absolute inset-0 rounded-[5px] rainbow-glass-pill -z-10"
                          />
                        )}
                        {ch.label}
                      </button>
                    );
                  })}
                </div>
              )}
              <span className="text-xs font-mono tabular-nums text-[#0071e3] dark:text-[#0a84ff] font-medium whitespace-nowrap shrink-0">
                {isOpenShell ? `dE (${activeChannel}) = ` : 'dE = '}
                {channelGapEv.toFixed(3)} eV
              </span>
            </div>
          </div>
          <svg
            viewBox="0 0 290 235"
            preserveAspectRatio="xMidYMid meet"
            className={
              fillHeight && mode === 'orbitals'
                ? 'w-full h-48 lg:h-auto lg:flex-1 lg:min-h-0'
                : 'w-full h-48 2xl:h-56'
            }
            role="img"
            aria-label="HOMO LUMO orbital energy ladder"
          >
            <line
              x1="48"
              y1="20"
              x2="48"
              y2="215"
              className="stroke-black/15 dark:stroke-white/15"
              strokeWidth="1"
            />
            <text x="8" y="34" className="text-[10px] font-mono fill-[#8e8e93]">
              {maxE.toFixed(1)} eV
            </text>
            <text x="8" y="210" className="text-[10px] font-mono fill-[#8e8e93]">
              {minE.toFixed(1)} eV
            </text>

            {positionedMOs.map((mo) => {
              const y = mo.y;
              const ly = mo.labelY;
              const shifted = Math.abs(ly - y) > 1.5;
              const strokeClass = mo.isHomo
                ? 'stroke-[#0071e3] dark:stroke-[#0a84ff]'
                : mo.isLumo
                ? 'stroke-[#ff9f0a]'
                : mo.occ > 0
                ? 'stroke-[#1d1d1f] dark:stroke-[#d1d1d6]'
                : 'stroke-[#aeaeb2] dark:stroke-[#636366]';
              const fillClass = mo.isHomo
                ? 'fill-[#0071e3] dark:fill-[#0a84ff]'
                : mo.isLumo
                ? 'fill-[#d97706] dark:fill-[#ff9f0a]'
                : mo.occ > 0
                ? 'fill-[#1d1d1f] dark:fill-[#d1d1d6]'
                : 'fill-[#6e6e73] dark:fill-[#8e8e93]';
              const spinGlyph = isOpenShell ? (activeChannel === 'alpha' ? '↑' : '↓') : '↑↓';
              return (
                <g key={mo.idx}>
                  <line
                    x1="64"
                    y1={y}
                    x2="152"
                    y2={y}
                    className={strokeClass}
                    strokeWidth={mo.isHomo || mo.isLumo ? 2.6 : 1.9}
                    strokeDasharray={mo.occ > 0 ? undefined : '4 3'}
                  />
                  {shifted && (
                    <line
                      x1="152"
                      y1={y}
                      x2="168"
                      y2={ly}
                      className={strokeClass}
                      strokeWidth="0.9"
                      strokeOpacity="0.65"
                    />
                  )}
                  {mo.occ > 0 && (
                    <text
                      x="108"
                      y={y - 3.5}
                      textAnchor="middle"
                      className="text-[9.5px] font-mono fill-[#1d1d1f] dark:fill-[#e5e5ea]"
                    >
                      {spinGlyph} ({mo.occ})
                    </text>
                  )}
                  <text x="172" y={ly + 3.5} className={`text-[9.5px] font-mono tabular-nums ${fillClass}`}>
                    {mo.label} ({mo.energy.toFixed(2)} eV)
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {showScf && (
        <div className={fillHeight && mode === 'scf' ? 'h-full min-h-0 flex flex-col' : ''}>
          <div className="flex items-baseline justify-between gap-2 mb-1.5 shrink-0">
            <h3 className="text-sm font-display font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
              SCF Convergence
            </h3>
            <span className="text-xs font-mono tabular-nums text-[#6e6e73] dark:text-[#98989d] whitespace-nowrap shrink-0">
              {calculation.iterations} cycles · {calculation.time_seconds.toFixed(3)}s
            </span>
          </div>
          <svg
            viewBox="0 0 290 235"
            preserveAspectRatio="xMidYMid meet"
            className={
              fillHeight && mode === 'scf'
                ? 'w-full h-48 lg:h-auto lg:flex-1 lg:min-h-0'
                : 'w-full h-48 2xl:h-56'
            }
            role="img"
            aria-label="SCF energy convergence per iteration"
          >
            <line
              x1="44"
              y1="20"
              x2="44"
              y2="180"
              className="stroke-black/15 dark:stroke-white/15"
              strokeWidth="1"
            />
            <line
              x1="44"
              y1="180"
              x2="274"
              y2="180"
              className="stroke-black/15 dark:stroke-white/15"
              strokeWidth="1"
            />
            <text x="6" y="34" className="text-[10px] font-mono fill-[#8e8e93]">
              10^{Math.round(maxLog)}
            </text>
            <text x="6" y="180" className="text-[10px] font-mono fill-[#8e8e93]">
              10^{Math.round(minLog)}
            </text>
            <text x="155" y="210" textAnchor="middle" className="text-[10px] font-mono fill-[#6e6e73] dark:fill-[#98989d]">
              SCF Iteration (1 to {calculation.iterations})
            </text>

            {history.length > 1 && (
              <polyline
                fill="none"
                className="stroke-[#0071e3] dark:stroke-[#0a84ff]"
                strokeWidth="2.2"
                points={scfPoints}
              />
            )}
            {history.map((h, idx) => {
              const x = 44 + (idx / Math.max(maxIter - 1, 1)) * 226;
              const ld = Math.log10(Math.max(Math.abs(h.delta_e), 1e-10));
              const y = 175 - ((ld - minLog) / logSpan) * 140;
              return (
                <circle
                  key={h.iteration}
                  cx={x}
                  cy={y}
                  r="3.2"
                  className="fill-[#0071e3] dark:fill-[#0a84ff]"
                >
                  <title>
                    Iter {h.iteration}: E = {h.energy_hartree} Ha, |dE| = {h.delta_e}
                  </title>
                </circle>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
};

interface BenchmarkChartsProps {
  results: CalculationOutput[];
}

const GAP_SERIES_STYLES = [
  {
    swatch: 'bg-[#a1a1aa] dark:bg-[#52525b]',
    bar: 'fill-[#a1a1aa] dark:fill-[#52525b]',
    label: 'fill-[#6e6e73] dark:fill-[#a1a1aa]',
  },
  {
    swatch: 'bg-[#0071e3] dark:bg-[#0a84ff]',
    bar: 'fill-[#0071e3] dark:fill-[#0a84ff]',
    label: 'fill-[#0071e3] dark:fill-[#60a5fa]',
  },
  {
    swatch: 'bg-[#34a853] dark:bg-[#30d158]',
    bar: 'fill-[#34a853] dark:fill-[#30d158]',
    label: 'fill-[#15803d] dark:fill-[#4ade80]',
  },
  {
    swatch: 'bg-[#ea4335] dark:bg-[#ff453a]',
    bar: 'fill-[#ea4335] dark:fill-[#ff453a]',
    label: 'fill-[#b91c1c] dark:fill-[#fb7185]',
  },
  {
    swatch: 'bg-[#d97706] dark:bg-[#ffd60a]',
    bar: 'fill-[#d97706] dark:fill-[#ffd60a]',
    label: 'fill-[#b45309] dark:fill-[#facc15]',
  },
  {
    swatch: 'bg-[#7c3aed] dark:bg-[#a78bfa]',
    bar: 'fill-[#7c3aed] dark:fill-[#a78bfa]',
    label: 'fill-[#6d28d9] dark:fill-[#c4b5fd]',
  },
];

const TIME_SERIES_STYLES = [
  {
    swatch: 'bg-[#d4d4d8] dark:bg-[#52525b]',
    bar: 'fill-[#d4d4d8] dark:fill-[#52525b]',
    label: 'fill-[#6e6e73] dark:fill-[#a1a1aa]',
  },
  {
    swatch: 'bg-[#1d1d1f] dark:bg-[#f5f5f7]',
    bar: 'fill-[#1d1d1f] dark:fill-[#f5f5f7]',
    label: 'fill-[#1d1d1f] dark:fill-[#f5f5f7]',
  },
  {
    swatch: 'bg-[#0f766e] dark:bg-[#2dd4bf]',
    bar: 'fill-[#0f766e] dark:fill-[#2dd4bf]',
    label: 'fill-[#0f766e] dark:fill-[#5eead4]',
  },
  {
    swatch: 'bg-[#be123c] dark:bg-[#fb7185]',
    bar: 'fill-[#be123c] dark:fill-[#fb7185]',
    label: 'fill-[#be123c] dark:fill-[#fda4af]',
  },
  {
    swatch: 'bg-[#b45309] dark:bg-[#fbbf24]',
    bar: 'fill-[#b45309] dark:fill-[#fbbf24]',
    label: 'fill-[#b45309] dark:fill-[#fcd34d]',
  },
  {
    swatch: 'bg-[#5b21b6] dark:bg-[#c4b5fd]',
    bar: 'fill-[#5b21b6] dark:fill-[#c4b5fd]',
    label: 'fill-[#5b21b6] dark:fill-[#ddd6fe]',
  },
];

function formatSeriesLabel(key: string): string {
  const [method, basis] = key.split('/');
  return `${method}/${(basis || '').toUpperCase()}`;
}

export const BenchmarkCharts: React.FC<BenchmarkChartsProps> = ({ results }) => {
  if (!results.length) return null;

  const seriesKey = (r: CalculationOutput) => `${r.method}/${r.basis}`;
  const molecules = Array.from(new Set(results.map((r) => r.molecule)));
  const seriesKeys = Array.from(new Set(results.map(seriesKey)));

  const maxGap = Math.max(...results.map((r) => Math.max(0, r.gap_ev)), 10);
  const maxTime = Math.max(...results.map((r) => Math.max(0, r.time_seconds)), 1);

  const barWidth = Math.max(10, Math.min(20, Math.floor(54 / Math.max(seriesKeys.length, 1))));
  const barGap = 3;
  const clusterWidth = seriesKeys.length * barWidth + Math.max(0, seriesKeys.length - 1) * barGap;
  const groupWidth = Math.max(76, clusterWidth + 30);
  const vbWidth = Math.max(460, 62 + molecules.length * groupWidth + 16);
  const xAxisEnd = vbWidth - 16;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-5 border-t border-[#e5e5e5] dark:border-[#2b2b2b]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h4 className="text-sm font-display font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
            HOMO-LUMO Gap ({seriesKeys.length} {seriesKeys.length === 1 ? 'method' : 'methods'})
          </h4>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6e6e73] dark:text-[#98989d]">
            {seriesKeys.map((key, idx) => {
              const style = GAP_SERIES_STYLES[idx % GAP_SERIES_STYLES.length];
              return (
                <span key={key} className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                  <span className={`w-2.5 h-2.5 rounded-xs inline-block ${style.swatch}`} />
                  {formatSeriesLabel(key)}
                </span>
              );
            })}
          </div>
        </div>
        <div className="overflow-x-auto">
          <svg
            viewBox={`0 0 ${vbWidth} 220`}
            className="w-full h-56"
            style={{ minWidth: molecules.length > 5 ? `${vbWidth}px` : undefined }}
            role="img"
            aria-label="HOMO-LUMO gap grouped bar chart"
          >
            <line x1="48" y1="16" x2="48" y2="176" className="stroke-black/15 dark:stroke-white/15" strokeWidth="1" />
            <line x1="48" y1="176" x2={xAxisEnd} y2="176" className="stroke-black/15 dark:stroke-white/15" strokeWidth="1" />
            <text x="8" y="24" className="text-[10px] font-mono fill-[#8e8e93]">
              {maxGap.toFixed(0)} eV
            </text>
            <text x="16" y="176" className="text-[10px] font-mono fill-[#8e8e93]">
              0 eV
            </text>

            {molecules.map((mol, i) => {
              const cx = 56 + i * groupWidth + groupWidth / 2;
              const startX = cx - clusterWidth / 2;
              const shortLabel = mol.length > 12 ? `${mol.slice(0, 11)}…` : mol;

              return (
                <g key={mol}>
                  {seriesKeys.map((key, sIdx) => {
                    const entry = results.find((r) => r.molecule === mol && seriesKey(r) === key);
                    if (!entry) return null;
                    const clampedGap = Math.max(0, entry.gap_ev);
                    const barH = (clampedGap / maxGap) * 148;
                    const bx = startX + sIdx * (barWidth + barGap);
                    const style = GAP_SERIES_STYLES[sIdx % GAP_SERIES_STYLES.length];
                    return (
                      <g key={key}>
                        <rect
                          x={bx}
                          y={176 - barH}
                          width={barWidth}
                          height={barH}
                          className={style.bar}
                          rx="4"
                        >
                          <title>
                            {mol} · {formatSeriesLabel(key)}: {entry.gap_ev.toFixed(3)} eV
                          </title>
                        </rect>
                        <text
                          x={bx + barWidth / 2}
                          y={171 - barH}
                          textAnchor="middle"
                          className={`text-[8.5px] font-mono ${style.label}`}
                        >
                          {clampedGap.toFixed(1)}
                        </text>
                      </g>
                    );
                  })}
                  <text
                    x={cx}
                    y="195"
                    textAnchor="middle"
                    className="text-[10px] font-sans fill-[#1d1d1f] dark:fill-[#d1d1d6] capitalize"
                  >
                    <title>{mol}</title>
                    {shortLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h4 className="text-sm font-display font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
            Wall-Clock SCF Runtime (seconds)
          </h4>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6e6e73] dark:text-[#98989d]">
            {seriesKeys.map((key, idx) => {
              const style = TIME_SERIES_STYLES[idx % TIME_SERIES_STYLES.length];
              return (
                <span key={key} className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                  <span className={`w-2.5 h-2.5 rounded-xs inline-block ${style.swatch}`} />
                  {formatSeriesLabel(key)}
                </span>
              );
            })}
          </div>
        </div>
        <div className="overflow-x-auto">
          <svg
            viewBox={`0 0 ${vbWidth} 220`}
            className="w-full h-56"
            style={{ minWidth: molecules.length > 5 ? `${vbWidth}px` : undefined }}
            role="img"
            aria-label="Wall-clock runtime bar chart"
          >
            <line x1="48" y1="16" x2="48" y2="176" className="stroke-black/15 dark:stroke-white/15" strokeWidth="1" />
            <line x1="48" y1="176" x2={xAxisEnd} y2="176" className="stroke-black/15 dark:stroke-white/15" strokeWidth="1" />
            <text x="8" y="24" className="text-[10px] font-mono fill-[#8e8e93]">
              {maxTime.toFixed(1)}s
            </text>
            <text x="18" y="176" className="text-[10px] font-mono fill-[#8e8e93]">
              0s
            </text>

            {molecules.map((mol, i) => {
              const cx = 56 + i * groupWidth + groupWidth / 2;
              const startX = cx - clusterWidth / 2;
              const shortLabel = mol.length > 12 ? `${mol.slice(0, 11)}…` : mol;

              return (
                <g key={mol}>
                  {seriesKeys.map((key, sIdx) => {
                    const entry = results.find((r) => r.molecule === mol && seriesKey(r) === key);
                    if (!entry) return null;
                    const clampedTime = Math.max(0, entry.time_seconds);
                    const barH = Math.max((clampedTime / maxTime) * 148, 3);
                    const bx = startX + sIdx * (barWidth + barGap);
                    const style = TIME_SERIES_STYLES[sIdx % TIME_SERIES_STYLES.length];
                    return (
                      <g key={key}>
                        <rect
                          x={bx}
                          y={176 - barH}
                          width={barWidth}
                          height={barH}
                          className={style.bar}
                          rx="4"
                        >
                          <title>
                            {mol} · {formatSeriesLabel(key)}: {clampedTime.toFixed(3)}s
                          </title>
                        </rect>
                        <text
                          x={bx + barWidth / 2}
                          y={171 - barH}
                          textAnchor="middle"
                          className={`text-[8.5px] font-mono ${style.label}`}
                        >
                          {clampedTime.toFixed(2)}
                        </text>
                      </g>
                    );
                  })}
                  <text
                    x={cx}
                    y="195"
                    textAnchor="middle"
                    className="text-[10px] font-sans fill-[#1d1d1f] dark:fill-[#d1d1d6] capitalize"
                  >
                    <title>{mol}</title>
                    {shortLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
};
