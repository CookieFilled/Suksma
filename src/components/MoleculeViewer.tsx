import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Minus, Plus, RotateCcw, Tag } from 'lucide-react';
import { resolveSystemSpec } from '../quantum/constants';
import { getElementBySymbol } from '../quantum/elements';
import { useMotionEngine } from '../motion/SmoothScrollProvider';
import {
  buildCenteredMoleculeGeometry,
  getContrastInk,
  type MoleculeRenderMode,
  type Vec3Tuple,
} from '../utils/molecule3d';
import {
  detectWebGlCapability,
  MoleculeSceneController,
  type ProjectedLabelPositions,
} from '../utils/moleculeScene';
import type { AtomCoordinate, CalculationOutput, MoleculeId } from '../types/quantum';

const ZERO_VEC: Vec3Tuple = [0, 0, 0];

interface MoleculeViewerProps {
  molecule: MoleculeId;
  xyz?: string;
  charge?: number;
  spin?: number;
  calculation: CalculationOutput | null;
  visible?: boolean;
}

export const MoleculeViewer: React.FC<MoleculeViewerProps> = ({
  molecule,
  xyz,
  charge = 0,
  spin,
  calculation,
  visible = true,
}) => {
  const { reducedMotion } = useMotionEngine();
  const [renderMode, setRenderMode] = useState<MoleculeRenderMode>('ball-stick');
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [hoveredAtom, setHoveredAtom] = useState<number | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<MoleculeSceneController | null>(null);
  const atomLabelRefs = useRef<Array<HTMLDivElement | null>>([]);
  const dipoleLabelRef = useRef<HTMLDivElement | null>(null);
  const lastMoleculeKeyRef = useRef<string>('');
  const showLabelsRef = useRef<boolean>(showLabels);
  showLabelsRef.current = showLabels;
  const renderModeRef = useRef<MoleculeRenderMode>(renderMode);
  renderModeRef.current = renderMode;

  const previewSpec = useMemo(() => {
    try {
      return resolveSystemSpec({ molecule, xyz, charge, spin });
    } catch {
      return null;
    }
  }, [molecule, xyz, charge, spin]);

  const atoms: AtomCoordinate[] = useMemo(() => {
    if (calculation && calculation.atoms?.length) {
      return calculation.atoms;
    }
    if (previewSpec) {
      return previewSpec.atoms.map((a) => ({
        element: a.element,
        atomicNumber: a.atomicNumber,
        effectiveCharge: a.effectiveCharge,
        coordsAng: a.coordsAng,
      }));
    }
    return [];
  }, [calculation, previewSpec]);

  const geometrySummary = useMemo(
    () => buildCenteredMoleculeGeometry(atoms, renderMode),
    [atoms, renderMode]
  );

  const matchingCalc =
    calculation && calculation.atoms?.length === atoms.length ? calculation : null;
  const frontierOrbitals = matchingCalc?.frontier_orbitals ?? null;
  const activeOrbital =
    renderMode === 'homo'
      ? (frontierOrbitals?.homo ?? null)
      : renderMode === 'lumo'
        ? (frontierOrbitals?.lumo ?? null)
        : null;

  const displayName = matchingCalc?.name || previewSpec?.name || molecule;
  const displayFormula = matchingCalc?.formula || previewSpec?.formula || molecule;
  const displayPointGroup = matchingCalc?.point_group || previewSpec?.pointGroup || 'C1';
  const dipoleMag = matchingCalc?.dipole_debye ?? 0;
  const dipoleVec: Vec3Tuple = matchingCalc?.dipole_vector_debye ?? ZERO_VEC;
  const showDipoleLabel = dipoleMag >= 0.05;

  const atomBadges = useMemo(
    () =>
      atoms.map((atom, idx) => {
        const rec = getElementBySymbol(atom.element);
        const cpk = atom.element === 'H' ? '#e5e7eb' : rec?.cpkColor ?? '#0071e3';
        const mCharge = matchingCalc?.mulliken_charges[idx]?.charge ?? null;
        return {
          idx,
          symbol: atom.element,
          cpk,
          ink: getContrastInk(cpk),
          charge: mCharge,
        };
      }),
    [atoms, matchingCalc?.mulliken_charges]
  );

  const applyProjectedLabels = (positions: ProjectedLabelPositions) => {
    const visibleToggle = showLabelsRef.current;
    const showAtomChips = visibleToggle && renderModeRef.current !== 'space-fill';
    for (let i = 0; i < atomLabelRefs.current.length; i++) {
      const el = atomLabelRefs.current[i];
      if (!el) continue;
      const pos = positions.atoms[i];
      if (!showAtomChips || !pos || !pos.visible) {
        el.style.opacity = '0';
        continue;
      }
      const depthFade = Math.max(0.62, Math.min(1, 1.06 - Math.max(0, pos.depth) * 0.36));
      el.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${(pos.y + 18).toFixed(1)}px, 0) translate(-50%, 0)`;
      el.style.opacity = depthFade.toFixed(2);
    }

    const dipEl = dipoleLabelRef.current;
    if (dipEl) {
      const dip = positions.dipole;
      if (!visibleToggle || !dip || !dip.visible) {
        dipEl.style.opacity = '0';
      } else {
        dipEl.style.transform = `translate3d(${dip.x.toFixed(1)}px, ${dip.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        dipEl.style.opacity = '1';
      }
    }
  };

  // Mount Three.js WebGLRenderer once inside its dedicated isolated container.
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const { supported, isSoftwareGl } = detectWebGlCapability();
    if (!supported) {
      setWebglUnavailable(true);
      return;
    }

    const isDark = document.documentElement.classList.contains('dark');
    const controller = new MoleculeSceneController(
      mount,
      { isSoftwareGl, isDark, reducedMotion },
      {
        onHoverAtom: (idx) => setHoveredAtom(idx),
        onProjectLabels: (positions) => applyProjectedLabels(positions),
        onCameraAngles: (az, pol) => {
          const el = stageRef.current;
          if (el) {
            el.dataset.orbitAz = String(az);
            el.dataset.orbitEl = String(pol);
          }
        },
      }
    );
    controllerRef.current = controller;

    const themeObserver = new MutationObserver(() => {
      controller.applyTheme(document.documentElement.classList.contains('dark'));
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    const onVisibility = () => {
      if (!document.hidden) controller.requestRender();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      themeObserver.disconnect();
      controller.dispose();
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  // Synchronize molecular geometry, render style, and dipole vector without recreating the WebGL context.
  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    const coordSig = atoms
      .map((a) => `${a.element}:${a.coordsAng[0].toFixed(3)},${a.coordsAng[1].toFixed(3)},${a.coordsAng[2].toFixed(3)}`)
      .join(';');
    const moleculeKey = `${molecule}|${coordSig}`;
    const resetCamera = moleculeKey !== lastMoleculeKeyRef.current;
    lastMoleculeKeyRef.current = moleculeKey;

    controller.setMolecule({
      moleculeKey,
      moleculeId: calculation?.molecule || molecule,
      atoms,
      mode: renderMode,
      dipoleVector: dipoleVec,
      dipoleMagnitude: dipoleMag,
      frontierOrbitals,
      resetCamera,
    });
  }, [atoms, calculation?.molecule, dipoleMag, dipoleVec, frontierOrbitals, molecule, renderMode]);

  useEffect(() => {
    if (visible) {
      controllerRef.current?.requestRender();
    }
  }, [showLabels, atomBadges, visible]);

  const activeHoverAtom = hoveredAtom !== null ? atoms[hoveredAtom] : null;
  const activeHoverCharge =
    hoveredAtom !== null ? (calculation?.mulliken_charges[hoveredAtom]?.charge ?? null) : null;

  return (
    <div className="flex flex-col gap-3">
      {/* Open Apple Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-display font-semibold tracking-[-0.01em] text-[#1d1d1f] dark:text-[#f5f5f7]">
            3D Molecular Geometry &amp; Dipole
          </h3>
          <p className="text-xs text-[#6e6e73] dark:text-[#98989d]">
            {displayName} ({displayFormula}) · Point Group {displayPointGroup} · Drag to orbit
          </p>
        </div>
        <button
          type="button"
          onClick={() => controllerRef.current?.resetView()}
          aria-label="Reset molecule orientation"
          className="qb-interactive rainbow-glass-track inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1d1d1f] dark:text-[#f5f5f7] rounded-full whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#4285F4]" aria-hidden="true" />
          Reset
        </button>
      </div>

      {/* Non-Blurred 3D Studio WebGL Viewport with subtle chromatic perimeter frame */}
      <div className="prism-stage-frame bg-white/45 dark:bg-[#0e1018]/55 overflow-hidden">
        <div
          ref={stageRef}
          data-molecule-parallax
          data-testid="molecule-viewport"
          data-render-mode={renderMode}
          role="img"
          aria-label={`Interactive 3D molecular model of ${displayName}`}
          className="relative w-full h-72 cursor-grab active:cursor-grabbing select-none touch-none overflow-hidden"
        >
          {webglUnavailable ? (
            <div className="w-full h-full flex items-center justify-center px-6 text-center text-xs text-[#6e6e73] dark:text-[#98989d]">
              WebGL 3D rendering is unavailable in this browser. Enable hardware or software WebGL acceleration to inspect {displayName} in 3D.
            </div>
          ) : (
            <>
              <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />
              <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
                {atomBadges.map((badge, idx) => (
                  <div
                    key={`${badge.symbol}-${idx}`}
                    ref={(el) => {
                      atomLabelRefs.current[idx] = el;
                    }}
                    className="absolute top-0 left-0 flex flex-col items-center leading-none opacity-0 will-change-transform"
                  >
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/92 dark:bg-[#1c1c1e]/92 shadow-xs text-[10px] font-mono leading-none text-[#1d1d1f] dark:text-[#f5f5f7] whitespace-nowrap">
                      <span
                        style={{ backgroundColor: badge.cpk }}
                        className="w-1.5 h-1.5 rounded-full border border-black/15 shrink-0"
                      />
                      <span className="font-semibold">{badge.symbol}</span>
                      {badge.charge !== null && renderMode === 'ball-stick' && (
                        <span className="text-[9px] tabular-nums text-[#6e6e73] dark:text-[#98989d]">
                          {badge.charge >= 0 ? '+' : ''}
                          {badge.charge.toFixed(2)}
                        </span>
                      )}
                    </span>
                  </div>
                ))}
                {showDipoleLabel && (
                  <div
                    ref={dipoleLabelRef}
                    className="absolute top-0 left-0 px-2 py-0.5 rounded-md bg-white/94 dark:bg-[#1c1c1e]/94 shadow-xs text-[10px] font-mono font-semibold tabular-nums text-[#0071e3] dark:text-[#0a84ff] whitespace-nowrap opacity-0 will-change-transform"
                  >
                    mu = {dipoleMag.toFixed(3)} D
                  </div>
                )}
                {(renderMode === 'homo' || renderMode === 'lumo') && (
                  <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-2.5 px-2.5 py-1 rounded-full bg-white/90 dark:bg-[#1c1c1e]/90 shadow-xs text-[10px] font-mono text-[#1d1d1f] dark:text-[#f5f5f7]">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#2563eb] dark:bg-[#38bdf8]" />
                      +
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#e11d48] dark:bg-[#fb7185]" />
                      -
                    </span>
                    {activeOrbital ? (
                      <span className="tabular-nums text-[#5f6368] dark:text-[#98989d]">
                        {activeOrbital.label} #{activeOrbital.index + 1} ·{' '}
                        {activeOrbital.energy_ev.toFixed(2)} eV (occ {activeOrbital.occupation})
                      </span>
                    ) : (
                      <span className="text-[#5f6368] dark:text-[#98989d]">
                        Run calculation to compute {renderMode.toUpperCase()} lobes
                      </span>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Rainbow Glass Render Controls + Coordinate Telemetry Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          role="group"
          aria-label="3D Render style"
          className="relative inline-flex items-center rounded-full rainbow-glass-track p-0.5 text-[11px]"
        >
          {(
            [
              { id: 'ball-stick', label: 'Ball & Stick' },
              { id: 'space-fill', label: 'Space-Fill' },
              { id: 'homo', label: 'HOMO' },
              { id: 'lumo', label: 'LUMO' },
            ] as const
          ).map((opt) => {
            const active = renderMode === opt.id;
            const disabled =
              (opt.id === 'homo' && frontierOrbitals !== null && !frontierOrbitals.homo) ||
              (opt.id === 'lumo' && frontierOrbitals !== null && !frontierOrbitals.lumo);
            return (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => setRenderMode(opt.id)}
                aria-pressed={active}
                className={`relative px-3 py-1 rounded-full font-medium transition-colors z-10 whitespace-nowrap disabled:opacity-35 ${
                  active
                    ? 'text-[#1d1d1f] dark:text-[#f5f5f7]'
                    : 'text-[#5f6368] dark:text-[#98989d] hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="viewer-render-pill"
                    transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                    className="absolute inset-0 rounded-full rainbow-glass-pill -z-10"
                  />
                )}
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="inline-flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            aria-pressed={showLabels}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
              showLabels
                ? 'bg-[#e8f2fc] dark:bg-[#0a84ff]/20 text-[#0071e3] dark:text-[#0a84ff]'
                : 'bg-[#f2f2f7] dark:bg-[#1c1c1e] text-[#6e6e73] dark:text-[#98989d] hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7]'
            }`}
          >
            <Tag className="w-3 h-3" aria-hidden="true" />
            Labels
          </button>
          <div className="inline-flex items-center rounded-full bg-[#f2f2f7] dark:bg-[#1c1c1e] p-0.5">
            <button
              type="button"
              onClick={() => controllerRef.current?.zoomBy(1.22)}
              aria-label="Zoom out 3D molecule"
              className="p-1.5 rounded-full text-[#6e6e73] dark:text-[#98989d] hover:text-[#1d1d1f] dark:hover:text-white transition-colors"
            >
              <Minus className="w-3 h-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => controllerRef.current?.zoomBy(0.82)}
              aria-label="Zoom in 3D molecule"
              className="p-1.5 rounded-full text-[#6e6e73] dark:text-[#98989d] hover:text-[#1d1d1f] dark:hover:text-white transition-colors"
            >
              <Plus className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Inline Unboxed Geometry Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-[#6e6e73] dark:text-[#98989d]">
        {activeHoverAtom && hoveredAtom !== null ? (
          <span className="text-[#1d1d1f] dark:text-[#f5f5f7]">
            Atom #{hoveredAtom + 1} ({activeHoverAtom.element}, Z={activeHoverAtom.atomicNumber}): (
            {activeHoverAtom.coordsAng.map((v) => v.toFixed(3)).join(', ')}) A
            {activeHoverCharge !== null &&
              ` · q = ${activeHoverCharge >= 0 ? '+' : ''}${activeHoverCharge.toFixed(3)} e`}
          </span>
        ) : (
          <span>
            {atoms.length} {atoms.length === 1 ? 'atom' : 'atoms'} · {geometrySummary.bonds.length}{' '}
            {geometrySummary.bonds.length === 1 ? 'bond' : 'bonds'} · WebGL 3D
          </span>
        )}
        <span>
          {calculation?.basis_model ||
            (atoms.some((a) => a.atomicNumber > 36) ? 'Valence ECP (Z>36)' : 'All-Electron')}
        </span>
      </div>
    </div>
  );
};
