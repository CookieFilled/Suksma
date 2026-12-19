/**
 * Pure 3D-to-2D SVG molecular projection helpers for vector diagram mode.
 * Mirrors MoleculeSceneController framing, multi-order covalent bonds, aromatic rings,
 * single-atom orbital tracks, dipole arrows, and simplified HOMO/LUMO phase lobes
 * without requiring WebGL or any DOM APIs.
 */

import {
  buildCenteredMoleculeGeometry,
  computeAtomVisualRadius,
  computeDefaultCameraOffset,
  computePerpendicularAxis,
  getContrastInk,
  getElementSurfaceFinish,
  type BondOrder,
  type CenteredAtom3D,
  type MoleculeRenderMode,
  type Vec3Tuple,
} from './molecule3d';
import type { AtomCoordinate, FrontierOrbitalSpec } from '../types/quantum';

export interface SvgViewAngles {
  yaw: number;
  pitch: number;
}

export interface SvgPoint2D {
  x: number;
  y: number;
  rz: number;
  persp: number;
}

export interface SvgBondSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  dashed: boolean;
}

export interface SvgBondItem {
  kind: 'bond';
  key: string;
  depth: number;
  order: BondOrder;
  a: number;
  b: number;
  colorA: string;
  colorB: string;
  midX: number;
  midY: number;
  strokeWidth: number;
  segmentsA: SvgBondSegment[];
  segmentsB: SvgBondSegment[];
  aromaticDash: SvgBondSegment | null;
}

export interface SvgAtomItem {
  kind: 'atom';
  key: string;
  depth: number;
  index: number;
  element: string;
  atomicNumber: number;
  coordsAng: Vec3Tuple;
  x: number;
  y: number;
  r: number;
  cpkColor: string;
  inkColor: string;
  isMetallic: boolean;
}

export interface SvgOrbitalLobeItem {
  kind: 'lobe';
  key: string;
  depth: number;
  shape: 'teardrop' | 'sphere';
  sign: 1 | -1;
  ox: number;
  oy: number;
  tx: number;
  ty: number;
  radius: number;
  length: number;
  angleDeg: number;
}

export interface SvgRingBead {
  x: number;
  y: number;
  r: number;
  rz: number;
}

export interface SvgOrbitRingItem {
  kind: 'ring';
  key: string;
  depth: number;
  pathD: string;
  beads: SvgRingBead[];
  color: string;
}

export interface SvgDipoleArrow {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  angleDeg: number;
  labelX: number;
  labelY: number;
  magnitude: number;
}

export interface SvgAtomLabelAnchor {
  index: number;
  symbol: string;
  cpkColor: string;
  inkColor: string;
  x: number;
  y: number;
  r: number;
  depth: number;
}

export type SvgDrawableItem = SvgBondItem | SvgAtomItem | SvgOrbitalLobeItem | SvgOrbitRingItem;

export interface SvgSceneInput {
  atoms: AtomCoordinate[];
  mode: MoleculeRenderMode;
  dipoleVector: Vec3Tuple;
  dipoleMagnitude: number;
  frontierOrbital: FrontierOrbitalSpec | null;
  yaw: number;
  pitch: number;
  zoom: number;
  width: number;
  height: number;
}

export interface SvgSceneProjection {
  items: SvgDrawableItem[];
  labels: SvgAtomLabelAnchor[];
  dipole: SvgDipoleArrow | null;
  width: number;
  height: number;
  scale: number;
  atomCount: number;
  bondCount: number;
}

function normalize3(v: Vec3Tuple): Vec3Tuple | null {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-6) return null;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function add3(a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function sub3(a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function scale3(v: Vec3Tuple, s: number): Vec3Tuple {
  return [v[0] * s, v[1] * s, v[2] * s];
}

/**
 * Matches MoleculeSceneController's initial three-quarter framing for seamless 3D <-> SVG parity.
 */
export function getDefaultSvgAngles(
  moleculeId: string,
  boundingRadius: number,
  atomCount: number,
  mode: MoleculeRenderMode = 'ball-stick'
): SvgViewAngles {
  const offset = computeDefaultCameraOffset(moleculeId, boundingRadius, atomCount, mode);
  const yaw = Math.atan2(offset[0], offset[2]);
  const pitch = Math.atan2(offset[1], Math.max(Math.hypot(offset[0], offset[2]), 1e-6));
  return { yaw, pitch };
}

/**
 * Rotates a 3D world coordinate into camera space (X right, Y up, Z toward viewer).
 */
export function rotatePoint3D(p: Vec3Tuple, yaw: number, pitch: number): Vec3Tuple {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = p[0] * cy - p[2] * sy;
  const z1 = p[0] * sy + p[2] * cy;

  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const y2 = p[1] * cp - z1 * sp;
  const z2 = p[1] * sp + z1 * cp;

  return [x1, y2, z2];
}

/**
 * Projects a 3D point into SVG screen coordinates using weak perspective.
 */
export function projectPointToSvg(
  p: Vec3Tuple,
  yaw: number,
  pitch: number,
  scale: number,
  centerX: number,
  centerY: number,
  cameraDist: number
): SvgPoint2D {
  const [rx, ry, rz] = rotatePoint3D(p, yaw, pitch);
  const persp = cameraDist / Math.max(1.2, cameraDist - rz);
  return {
    x: centerX + rx * scale * persp,
    y: centerY - ry * scale * persp,
    rz,
    persp,
  };
}

/**
 * Generates a smooth teardrop SVG path centered at (0, 0) extending along +X to length L.
 */
export function buildTeardropPath(length: number): string {
  const L = Math.max(1, length);
  const w = L * 0.44;
  return [
    'M 0 0',
    `C ${(L * 0.24).toFixed(2)} ${(-w * 0.42).toFixed(2)}, ${(L * 0.72).toFixed(2)} ${(-w).toFixed(2)}, ${L.toFixed(2)} 0`,
    `C ${(L * 0.72).toFixed(2)} ${w.toFixed(2)}, ${(L * 0.24).toFixed(2)} ${(w * 0.42).toFixed(2)}, 0 0`,
    'Z',
  ].join(' ');
}

function rotateEulerXYZ(v: Vec3Tuple, rx: number, ry: number, rz: number): Vec3Tuple {
  let [x, y, z] = v;
  // Rotate X
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  [y, z] = [y * cx - z * sx, y * sx + z * cx];
  // Rotate Y
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  [x, z] = [x * cy + z * sy, -x * sy + z * cy];
  // Rotate Z
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  [x, y] = [x * cz - y * sz, x * sz + y * cz];
  return [x, y, z];
}

function buildSingleAtomRings(
  atom: CenteredAtom3D,
  mode: MoleculeRenderMode,
  proj: (p: Vec3Tuple) => SvgPoint2D,
  baseScale: number
): SvgOrbitRingItem[] {
  const baseR = computeAtomVisualRadius(atom.covalentRadiusAng, mode, 1);
  const ringCount = mode === 'space-fill' ? 1 : atom.twoS >= 3 ? 3 : atom.period >= 2 ? 2 : 1;
  const tilts: Array<[number, number, number]> = [
    [Math.PI * 0.36, Math.PI * 0.14, 0],
    [-Math.PI * 0.32, Math.PI * 0.42, Math.PI * 0.12],
    [Math.PI * 0.12, -Math.PI * 0.38, Math.PI * 0.44],
  ];
  const segments = 44;
  const out: SvgOrbitRingItem[] = [];

  for (let i = 0; i < ringCount; i++) {
    const [rx, ry, rz] = tilts[i];
    const rScale = baseR * (1.36 + i * 0.13);
    const frontPts: string[] = [];
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let s = 0; s <= segments; s++) {
      const theta = (s / segments) * Math.PI * 2;
      const local: Vec3Tuple = [Math.cos(theta) * rScale, Math.sin(theta) * rScale, 0];
      const pt = proj(rotateEulerXYZ(local, rx, ry, rz));
      if (pt.rz < minZ) minZ = pt.rz;
      if (pt.rz > maxZ) maxZ = pt.rz;
      frontPts.push(`${s === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`);
    }

    const beadCount = i === 0 && atom.atomicNumber === 1 ? 1 : 2;
    const beads: SvgRingBead[] = [];
    for (let b = 0; b < beadCount; b++) {
      const angle = i * 1.1 + (b * Math.PI * 2) / beadCount;
      const local: Vec3Tuple = [Math.cos(angle) * rScale, Math.sin(angle) * rScale, 0];
      const pt = proj(rotateEulerXYZ(local, rx, ry, rz));
      beads.push({
        x: pt.x,
        y: pt.y,
        r: Math.max(2.6, Math.min(5.2, 0.068 * baseScale * pt.persp)),
        rz: pt.rz,
      });
    }

    out.push({
      kind: 'ring',
      key: `ring-${i}`,
      // Split roughly behind vs in front of nucleus based on average tilted plane depth.
      depth: (minZ + maxZ) * 0.25 - 0.18 + i * 0.04,
      pathD: `${frontPts.join(' ')} Z`,
      beads,
      color: atom.cpkColor,
    });
  }

  return out;
}

function buildOrbitalLobes(
  orbital: FrontierOrbitalSpec | null,
  atoms: CenteredAtom3D[],
  proj: (p: Vec3Tuple) => SvgPoint2D,
  scale: number
): SvgOrbitalLobeItem[] {
  if (!orbital || !orbital.contributions || orbital.contributions.length !== atoms.length) {
    return [];
  }

  let maxAmp = 0;
  for (const c of orbital.contributions) {
    if (c.weight > maxAmp) maxAmp = c.weight;
  }
  if (maxAmp < 1e-6) return [];

  const baseScale = atoms.length === 1 ? 1.48 : 1.06;
  const lobes: SvgOrbitalLobeItem[] = [];

  const pushTeardrop = (
    key: string,
    origin: Vec3Tuple,
    dir: Vec3Tuple,
    worldLen: number,
    sign: 1 | -1
  ) => {
    if (worldLen < 0.09) return;
    const u = normalize3(dir);
    if (!u) return;
    const p0 = proj(origin);
    const tipWorld = add3(origin, scale3(u, worldLen * 1.08));
    const p1 = proj(tipWorld);
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const projLen = Math.hypot(dx, dy);
    const minVisible = worldLen * scale * p0.persp * 0.42;
    const lenPx = Math.max(projLen, minVisible);
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    lobes.push({
      kind: 'lobe',
      key,
      // Slight depth bias toward the tip keeps front-pointing lobes over atoms & back lobes behind.
      depth: p0.rz * 0.45 + p1.rz * 0.55,
      shape: 'teardrop',
      sign,
      ox: p0.x,
      oy: p0.y,
      tx: p1.x,
      ty: p1.y,
      radius: worldLen * 0.38 * scale * p0.persp,
      length: lenPx,
      angleDeg,
    });
  };

  for (let i = 0; i < atoms.length; i++) {
    const atom = atoms[i];
    const contrib = orbital.contributions[i];
    const totalRel = contrib.weight / maxAmp;
    if (totalRel < 0.14) continue;

    const sNorm = contrib.s / maxAmp;
    const pxNorm = contrib.p[0] / maxAmp;
    const pyNorm = contrib.p[1] / maxAmp;
    const pzNorm = contrib.p[2] / maxAmp;
    const pMag = Math.hypot(pxNorm, pyNorm, pzNorm);
    const dNormRel = contrib.dNorm / maxAmp;
    const ampRadius = baseScale * (0.45 + 0.7 * Math.sqrt(totalRel));

    if (dNormRel > Math.max(Math.abs(sNorm), pMag) * 1.15 && dNormRel >= 0.25) {
      const dLen = ampRadius * 1.08;
      pushTeardrop(`d-${i}-0`, atom.position, [0.92, 0.26, 0.28], dLen, 1);
      pushTeardrop(`d-${i}-1`, atom.position, [-0.92, -0.26, -0.28], dLen, 1);
      pushTeardrop(`d-${i}-2`, atom.position, [-0.28, 0.24, 0.92], dLen, -1);
      pushTeardrop(`d-${i}-3`, atom.position, [0.28, -0.24, -0.92], dLen, -1);
    } else if (pMag >= Math.abs(sNorm) * 0.35 && pMag >= 0.08) {
      const ux = pxNorm / pMag;
      const uy = pyNorm / pMag;
      const uz = pzNorm / pMag;
      const posAmp = pMag + 0.55 * sNorm;
      const negAmp = -pMag + 0.55 * sNorm;
      const denom = Math.max(pMag + Math.abs(sNorm) * 0.55, 1e-4);
      const l1 = ampRadius * 1.16 * Math.min(1.25, Math.abs(posAmp) / denom);
      const l2 = ampRadius * 1.16 * Math.min(1.25, Math.abs(negAmp) / denom);
      pushTeardrop(`p-${i}-0`, atom.position, [ux, uy, uz], l1, posAmp >= 0 ? 1 : -1);
      pushTeardrop(`p-${i}-1`, atom.position, [-ux, -uy, -uz], l2, negAmp >= 0 ? 1 : -1);
    } else if (Math.abs(sNorm) >= 0.14) {
      const p0 = proj(atom.position);
      lobes.push({
        kind: 'lobe',
        key: `s-${i}`,
        depth: p0.rz + 0.08,
        shape: 'sphere',
        sign: sNorm >= 0 ? 1 : -1,
        ox: p0.x,
        oy: p0.y,
        tx: p0.x,
        ty: p0.y,
        radius: ampRadius * 0.78 * scale * p0.persp,
        length: 0,
        angleDeg: 0,
      });
    }
  }

  return lobes;
}

/**
 * Projects a complete molecular scene (atoms, multi-order bonds, dipole, orbitals, rings)
 * into depth-sorted SVG drawables ready for pure vector rendering.
 */
export function projectSceneToSvg(input: SvgSceneInput): SvgSceneProjection {
  const width = Math.max(160, input.width);
  const height = Math.max(120, input.height);
  const geom = buildCenteredMoleculeGeometry(input.atoms, input.mode);
  const centerX = width * 0.5;
  const centerY = height * 0.5;
  const isOrbital = input.mode === 'homo' || input.mode === 'lumo';
  const radiusPadding = isOrbital ? 1.56 : geom.atoms.length <= 1 ? 1.48 : 1.24;
  const baseScale =
    (Math.min(width, height) * 0.37) / Math.max(geom.boundingRadius * radiusPadding, 1.05);
  const scale = baseScale * Math.max(0.45, Math.min(2.8, input.zoom));
  const cameraDist = Math.max(5.5, geom.boundingRadius * 4.2);

  const proj = (p: Vec3Tuple) =>
    projectPointToSvg(p, input.yaw, input.pitch, scale, centerX, centerY, cameraDist);

  const items: SvgDrawableItem[] = [];
  const labels: SvgAtomLabelAnchor[] = [];

  // Bonds (in Ball-and-Stick and HOMO/LUMO modes).
  if (input.mode !== 'space-fill') {
    for (let bi = 0; bi < geom.bonds.length; bi++) {
      const bond = geom.bonds[bi];
      const atomA = geom.atoms[bond.a];
      const atomB = geom.atoms[bond.b];
      const dir = normalize3(sub3(atomB.position, atomA.position)) ?? [1, 0, 0];
      const perp = computePerpendicularAxis(dir, geom.planeNormal);
      const mid3 = scale3(add3(atomA.position, atomB.position), 0.5);
      const pA = proj(atomA.position);
      const pB = proj(atomB.position);
      const pMid = proj(mid3);

      const strokeBase = Math.max(2.6, Math.min(7.5, 0.088 * scale * pMid.persp));
      const segmentsA: SvgBondSegment[] = [];
      const segmentsB: SvgBondSegment[] = [];
      let aromaticDash: SvgBondSegment | null = null;

      const pushPair = (offsetWorld: number, dashed = false) => {
        const off = scale3(perp, offsetWorld);
        const sA = proj(add3(atomA.position, off));
        const sM = proj(add3(mid3, off));
        const sB = proj(add3(atomB.position, off));
        segmentsA.push({ x1: sA.x, y1: sA.y, x2: sM.x, y2: sM.y, dashed });
        segmentsB.push({ x1: sM.x, y1: sM.y, x2: sB.x, y2: sB.y, dashed });
      };

      if (bond.order === 2) {
        pushPair(0.085);
        pushPair(-0.085);
      } else if (bond.order === 3) {
        pushPair(0.115);
        pushPair(0);
        pushPair(-0.115);
      } else if (bond.order === 1.5) {
        pushPair(0);
        let inward: Vec3Tuple = perp;
        if (bond.ringCenter) {
          const toCenter = normalize3(sub3(bond.ringCenter, mid3));
          if (toCenter) inward = toCenter;
        }
        const off = scale3(inward, 0.145);
        const dA = proj(add3(add3(atomA.position, scale3(dir, 0.16)), off));
        const dB = proj(add3(sub3(atomB.position, scale3(dir, 0.16)), off));
        aromaticDash = { x1: dA.x, y1: dA.y, x2: dB.x, y2: dB.y, dashed: true };
      } else {
        pushPair(0);
      }

      const strokeWidth =
        bond.order === 2
          ? Math.max(2.1, strokeBase * 0.62)
          : bond.order === 3
            ? Math.max(1.8, strokeBase * 0.48)
            : strokeBase;

      items.push({
        kind: 'bond',
        key: `bond-${bi}-${bond.a}-${bond.b}`,
        depth: (pA.rz + pB.rz) * 0.5,
        order: bond.order,
        a: bond.a,
        b: bond.b,
        colorA: atomA.cpkColor,
        colorB: atomB.cpkColor,
        midX: pMid.x,
        midY: pMid.y,
        strokeWidth,
        segmentsA,
        segmentsB,
        aromaticDash,
      });
    }
  }

  // Single-atom orbital rings.
  if (geom.atoms.length === 1) {
    items.push(...buildSingleAtomRings(geom.atoms[0], input.mode, proj, scale));
  }

  // Atoms.
  for (let i = 0; i < geom.atoms.length; i++) {
    const atom = geom.atoms[i];
    const pt = proj(atom.position);
    const visR = computeAtomVisualRadius(atom.covalentRadiusAng, input.mode, geom.atoms.length);
    const radiusFactor = input.mode === 'space-fill' ? 0.96 : geom.atoms.length <= 1 ? 0.9 : 0.72;
    const r = Math.max(5.5, visR * radiusFactor * scale * pt.persp);
    const finish = getElementSurfaceFinish(atom.category);
    const cpk = atom.element === 'H' ? '#e5e7eb' : atom.cpkColor;
    const ink = getContrastInk(cpk);

    items.push({
      kind: 'atom',
      key: `atom-${i}`,
      depth: pt.rz,
      index: i,
      element: atom.element,
      atomicNumber: atom.atomicNumber,
      coordsAng: atom.coordsAng,
      x: pt.x,
      y: pt.y,
      r,
      cpkColor: cpk,
      inkColor: ink,
      isMetallic: finish.isMetallic,
    });

    labels.push({
      index: i,
      symbol: atom.element,
      cpkColor: cpk,
      inkColor: ink,
      x: pt.x,
      y: pt.y,
      r,
      depth: pt.rz,
    });
  }

  // Simplified HOMO / LUMO phase lobes.
  if (isOrbital) {
    items.push(...buildOrbitalLobes(input.frontierOrbital, geom.atoms, proj, scale));
  }

  // Painter's algorithm: farthest depth renders first.
  items.sort((a, b) => a.depth - b.depth);

  // Dipole vector arrow overlay when polar.
  let dipole: SvgDipoleArrow | null = null;
  if (input.dipoleMagnitude >= 0.05 && geom.atoms.length > 0) {
    const dir = normalize3(input.dipoleVector);
    if (dir) {
      const worldLen = Math.min(
        Math.max(1.15, geom.boundingRadius * 1.15),
        Math.max(0.88, Math.log1p(input.dipoleMagnitude) * 1.05)
      );
      const p0 = proj([0, 0, 0]);
      const p1 = proj(scale3(dir, worldLen));
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
      const labelPt = proj(scale3(dir, worldLen + 0.36));
      dipole = {
        x1: p0.x,
        y1: p0.y,
        x2: p1.x,
        y2: p1.y,
        angleDeg,
        labelX: labelPt.x,
        labelY: labelPt.y,
        magnitude: input.dipoleMagnitude,
      };
    }
  }

  return {
    items,
    labels,
    dipole,
    width,
    height,
    scale,
    atomCount: geom.atoms.length,
    bondCount: geom.bonds.length,
  };
}
