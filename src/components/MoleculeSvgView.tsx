import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { buildCenteredMoleculeGeometry, type MoleculeRenderMode, type Vec3Tuple } from '../utils/molecule3d';
import {
  buildTeardropPath,
  getDefaultSvgAngles,
  projectSceneToSvg,
} from '../utils/moleculeSvg';
import type { AtomCoordinate, FrontierOrbitalSpec } from '../types/quantum';

interface MoleculeSvgViewProps {
  moleculeId: string;
  moleculeKey: string;
  atoms: AtomCoordinate[];
  mode: MoleculeRenderMode;
  dipoleVector: Vec3Tuple;
  dipoleMagnitude: number;
  frontierOrbital: FrontierOrbitalSpec | null;
  mullikenCharges: Array<{ charge: number } | null>;
  showLabels: boolean;
  zoom: number;
  resetCounter: number;
  displayName: string;
  onHoverAtom: (index: number | null) => void;
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function tintTowardWhite(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const mix = (c: number) => Math.max(0, Math.min(255, Math.round(c + (255 - c) * amount)));
  return `#${mix(r).toString(16).padStart(2, '0')}${mix(g).toString(16).padStart(2, '0')}${mix(b).toString(16).padStart(2, '0')}`;
}

export const MoleculeSvgView: React.FC<MoleculeSvgViewProps> = ({
  moleculeId,
  moleculeKey,
  atoms,
  mode,
  dipoleVector,
  dipoleMagnitude,
  frontierOrbital,
  mullikenCharges,
  showLabels,
  zoom,
  resetCounter,
  displayName,
  onHoverAtom,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  const [size, setSize] = useState<{ w: number; h: number }>({ w: 560, h: 280 });
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );

  const defaultAngles = useMemo(() => {
    const geom = buildCenteredMoleculeGeometry(atoms, mode);
    return getDefaultSvgAngles(moleculeId, geom.boundingRadius, atoms.length, mode);
  }, [atoms, mode, moleculeId]);

  const [angles, setAngles] = useState<{ yaw: number; pitch: number }>(defaultAngles);

  // Reset framing cleanly when molecule changes or user hits Reset.
  useEffect(() => {
    setAngles(defaultAngles);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moleculeKey, resetCounter]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 10 && rect.height > 10) {
        setSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const mo = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, []);

  const projection = useMemo(
    () =>
      projectSceneToSvg({
        atoms,
        mode,
        dipoleVector,
        dipoleMagnitude,
        frontierOrbital: mode === 'homo' || mode === 'lumo' ? frontierOrbital : null,
        yaw: angles.yaw,
        pitch: angles.pitch,
        zoom,
        width: size.w,
        height: size.h,
      }),
    [atoms, mode, dipoleVector, dipoleMagnitude, frontierOrbital, angles.yaw, angles.pitch, zoom, size.w, size.h]
  );

  // Deduplicate CPK colors for SVG radial gradient defs.
  const uniqueColors = useMemo(() => {
    const map = new Map<string, { id: string; hex: string; metallic: boolean }>();
    for (const item of projection.items) {
      if (item.kind !== 'atom') continue;
      const key = `${item.cpkColor}-${item.isMetallic ? 'm' : 'n'}`;
      if (!map.has(key)) {
        map.set(key, {
          id: `${uid}-atom-${map.size}`,
          hex: item.cpkColor,
          metallic: item.isMetallic,
        });
      }
    }
    return map;
  }, [projection.items, uid]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, yaw: angles.yaw, pitch: angles.pitch };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const nextPitch = Math.max(-1.42, Math.min(1.42, d.pitch + dy * 0.0085));
    setAngles({ yaw: d.yaw - dx * 0.0095, pitch: nextPitch });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const bgStroke = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.09)';
  const bondOutline = isDark ? 'rgba(15, 23, 42, 0.65)' : 'rgba(15, 23, 42, 0.18)';
  const posFill = isDark ? '#38bdf8' : '#2563eb';
  const negFill = isDark ? '#fb7185' : '#e11d48';
  const dipoleColor = isDark ? '#38bdf8' : '#005fb8';

  const stageBg = isDark ? '#131622' : '#f6f8fd';

  return (
    <div
      ref={containerRef}
      data-testid="molecule-svg-stage"
      className="relative w-full h-full overflow-hidden"
      style={{ backgroundColor: stageBg }}
    >
      <svg
        viewBox={`0 0 ${projection.width} ${projection.height}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`Interactive SVG vector molecular diagram of ${displayName}`}
        data-testid="molecule-svg-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          dragRef.current = null;
          setHoveredIdx(null);
          onHoverAtom(null);
        }}
        className="w-full h-full block cursor-grab active:cursor-grabbing select-none touch-none"
      >
        <defs>
          {/* Subtle calibration blueprint grid */}
          <pattern id={`${uid}-grid`} width="28" height="28" patternUnits="userSpaceOnUse">
            <path
              d="M 28 0 L 0 0 0 28"
              fill="none"
              stroke={isDark ? 'rgba(148,163,184,0.06)' : 'rgba(15,23,42,0.045)'}
              strokeWidth="0.75"
            />
          </pattern>

          {/* Shaded CPK sphere gradients */}
          {Array.from(uniqueColors.values()).map((entry) => (
            <radialGradient key={entry.id} id={entry.id} cx="34%" cy="30%" r="68%">
              <stop offset="0%" stopColor={tintTowardWhite(entry.hex, entry.metallic ? 0.78 : 0.62)} />
              <stop offset="46%" stopColor={entry.hex} />
              <stop offset="100%" stopColor={shadeHex(entry.hex, entry.metallic ? 0.42 : 0.56)} />
            </radialGradient>
          ))}

          {/* HOMO / LUMO phase lobe gradients */}
          <radialGradient id={`${uid}-lobe-pos`} cx="38%" cy="34%" r="70%">
            <stop offset="0%" stopColor={tintTowardWhite(posFill, 0.55)} stopOpacity={isDark ? 0.76 : 0.68} />
            <stop offset="70%" stopColor={posFill} stopOpacity={isDark ? 0.52 : 0.46} />
            <stop offset="100%" stopColor={shadeHex(posFill, 0.75)} stopOpacity={isDark ? 0.64 : 0.56} />
          </radialGradient>
          <radialGradient id={`${uid}-lobe-neg`} cx="38%" cy="34%" r="70%">
            <stop offset="0%" stopColor={tintTowardWhite(negFill, 0.55)} stopOpacity={isDark ? 0.76 : 0.68} />
            <stop offset="70%" stopColor={negFill} stopOpacity={isDark ? 0.52 : 0.46} />
            <stop offset="100%" stopColor={shadeHex(negFill, 0.75)} stopOpacity={isDark ? 0.64 : 0.56} />
          </radialGradient>

          {/* Subtle dipole arrowhead */}
          <marker
            id={`${uid}-dipole-arrow`}
            markerWidth="9"
            markerHeight="9"
            refX="7"
            refY="4.5"
            orient="auto"
          >
            <path d="M 0 1 L 8 4.5 L 0 8 Z" fill={dipoleColor} />
          </marker>
        </defs>

        {/* Subtle vector background grid & calibration rings */}
        <rect x="0" y="0" width={projection.width} height={projection.height} fill={`url(#${uid}-grid)`} />
        <ellipse
          cx={projection.width * 0.5}
          cy={projection.height * 0.58}
          rx={Math.min(projection.width, projection.height) * 0.34}
          ry={Math.min(projection.width, projection.height) * 0.14}
          fill="none"
          stroke={bgStroke}
          strokeWidth="1"
        />
        <ellipse
          cx={projection.width * 0.5}
          cy={projection.height * 0.58}
          rx={Math.min(projection.width, projection.height) * 0.42}
          ry={Math.min(projection.width, projection.height) * 0.175}
          fill="none"
          stroke={bgStroke}
          strokeWidth="0.75"
          strokeDasharray="4 4"
        />

        {/* Depth-sorted scene primitives */}
        {projection.items.map((item) => {
          if (item.kind === 'bond') {
            const cA = item.colorA === '#ffffff' || item.colorA === '#f8fafc'
              ? isDark ? '#94a3b8' : '#cbd5e1'
              : shadeHex(item.colorA, isDark ? 1.05 : 0.9);
            const cB = item.colorB === '#ffffff' || item.colorB === '#f8fafc'
              ? isDark ? '#94a3b8' : '#cbd5e1'
              : shadeHex(item.colorB, isDark ? 1.05 : 0.9);
            return (
              <g key={item.key} strokeLinecap="round">
                {item.segmentsA.map((s, idx) => (
                  <React.Fragment key={`a-${idx}`}>
                    <line
                      x1={s.x1}
                      y1={s.y1}
                      x2={s.x2}
                      y2={s.y2}
                      stroke={bondOutline}
                      strokeWidth={item.strokeWidth + 1.6}
                    />
                    <line
                      x1={s.x1}
                      y1={s.y1}
                      x2={s.x2}
                      y2={s.y2}
                      stroke={cA}
                      strokeWidth={item.strokeWidth}
                    />
                  </React.Fragment>
                ))}
                {item.segmentsB.map((s, idx) => (
                  <React.Fragment key={`b-${idx}`}>
                    <line
                      x1={s.x1}
                      y1={s.y1}
                      x2={s.x2}
                      y2={s.y2}
                      stroke={bondOutline}
                      strokeWidth={item.strokeWidth + 1.6}
                    />
                    <line
                      x1={s.x1}
                      y1={s.y1}
                      x2={s.x2}
                      y2={s.y2}
                      stroke={cB}
                      strokeWidth={item.strokeWidth}
                    />
                  </React.Fragment>
                ))}
                {item.aromaticDash && (
                  <line
                    x1={item.aromaticDash.x1}
                    y1={item.aromaticDash.y1}
                    x2={item.aromaticDash.x2}
                    y2={item.aromaticDash.y2}
                    stroke={isDark ? '#cbd5e1' : '#334155'}
                    strokeWidth={Math.max(1.5, item.strokeWidth * 0.56)}
                    strokeDasharray="4.5 3.5"
                  />
                )}
              </g>
            );
          }

          if (item.kind === 'ring') {
            return (
              <g key={item.key}>
                <path
                  d={item.pathD}
                  fill="none"
                  stroke={isDark ? 'rgba(203,213,225,0.45)' : 'rgba(71,85,105,0.42)'}
                  strokeWidth="1.25"
                />
                {item.beads.map((b, bi) => (
                  <circle
                    key={bi}
                    cx={b.x}
                    cy={b.y}
                    r={b.r}
                    fill={isDark ? '#38bdf8' : '#0284c7'}
                    stroke={isDark ? '#0f172a' : '#ffffff'}
                    strokeWidth="1"
                  />
                ))}
              </g>
            );
          }

          if (item.kind === 'lobe') {
            const gradId = item.sign > 0 ? `${uid}-lobe-pos` : `${uid}-lobe-neg`;
            const strokeColor = item.sign > 0 ? posFill : negFill;
            if (item.shape === 'sphere') {
              return (
                <circle
                  key={item.key}
                  cx={item.ox}
                  cy={item.oy}
                  r={item.radius}
                  fill={`url(#${gradId})`}
                  stroke={strokeColor}
                  strokeOpacity={0.72}
                  strokeWidth="1.15"
                  pointerEvents="none"
                />
              );
            }
            return (
              <path
                key={item.key}
                d={buildTeardropPath(item.length)}
                transform={`translate(${item.ox.toFixed(2)}, ${item.oy.toFixed(2)}) rotate(${item.angleDeg.toFixed(2)})`}
                fill={`url(#${gradId})`}
                stroke={strokeColor}
                strokeOpacity={0.78}
                strokeWidth="1.1"
                pointerEvents="none"
              />
            );
          }

          // Atom sphere.
          const gradEntry = uniqueColors.get(`${item.cpkColor}-${item.isMetallic ? 'm' : 'n'}`);
          const hovered = hoveredIdx === item.index;
          const rimStroke = hovered
            ? isDark ? '#38bdf8' : '#005fb8'
            : isDark ? 'rgba(15,23,42,0.72)' : 'rgba(15,23,42,0.28)';
          return (
            <g
              key={item.key}
              className="cursor-pointer"
              onPointerEnter={() => {
                setHoveredIdx(item.index);
                onHoverAtom(item.index);
              }}
              onPointerLeave={() => {
                setHoveredIdx(null);
                onHoverAtom(null);
              }}
            >
              <circle
                cx={item.x}
                cy={item.y}
                r={item.r}
                fill={gradEntry ? `url(#${gradEntry.id})` : item.cpkColor}
                stroke={rimStroke}
                strokeWidth={hovered ? 2.2 : 1.05}
              />
              {item.r >= 10 && (!showLabels || mode === 'space-fill') && (
                <text
                  x={item.x}
                  y={item.y + 3.5}
                  textAnchor="middle"
                  fontSize={Math.max(8, Math.min(12.5, item.r * 0.72))}
                  fontWeight={600}
                  fontFamily="var(--font-mono)"
                  fill={item.inkColor}
                  pointerEvents="none"
                >
                  {item.element}
                </text>
              )}
            </g>
          );
        })}

        {/* Dipole vector arrow overlay */}
        {projection.dipole && (
          <g pointerEvents="none">
            <line
              x1={projection.dipole.x1}
              y1={projection.dipole.y1}
              x2={projection.dipole.x2}
              y2={projection.dipole.y2}
              stroke={dipoleColor}
              strokeWidth="2.8"
              strokeLinecap="round"
              markerEnd={`url(#${uid}-dipole-arrow)`}
            />
            {showLabels && (
              <g transform={`translate(${projection.dipole.labelX.toFixed(1)}, ${projection.dipole.labelY.toFixed(1)})`}>
                <rect
                  x="-38"
                  y="-10"
                  width="76"
                  height="20"
                  rx="4"
                  fill={isDark ? 'rgba(30,30,30,0.92)' : 'rgba(255,255,255,0.94)'}
                  stroke={isDark ? 'rgba(0,120,212,0.7)' : 'rgba(0,95,184,0.45)'}
                  strokeWidth="1"
                />
                <text
                  x="0"
                  y="3.5"
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight={600}
                  fontFamily="var(--font-mono)"
                  fill={isDark ? '#4fc1ff' : '#005fb8'}
                >
                  mu = {projection.dipole.magnitude.toFixed(3)} D
                </text>
              </g>
            )}
          </g>
        )}

        {/* Crisp Mulliken charge + symbol badges when Labels are enabled */}
        {showLabels && mode !== 'space-fill' && (
          <g pointerEvents="none">
            {projection.labels.map((lbl) => {
              const mCharge = mullikenCharges[lbl.index]?.charge ?? null;
              const showCharge = mCharge !== null && mode === 'ball-stick';
              const text = showCharge
                ? `${lbl.symbol} ${mCharge >= 0 ? '+' : ''}${mCharge.toFixed(2)}`
                : lbl.symbol;
              const pillW = Math.max(24, text.length * 6.2 + 16);
              const ly = lbl.y + lbl.r + 12;
              return (
                <g key={`lbl-${lbl.index}`} transform={`translate(${lbl.x.toFixed(1)}, ${ly.toFixed(1)})`}>
                  <rect
                    x={(-pillW / 2).toFixed(1)}
                    y="-8"
                    width={pillW.toFixed(1)}
                    height="16"
                    rx="3"
                    fill={isDark ? 'rgba(30,30,30,0.92)' : 'rgba(255,255,255,0.94)'}
                    stroke={isDark ? '#3c3c3c' : '#cecece'}
                    strokeWidth="0.9"
                  />
                  <rect
                    x={(-pillW / 2 + 4.5).toFixed(1)}
                    y="-3"
                    width="6"
                    height="6"
                    rx="1.5"
                    fill={lbl.cpkColor}
                    stroke="rgba(0,0,0,0.22)"
                    strokeWidth="0.5"
                  />
                  <text
                    x={(-pillW / 2 + 13.5).toFixed(1)}
                    y="3.3"
                    fontSize="9.5"
                    fontFamily="var(--font-mono)"
                    fontWeight={600}
                    fill={isDark ? '#e2e8f0' : '#1f2328'}
                  >
                    {text}
                  </text>
                </g>
              );
            })}
          </g>
        )}
      </svg>
    </div>
  );
};
