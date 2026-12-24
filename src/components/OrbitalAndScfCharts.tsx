import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { computeChargeScale, computeDosSpectrum } from '../utils/chartMath';
import { formatPointGroup } from '../utils/chemistryFormat';
import type { CalculationOutput } from '../types/quantum';

const HA_TO_EV = 27.211386245988;

interface OrbitalAndScfProps {
  calculation: CalculationOutput | null;
  mode?: 'orbitals' | 'scf' | 'dos' | 'charges' | 'both';
  fillHeight?: boolean;
}

export const OrbitalAndScfCharts: React.FC<OrbitalAndScfProps> = ({
  calculation,
  mode = 'both',
  fillHeight = false,
}) => {
  const [spinChannel, setSpinChannel] = useState<'alpha' | 'beta'>('alpha');
  const [dosRange, setDosRange] = useState<'frontier' | 'full'>('frontier');
  const [hoveredMoIdx, setHoveredMoIdx] = useState<number | null>(null);
  const [hoveredScfIdx, setHoveredScfIdx] = useState<number | null>(null);
  const [hoveredDosIdx, setHoveredDosIdx] = useState<number | null>(null);
  const [hoveredAtomIdx, setHoveredAtomIdx] = useState<number | null>(null);

  const isOpenShell = Boolean(calculation?.mo_energies_beta_ev?.length);
  const activeChannel = isOpenShell && spinChannel === 'beta' ? 'beta' : 'alpha';

  const energies = useMemo(
    () =>
      !calculation
        ? []
        : activeChannel === 'beta' && calculation.mo_energies_beta_ev
          ? calculation.mo_energies_beta_ev
          : calculation.mo_energies_ev,
    [calculation, activeChannel]
  );
  const occupations = useMemo(
    () =>
      !calculation
        ? []
        : activeChannel === 'beta' && calculation.mo_occupations_beta
          ? calculation.mo_occupations_beta
          : calculation.mo_occupations,
    [calculation, activeChannel]
  );
  const nOcc = !calculation ? 0 : activeChannel === 'beta' ? calculation.n_beta : calculation.n_alpha;
  const homoEv = nOcc > 0 && nOcc <= energies.length ? energies[nOcc - 1] : calculation?.homo_ev ?? 0;
  const lumoEv = nOcc < energies.length ? energies[nOcc] : calculation?.lumo_ev ?? 0;

  const dosSpectrum = useMemo(
    () =>
      computeDosSpectrum(energies, occupations, {
        sigmaEv: 0.8,
        numPoints: 140,
        virtualWeight: isOpenShell ? 1 : 2,
        homoEv,
        lumoEv,
        rangeMode: dosRange,
      }),
    [energies, occupations, isOpenShell, homoEv, lumoEv, dosRange]
  );

  if (!calculation) {
    return (
      <div className="py-6 text-sm text-[#6e6e73] dark:text-[#98989d]">
        Select any molecule or element to compute frontier molecular orbitals, SCF convergence, DOS, and Mulliken charges.
      </div>
    );
  }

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
  const mapY = (e: number) => 196 - ((e - minE) / spanE) * 158;

  // Stagger labels vertically so degenerate/near-degenerate MOs (e.g. Benzene, CO2, CH4) never collide.
  const minLabelGap = 14;
  const labelTopBound = 24;
  const labelBottomBound = 212;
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
  const homoMo = positionedMOs.find((m) => m.isHomo);
  const lumoMo = positionedMOs.find((m) => m.isLumo);
  const hoveredMo = hoveredMoIdx !== null ? positionedMOs.find((m) => m.idx === hoveredMoIdx) : null;

  // SCF curve geometry
  const history = calculation.scf_history;
  const maxIter = Math.max(history.length, 2);
  const logDeltas = history.map((h) => Math.log10(Math.max(Math.abs(h.delta_e), 1e-10)));
  const minLog = Math.min(...logDeltas, -8);
  const maxLog = Math.max(...logDeltas, 2);
  const logSpan = Math.max(maxLog - minLog, 1);
  const scfMapX = (idx: number) => 50 + (idx / Math.max(maxIter - 1, 1)) * 288;
  const scfMapY = (ld: number) => 176 - ((ld - minLog) / logSpan) * 144;
  const scfCoords = history.map((h, idx) => {
    const ld = Math.log10(Math.max(Math.abs(h.delta_e), 1e-10));
    return { x: scfMapX(idx), y: scfMapY(ld), h, idx };
  });
  const scfPoints = scfCoords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const scfArea =
    scfCoords.length > 1
      ? `M ${scfCoords[0].x.toFixed(1)},176 L ${scfCoords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ')} L ${scfCoords[scfCoords.length - 1].x.toFixed(1)},176 Z`
      : '';
  const hoveredScf = hoveredScfIdx !== null ? scfCoords[hoveredScfIdx] : null;
  const targetLog = -7;
  const targetY = targetLog >= minLog && targetLog <= maxLog ? scfMapY(targetLog) : null;

  // DOS curve geometry
  const dosMapX = (e: number) => 46 + ((e - dosSpectrum.minE) / Math.max(dosSpectrum.maxE - dosSpectrum.minE, 1e-6)) * 314;
  const dosMapY = (d: number) => 178 - (d / dosSpectrum.maxDos) * 144;
  const dosOccPath =
    dosSpectrum.points.length > 1
      ? `M ${dosMapX(dosSpectrum.points[0].energy).toFixed(1)},178 L ${dosSpectrum.points
          .map((p) => `${dosMapX(p.energy).toFixed(1)},${dosMapY(p.occupied).toFixed(1)}`)
          .join(' L ')} L ${dosMapX(dosSpectrum.points[dosSpectrum.points.length - 1].energy).toFixed(1)},178 Z`
      : '';
  const dosOccLine = dosSpectrum.points
    .map((p) => `${dosMapX(p.energy).toFixed(1)},${dosMapY(p.occupied).toFixed(1)}`)
    .join(' ');
  const dosVirtPath =
    dosSpectrum.points.length > 1
      ? `M ${dosMapX(dosSpectrum.points[0].energy).toFixed(1)},178 L ${dosSpectrum.points
          .map((p) => `${dosMapX(p.energy).toFixed(1)},${dosMapY(p.virtual).toFixed(1)}`)
          .join(' L ')} L ${dosMapX(dosSpectrum.points[dosSpectrum.points.length - 1].energy).toFixed(1)},178 Z`
      : '';
  const dosVirtLine = dosSpectrum.points
    .map((p) => `${dosMapX(p.energy).toFixed(1)},${dosMapY(p.virtual).toFixed(1)}`)
    .join(' ');
  const hoveredDos = hoveredDosIdx !== null ? dosSpectrum.points[hoveredDosIdx] : null;
  const homoX =
    homoEv >= dosSpectrum.minE && homoEv <= dosSpectrum.maxE ? dosMapX(homoEv) : null;
  const lumoX =
    lumoEv >= dosSpectrum.minE && lumoEv <= dosSpectrum.maxE ? dosMapX(lumoEv) : null;

  // Mulliken charges geometry
  const charges = calculation.mulliken_charges;
  const chargeScale = computeChargeScale(charges);
  const chargeVbWidth = Math.max(360, 62 + charges.length * 36);
  const chargePlotW = chargeVbWidth - 68;
  const zeroChargeY = 104;
  const hoveredAtom = hoveredAtomIdx !== null ? charges[hoveredAtomIdx] : null;
  const hoveredCoord =
    hoveredAtomIdx !== null ? calculation.atoms[hoveredAtomIdx]?.coordsAng : null;

  const showOrbitals = mode === 'orbitals' || mode === 'both';
  const showScf = mode === 'scf' || mode === 'both';
  const showDos = mode === 'dos';
  const showCharges = mode === 'charges';

  const renderSpinToggle = (layoutPrefix: string) =>
    isOpenShell ? (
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
                  layoutId={`${layoutPrefix}-spin-pill`}
                  transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                  className="absolute inset-0 rounded-[5px] rainbow-glass-pill -z-10"
                />
              )}
              {ch.label}
            </button>
          );
        })}
      </div>
    ) : null;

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
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-sm font-display font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                Frontier Orbitals
              </h3>
              {hoveredMo && (
                <span className="hidden sm:inline text-[10.5px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-black/[0.04] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#e5e5ea]">
                  {hoveredMo.label} (MO {hoveredMo.idx + 1}): {hoveredMo.energy.toFixed(3)} eV ({(hoveredMo.energy / HA_TO_EV).toFixed(5)} Ha) · occ {hoveredMo.occ}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {renderSpinToggle('orbital')}
              <span className="text-xs font-mono tabular-nums text-[#0071e3] dark:text-[#4fc1ff] font-semibold whitespace-nowrap shrink-0">
                {isOpenShell ? `ΔE (${activeChannel}) = ` : 'ΔE = '}
                {channelGapEv.toFixed(3)} eV
              </span>
            </div>
          </div>

          <div
            className={
              mode === 'orbitals'
                ? fillHeight
                  ? 'flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch'
                  : 'grid grid-cols-1 md:grid-cols-12 gap-3 items-center'
                : ''
            }
          >
            <div
              className={
                mode === 'orbitals'
                  ? 'md:col-span-8 min-h-0 flex items-center'
                  : ''
              }
            >
              <svg
                viewBox="0 0 460 225"
                preserveAspectRatio="xMidYMid meet"
                className={
                  fillHeight && mode === 'orbitals'
                    ? 'w-full h-44 md:h-full max-h-full'
                    : 'w-full h-48 2xl:h-56'
                }
                role="img"
                aria-label="HOMO LUMO orbital energy ladder"
              >
                <defs>
                  <linearGradient id="mo-gap-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ff9f0a" stopOpacity="0.14" />
                    <stop offset="100%" stopColor="#0a84ff" stopOpacity="0.16" />
                  </linearGradient>
                </defs>

                {/* Horizontal gridlines spanning full widened plot */}
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const eVal = minE + t * spanE;
                  const gy = mapY(eVal);
                  return (
                    <g key={t}>
                      <line
                        x1="46"
                        y1={gy}
                        x2="292"
                        y2={gy}
                        className="stroke-black/[0.07] dark:stroke-white/[0.08]"
                        strokeWidth="1"
                        strokeDasharray={t === 0 || t === 1 ? undefined : '2 4'}
                      />
                      <text
                        x="40"
                        y={gy + 3}
                        textAnchor="end"
                        className="text-[8.5px] font-mono tabular-nums fill-[#8e8e93]"
                      >
                        {eVal.toFixed(0)}
                      </text>
                    </g>
                  );
                })}
                <text x="8" y="15" className="text-[8.5px] font-mono fill-[#8e8e93]">
                  eV
                </text>
                <line
                  x1="46"
                  y1="18"
                  x2="46"
                  y2="208"
                  className="stroke-black/15 dark:stroke-white/15"
                  strokeWidth="1"
                />

                {/* Shaded HOMO-LUMO gap band + bracket */}
                {homoMo && lumoMo && lumoMo.energy > homoMo.energy && (
                  <g aria-hidden="true">
                    <rect
                      x="68"
                      y={lumoMo.y}
                      width="206"
                      height={Math.max(1, homoMo.y - lumoMo.y)}
                      fill="url(#mo-gap-grad)"
                      rx="3"
                    />
                    <line
                      x1="58"
                      y1={lumoMo.y}
                      x2="58"
                      y2={homoMo.y}
                      className="stroke-[#0071e3]/75 dark:stroke-[#60a5fa]/75"
                      strokeWidth="1.2"
                    />
                    <line x1="54" y1={lumoMo.y} x2="62" y2={lumoMo.y} className="stroke-[#0071e3]/75 dark:stroke-[#60a5fa]/75" strokeWidth="1.2" />
                    <line x1="54" y1={homoMo.y} x2="62" y2={homoMo.y} className="stroke-[#0071e3]/75 dark:stroke-[#60a5fa]/75" strokeWidth="1.2" />
                    {homoMo.y - lumoMo.y > 22 && (
                      <text
                        x="171"
                        y={(homoMo.y + lumoMo.y) / 2 + 3.5}
                        textAnchor="middle"
                        className="text-[9.5px] font-mono font-semibold fill-[#005fb8] dark:fill-[#7dd3fc]"
                      >
                        ΔE {channelGapEv.toFixed(3)} eV
                      </text>
                    )}
                  </g>
                )}

                {positionedMOs.map((mo) => {
                  const y = mo.y;
                  const ly = mo.labelY;
                  const shifted = Math.abs(ly - y) > 1.5;
                  const isHovered = hoveredMoIdx === mo.idx;
                  const dimmed = hoveredMoIdx !== null && !isHovered;
                  const strokeClass = mo.isHomo
                    ? 'stroke-[#0071e3] dark:stroke-[#38bdf8]'
                    : mo.isLumo
                      ? 'stroke-[#d97706] dark:stroke-[#fbbf24]'
                      : mo.occ > 0
                        ? 'stroke-[#1d1d1f] dark:stroke-[#d1d1d6]'
                        : 'stroke-[#94a3b8] dark:stroke-[#64748b]';
                  const fillClass = mo.isHomo
                    ? 'fill-[#0071e3] dark:fill-[#38bdf8]'
                    : mo.isLumo
                      ? 'fill-[#d97706] dark:fill-[#fbbf24]'
                      : mo.occ > 0
                        ? 'fill-[#1d1d1f] dark:fill-[#e2e8f0]'
                        : 'fill-[#6e6e73] dark:fill-[#94a3b8]';
                  const spinGlyph = isOpenShell ? (activeChannel === 'alpha' ? '↑' : '↓') : '↑↓';
                  return (
                    <g
                      key={mo.idx}
                      opacity={dimmed ? 0.35 : 1}
                      className="transition-opacity cursor-pointer"
                      onMouseEnter={() => setHoveredMoIdx(mo.idx)}
                      onMouseLeave={() => setHoveredMoIdx(null)}
                    >
                      <line x1="68" y1={y} x2="274" y2={y} stroke="transparent" strokeWidth="12" />
                      <line
                        x1="68"
                        y1={y}
                        x2="274"
                        y2={y}
                        className={strokeClass}
                        strokeWidth={isHovered ? 3.5 : mo.isHomo || mo.isLumo ? 2.6 : 1.9}
                        strokeDasharray={mo.occ > 0 ? undefined : '5 4'}
                      />
                      {shifted && (
                        <line
                          x1="274"
                          y1={y}
                          x2="292"
                          y2={ly}
                          className={strokeClass}
                          strokeWidth="0.9"
                          strokeOpacity="0.65"
                        />
                      )}
                      {mo.occ > 0 && (() => {
                        const occupiedList = positionedMOs.filter((m) => m.occ > 0);
                        const occOrder = occupiedList.indexOf(mo);
                        const aboveClose = positionedMOs.some((other) => other.idx !== mo.idx && other.y < y && y - other.y < 15);
                        const belowClose = positionedMOs.some((other) => other.idx !== mo.idx && other.y > y && other.y - y < 15);
                        const textY = aboveClose && !belowClose ? y + 10 : y - 4;
                        const textX = aboveClose || belowClose || occOrder > 0 ? (occOrder % 2 === 0 ? 116 : 226) : 171;
                        return (
                          <text
                            x={textX}
                            y={textY}
                            textAnchor="middle"
                            className="text-[9px] font-mono fill-[#1d1d1f] dark:fill-[#e5e5ea]"
                          >
                            {spinGlyph} ({mo.occ})
                          </text>
                        );
                      })()}
                      <text
                        x="297"
                        y={ly + 3.5}
                        className={`text-[10px] font-mono tabular-nums ${fillClass} ${isHovered ? 'font-semibold' : ''}`}
                      >
                        {mo.label} ({mo.energy.toFixed(2)} eV)
                      </text>
                      <title>
                        {mo.label} (MO {mo.idx + 1}): {mo.energy.toFixed(4)} eV / {(mo.energy / HA_TO_EV).toFixed(6)} Ha (occ={mo.occ})
                      </title>
                    </g>
                  );
                })}
              </svg>
            </div>

            {mode === 'orbitals' && (
              <div className="hidden md:flex md:col-span-4 flex-col justify-center gap-2 min-w-0">
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="rounded-lg border border-sky-500/20 bg-sky-500/[0.06] dark:bg-sky-500/[0.08] px-2.5 py-1.5 min-w-0">
                    <div className="text-[9px] font-mono text-sky-700/85 dark:text-sky-300/85">HOMO</div>
                    <div className="text-[11.5px] font-mono font-semibold text-[#0f172a] dark:text-[#f8fafc] tabular-nums truncate">
                      {homoEv.toFixed(3)} eV
                    </div>
                  </div>
                  <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.06] dark:bg-amber-500/[0.08] px-2.5 py-1.5 min-w-0">
                    <div className="text-[9px] font-mono text-amber-700/85 dark:text-amber-300/85">LUMO</div>
                    <div className="text-[11.5px] font-mono font-semibold text-[#0f172a] dark:text-[#f8fafc] tabular-nums truncate">
                      {lumoEv.toFixed(3)} eV
                    </div>
                  </div>
                  <div className="rounded-lg border border-black/[0.07] dark:border-white/[0.09] bg-black/[0.025] dark:bg-white/[0.03] px-2.5 py-1.5 min-w-0">
                    <div className="text-[9px] font-mono text-[#64748b] dark:text-slate-400">Electrons</div>
                    <div className="text-[11.5px] font-mono font-semibold text-[#0f172a] dark:text-[#f8fafc] tabular-nums">
                      {calculation.n_electrons} · {calculation.n_basis} AOs
                    </div>
                  </div>
                  <div className="rounded-lg border border-black/[0.07] dark:border-white/[0.09] bg-black/[0.025] dark:bg-white/[0.03] px-2.5 py-1.5 min-w-0">
                    <div className="text-[9px] font-mono text-[#64748b] dark:text-slate-400">Symmetry</div>
                    <div className="text-[11.5px] font-mono font-semibold text-[#0f172a] dark:text-[#f8fafc]">
                      {formatPointGroup(calculation.point_group)} · {calculation.spin_treatment || calculation.method}
                    </div>
                  </div>
                </div>
                <div className="rounded-lg border border-black/[0.07] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.025] px-2.5 py-1.5 text-[10px] font-mono text-[#64748b] dark:text-slate-400 truncate">
                  {hoveredMo
                    ? `${hoveredMo.label} · ${(hoveredMo.energy / HA_TO_EV).toFixed(5)} Ha · occ ${hoveredMo.occ}`
                    : 'Hover an MO bar for exact Ha & occ'}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {showScf && (
        <div className={fillHeight && mode === 'scf' ? 'h-full min-h-0 flex flex-col' : ''}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-sm font-display font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                SCF Convergence
              </h3>
              {hoveredScf && (
                <span className="hidden sm:inline text-[10.5px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-black/[0.04] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#e5e5ea]">
                  Iter {hoveredScf.h.iteration}: E={hoveredScf.h.energy_hartree.toFixed(6)} Ha · |ΔE|={Math.abs(hoveredScf.h.delta_e).toExponential(2)} · RMS={hoveredScf.h.rms_density.toExponential(2)}
                </span>
              )}
            </div>
            <span className="text-xs font-mono tabular-nums text-[#6e6e73] dark:text-[#98989d] whitespace-nowrap shrink-0">
              {calculation.iterations} cycles · {calculation.time_seconds.toFixed(3)}s
            </span>
          </div>
          <svg
            viewBox="0 0 360 225"
            preserveAspectRatio="xMidYMid meet"
            className={
              fillHeight && mode === 'scf'
                ? 'w-full h-48 lg:h-auto lg:flex-1 lg:min-h-0'
                : 'w-full h-48 2xl:h-56'
            }
            role="img"
            aria-label="SCF energy convergence per iteration"
            onMouseLeave={() => setHoveredScfIdx(null)}
          >
            <defs>
              <linearGradient id="scfAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0071e3" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#0071e3" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Log-scale horizontal gridlines */}
            {Array.from({ length: Math.max(1, Math.floor((Math.round(maxLog) - Math.round(minLog)) / 2) + 1) }, (_, idx) => {
              const exp = Math.round(minLog) + idx * 2;
              if (exp > Math.round(maxLog)) return null;
              const gy = scfMapY(exp);
              return (
                <g key={exp}>
                  <line
                    x1="50"
                    y1={gy}
                    x2="342"
                    y2={gy}
                    className="stroke-black/[0.07] dark:stroke-white/[0.08]"
                    strokeWidth="1"
                    strokeDasharray="2 3"
                  />
                  <text
                    x="44"
                    y={gy + 3}
                    textAnchor="end"
                    className="text-[8.5px] font-mono tabular-nums fill-[#8e8e93]"
                  >
                    10^{exp}
                  </text>
                </g>
              );
            })}

            {targetY !== null && (
              <g>
                <line
                  x1="50"
                  y1={targetY}
                  x2="342"
                  y2={targetY}
                  className="stroke-emerald-500/70"
                  strokeWidth="1"
                  strokeDasharray="4 3"
                />
                <text
                  x="54"
                  y={targetY - 4}
                  textAnchor="start"
                  className="text-[8.5px] font-mono fill-emerald-600 dark:fill-emerald-400"
                >
                  conv 1e-7 Ha
                </text>
              </g>
            )}

            <line x1="50" y1="22" x2="50" y2="176" className="stroke-black/15 dark:stroke-white/15" strokeWidth="1" />
            <line x1="50" y1="176" x2="342" y2="176" className="stroke-black/15 dark:stroke-white/15" strokeWidth="1" />
            <text x="196" y="206" textAnchor="middle" className="text-[9.5px] font-mono fill-[#6e6e73] dark:fill-[#98989d]">
              SCF Iteration (1 to {calculation.iterations}) · log₁₀ |ΔE (Ha)|
            </text>

            {scfArea && <path d={scfArea} fill="url(#scfAreaGrad)" />}
            {history.length > 1 && (
              <polyline
                fill="none"
                className="stroke-[#0071e3] dark:stroke-[#0a84ff]"
                strokeWidth="2.2"
                strokeLinejoin="round"
                points={scfPoints}
              />
            )}

            {hoveredScf && (
              <line
                x1={hoveredScf.x}
                y1="22"
                x2={hoveredScf.x}
                y2="176"
                className="stroke-[#0071e3]/45 dark:stroke-[#60a5fa]/45"
                strokeWidth="1"
                strokeDasharray="3 2"
              />
            )}

            {scfCoords.map((pt) => {
              const isHov = hoveredScfIdx === pt.idx;
              return (
                <g
                  key={pt.h.iteration}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredScfIdx(pt.idx)}
                >
                  <circle cx={pt.x} cy={pt.y} r="10" fill="transparent" />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHov ? 5 : 3.2}
                    className="fill-[#0071e3] dark:fill-[#0a84ff] stroke-white dark:stroke-[#1e1e1e]"
                    strokeWidth={isHov ? 1.8 : 0.8}
                  >
                    <title>
                      Iter {pt.h.iteration}: E = {pt.h.energy_hartree} Ha, |dE| = {pt.h.delta_e}, RMS D = {pt.h.rms_density}
                    </title>
                  </circle>
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {showDos && (
        <div className={fillHeight ? 'h-full min-h-0 flex flex-col' : ''}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-sm font-display font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                Density of States (DOS)
              </h3>
              {hoveredDos ? (
                <span className="hidden sm:inline text-[10.5px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-black/[0.04] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#e5e5ea]">
                  E={hoveredDos.energy.toFixed(2)} eV · occ={hoveredDos.occupied.toFixed(3)} · virt={hoveredDos.virtual.toFixed(3)}
                </span>
              ) : (
                dosSpectrum.omittedCoreCount > 0 && (
                  <span className="hidden md:inline text-[10px] font-mono text-[#8e8e93]">
                    ({dosSpectrum.omittedCoreCount} deep core MO omitted)
                  </span>
                )
              )}
            </div>
            <div className="flex items-center gap-2">
              {renderSpinToggle('dos')}
              <div className="inline-flex rounded-md rainbow-glass-track p-0.5 text-[10px] font-mono">
                {(['frontier', 'full'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setDosRange(r)}
                    className={`px-2 py-0.5 rounded-[5px] capitalize cursor-pointer transition-colors ${
                      dosRange === r
                        ? 'bg-white/90 dark:bg-white/15 text-[#0f172a] dark:text-[#ffffff] font-medium'
                        : 'text-[#5c6370] dark:text-[#8b93a6]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <span className="hidden lg:inline-flex items-center gap-2 text-[10px] font-mono text-[#6e6e73] dark:text-[#98989d]">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#0071e3] dark:bg-[#0a84ff]" /> Occ
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#ff9f0a]" /> Virt
                </span>
              </span>
            </div>
          </div>
          <svg
            viewBox="0 0 380 225"
            preserveAspectRatio="xMidYMid meet"
            className={fillHeight ? 'w-full h-48 lg:h-auto lg:flex-1 lg:min-h-0' : 'w-full h-48 2xl:h-56'}
            role="img"
            aria-label="Gaussian-broadened electronic density of states curve"
            onMouseLeave={() => setHoveredDosIdx(null)}
            onMouseMove={(e) => {
              if (!dosSpectrum.points.length) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const xSvg = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 380;
              const frac = Math.min(1, Math.max(0, (xSvg - 46) / 314));
              setHoveredDosIdx(Math.round(frac * (dosSpectrum.points.length - 1)));
            }}
          >
            <defs>
              <linearGradient id="dosOccGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0071e3" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#0071e3" stopOpacity="0.03" />
              </linearGradient>
              <linearGradient id="dosVirtGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ff9f0a" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#ff9f0a" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Gridlines */}
            {[0.25, 0.5, 0.75, 1].map((t) => {
              const gy = 178 - t * 144;
              return (
                <line
                  key={t}
                  x1="46"
                  y1={gy}
                  x2="360"
                  y2={gy}
                  className="stroke-black/[0.07] dark:stroke-white/[0.08]"
                  strokeWidth="1"
                  strokeDasharray="2 3"
                />
              );
            })}

            {/* Highlight HOMO-LUMO gap region */}
            {homoX !== null && lumoX !== null && lumoX > homoX && (
              <rect
                x={homoX}
                y="34"
                width={lumoX - homoX}
                height="144"
                className="fill-emerald-500/[0.08]"
              />
            )}

            {/* Discrete MO tick impulses */}
            {energies.map((e, idx) => {
              if (e < dosSpectrum.minE || e > dosSpectrum.maxE) return null;
              const tx = dosMapX(e);
              const isOcc = (occupations[idx] ?? 0) > 0;
              return (
                <line
                  key={idx}
                  x1={tx}
                  y1="178"
                  x2={tx}
                  y2={isOcc ? '168' : '171'}
                  className={isOcc ? 'stroke-[#0071e3]/70' : 'stroke-[#ff9f0a]/70'}
                  strokeWidth="1.2"
                />
              );
            })}

            {dosOccPath && <path d={dosOccPath} fill="url(#dosOccGrad)" />}
            {dosVirtPath && <path d={dosVirtPath} fill="url(#dosVirtGrad)" />}
            {dosOccLine && (
              <polyline fill="none" className="stroke-[#0071e3] dark:stroke-[#0a84ff]" strokeWidth="2" points={dosOccLine} />
            )}
            {dosVirtLine && (
              <polyline
                fill="none"
                className="stroke-[#d97706] dark:stroke-[#ff9f0a]"
                strokeWidth="1.8"
                strokeDasharray="4 2.5"
                points={dosVirtLine}
              />
            )}

            {/* Axes & X ticks */}
            <line x1="46" y1="30" x2="46" y2="178" className="stroke-black/15 dark:stroke-white/15" strokeWidth="1" />
            <line x1="46" y1="178" x2="360" y2="178" className="stroke-black/15 dark:stroke-white/15" strokeWidth="1" />
            <text x="40" y="38" textAnchor="end" className="text-[8.5px] font-mono fill-[#8e8e93]">
              {dosSpectrum.maxDos.toFixed(1)}
            </text>
            <text x="40" y="180" textAnchor="end" className="text-[8.5px] font-mono fill-[#8e8e93]">
              0
            </text>
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const eVal = dosSpectrum.minE + t * (dosSpectrum.maxE - dosSpectrum.minE);
              return (
                <text
                  key={t}
                  x={46 + t * 314}
                  y="192"
                  textAnchor="middle"
                  className="text-[8.5px] font-mono tabular-nums fill-[#8e8e93]"
                >
                  {eVal.toFixed(0)}
                </text>
              );
            })}
            <text x="203" y="210" textAnchor="middle" className="text-[9.5px] font-mono fill-[#6e6e73] dark:fill-[#98989d]">
              Orbital Energy (eV) · Gaussian σ = 0.8 eV
            </text>

            {/* HOMO/LUMO vertical markers */}
            {homoX !== null && (
              <line x1={homoX} y1="34" x2={homoX} y2="178" className="stroke-[#0071e3]/55" strokeWidth="1" strokeDasharray="3 2" />
            )}
            {lumoX !== null && (
              <line x1={lumoX} y1="34" x2={lumoX} y2="178" className="stroke-[#ff9f0a]/60" strokeWidth="1" strokeDasharray="3 2" />
            )}

            {/* Interactive hover crosshair */}
            {hoveredDos && (
              <g>
                <line
                  x1={dosMapX(hoveredDos.energy)}
                  y1="30"
                  x2={dosMapX(hoveredDos.energy)}
                  y2="178"
                  className="stroke-[#1d1d1f]/40 dark:stroke-white/40"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                />
                <circle
                  cx={dosMapX(hoveredDos.energy)}
                  cy={dosMapY(Math.max(hoveredDos.occupied, hoveredDos.virtual))}
                  r="3.5"
                  className="fill-[#0071e3] dark:fill-[#0a84ff] stroke-white dark:stroke-[#1e1e1e]"
                  strokeWidth="1.2"
                />
              </g>
            )}
          </svg>
        </div>
      )}

      {showCharges && (
        <div className={fillHeight ? 'h-full min-h-0 flex flex-col' : ''}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-sm font-display font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                Mulliken Partial Charges
              </h3>
              {hoveredAtom && (
                <span className="hidden sm:inline text-[10.5px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-black/[0.04] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#e5e5ea]">
                  {hoveredAtom.element}{hoveredAtom.atomIndex + 1}: {hoveredAtom.charge >= 0 ? '+' : ''}
                  {hoveredAtom.charge.toFixed(4)} e
                  {hoveredCoord
                    ? ` · (${hoveredCoord[0].toFixed(2)}, ${hoveredCoord[1].toFixed(2)}, ${hoveredCoord[2].toFixed(2)}) Å`
                    : ''}
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 text-[10.5px] font-mono text-[#6e6e73] dark:text-[#98989d]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-[#0071e3] dark:bg-[#0a84ff]" /> +δ (poor)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-[#ea4335] dark:bg-[#ff6961]" /> −δ (rich)
              </span>
              <span className="tabular-nums">μ = {calculation.dipole_debye.toFixed(3)} D</span>
            </div>
          </div>
          <div className="overflow-x-auto flex-1 min-h-0 flex items-center">
            <svg
              viewBox={`0 0 ${chargeVbWidth} 215`}
              preserveAspectRatio="xMidYMid meet"
              className="w-full h-44 lg:h-full lg:min-h-0"
              style={{ minWidth: charges.length > 10 ? `${chargeVbWidth}px` : undefined }}
              role="img"
              aria-label="Mulliken partial atomic charges diverging bar chart"
              onMouseLeave={() => setHoveredAtomIdx(null)}
            >
              {[-1, -0.5, 0, 0.5, 1].map((frac) => {
                const gy = zeroChargeY - frac * 72;
                const qVal = frac * chargeScale;
                return (
                  <g key={frac}>
                    <line
                      x1="48"
                      y1={gy}
                      x2={chargeVbWidth - 16}
                      y2={gy}
                      className={
                        frac === 0
                          ? 'stroke-black/30 dark:stroke-white/30'
                          : 'stroke-black/[0.07] dark:stroke-white/[0.08]'
                      }
                      strokeWidth={frac === 0 ? 1.2 : 1}
                      strokeDasharray={frac === 0 ? undefined : '2 3'}
                    />
                    <text
                      x="42"
                      y={gy + 3}
                      textAnchor="end"
                      className="text-[8.5px] font-mono tabular-nums fill-[#8e8e93]"
                    >
                      {qVal > 0 ? `+${qVal.toFixed(2)}` : qVal.toFixed(2)}
                    </text>
                  </g>
                );
              })}

              {charges.map((c, idx) => {
                const slotW = chargePlotW / Math.max(charges.length, 1);
                const cx = 52 + idx * slotW + slotW / 2;
                const barW = Math.min(26, Math.max(10, slotW * 0.62));
                const barH = (Math.abs(c.charge) / chargeScale) * 72;
                const isPos = c.charge >= 0;
                const barY = isPos ? zeroChargeY - barH : zeroChargeY;
                const isHov = hoveredAtomIdx === idx;
                const dim = hoveredAtomIdx !== null && !isHov;
                return (
                  <g
                    key={c.atomIndex}
                    opacity={dim ? 0.38 : 1}
                    className="transition-opacity cursor-pointer"
                    onMouseEnter={() => setHoveredAtomIdx(idx)}
                  >
                    <rect
                      x={cx - slotW / 2}
                      y="24"
                      width={slotW}
                      height="168"
                      fill="transparent"
                    />
                    <rect
                      x={cx - barW / 2}
                      y={barY}
                      width={barW}
                      height={Math.max(1.5, barH)}
                      rx="3"
                      className={
                        isPos
                          ? 'fill-[#0071e3] dark:fill-[#0a84ff]'
                          : 'fill-[#ea4335] dark:fill-[#ff6961]'
                      }
                    >
                      <title>
                        {c.element}{c.atomIndex + 1}: {c.charge >= 0 ? '+' : ''}{c.charge.toFixed(4)} e
                      </title>
                    </rect>
                    <text
                      x={cx}
                      y={isPos ? barY - 4 : barY + Math.max(1.5, barH) + 10}
                      textAnchor="middle"
                      className={`text-[8px] font-mono tabular-nums ${
                        isPos
                          ? 'fill-[#0071e3] dark:fill-[#60a5fa]'
                          : 'fill-[#c5221f] dark:fill-[#ff8a80]'
                      }`}
                    >
                      {c.charge >= 0 ? `+${c.charge.toFixed(2)}` : c.charge.toFixed(2)}
                    </text>
                    <text
                      x={cx}
                      y="198"
                      textAnchor="middle"
                      className="text-[9.5px] font-mono fill-[#1d1d1f] dark:fill-[#d1d1d6]"
                    >
                      {c.element}{c.atomIndex + 1}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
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
