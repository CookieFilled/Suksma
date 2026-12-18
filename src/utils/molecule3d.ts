/**
 * Pure 3D molecular geometry, bond-order perception, aromatic ring centering,
 * element PBR surface finish calibration, and camera framing helpers.
 */

import { getElementBySymbol, type ElementCategory } from '../quantum/elements';
import type { AtomCoordinate } from '../types/quantum';

export type MoleculeRenderMode = 'ball-stick' | 'space-fill' | 'homo' | 'lumo';
export type BondOrder = 1 | 1.5 | 2 | 3;

export type Vec3Tuple = [number, number, number];

export interface CenteredAtom3D extends AtomCoordinate {
  index: number;
  position: Vec3Tuple;
  covalentRadiusAng: number;
  cpkColor: string;
  category: ElementCategory;
  twoS: number;
  period: number;
}

export interface InferredBond3D {
  a: number;
  b: number;
  distanceAng: number;
  order: BondOrder;
  /** Interior ring centroid when order === 1.5 so aromatic dashes sit inside the cycle. */
  ringCenter: Vec3Tuple | null;
}

export interface SurfaceFinishPBR {
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  isMetallic: boolean;
}

export interface CenteredMoleculeGeometry {
  atoms: CenteredAtom3D[];
  centroid: Vec3Tuple;
  bonds: InferredBond3D[];
  boundingRadius: number;
  minY: number;
  planeNormal: Vec3Tuple | null;
}

/**
 * Translates atomic coordinates so their geometric centroid lies at the origin
 * and enriches each site with periodic-table radius, CPK color, and category data.
 */
export function centerAtoms(rawAtoms: AtomCoordinate[]): {
  atoms: CenteredAtom3D[];
  centroid: Vec3Tuple;
} {
  if (rawAtoms.length === 0) {
    return { atoms: [], centroid: [0, 0, 0] };
  }

  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const atom of rawAtoms) {
    cx += atom.coordsAng[0];
    cy += atom.coordsAng[1];
    cz += atom.coordsAng[2];
  }
  const inv = 1 / rawAtoms.length;
  cx *= inv;
  cy *= inv;
  cz *= inv;

  const atoms: CenteredAtom3D[] = rawAtoms.map((atom, index) => {
    const rec = getElementBySymbol(atom.element);
    return {
      ...atom,
      index,
      position: [
        atom.coordsAng[0] - cx,
        atom.coordsAng[1] - cy,
        atom.coordsAng[2] - cz,
      ],
      covalentRadiusAng: rec?.covalentRadiusAng ?? 1.0,
      cpkColor: rec?.cpkColor ?? '#0284c7',
      category: rec?.category ?? 'reactive-nonmetal',
      twoS: rec?.twoS ?? 0,
      period: rec?.period ?? 2,
    };
  });

  return { atoms, centroid: [cx, cy, cz] };
}

/**
 * Computes scaled sphere radius in Angstrom scene units for Ball-and-Stick or Space-Fill rendering.
 */
export function computeAtomVisualRadius(
  covalentRadiusAng: number,
  mode: MoleculeRenderMode,
  atomCount: number
): number {
  if (atomCount <= 1) {
    if (mode === 'space-fill') return 1.18;
    if (mode === 'homo' || mode === 'lumo') return 0.38;
    return 0.78;
  }
  if (mode === 'space-fill') {
    return Math.max(0.76, Math.min(1.85, covalentRadiusAng * 1.48 + 0.34));
  }
  if (mode === 'homo' || mode === 'lumo') {
    return Math.max(0.18, Math.min(0.44, covalentRadiusAng * 0.3 + 0.08));
  }
  return Math.max(0.27, Math.min(0.68, covalentRadiusAng * 0.44 + 0.14));
}

/**
 * Returns physically distinct PBR sphere finishes by periodic-table category.
 * Atom spheres stay noticeably glossier than covalent bond cylinders (roughness ~0.50)
 * to preserve tactile material separation.
 */
export function getElementSurfaceFinish(category: ElementCategory): SurfaceFinishPBR {
  switch (category) {
    case 'transition-metal':
    case 'post-transition':
    case 'alkali-metal':
    case 'alkaline-earth':
    case 'lanthanide':
    case 'actinide':
      return {
        metalness: 0.72,
        roughness: 0.24,
        clearcoat: 0.35,
        clearcoatRoughness: 0.22,
        isMetallic: true,
      };
    case 'halogen':
    case 'metalloid':
      return {
        metalness: 0.2,
        roughness: 0.26,
        clearcoat: 0.65,
        clearcoatRoughness: 0.16,
        isMetallic: false,
      };
    case 'noble-gas':
      return {
        metalness: 0.08,
        roughness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        isMetallic: false,
      };
    default:
      return {
        metalness: 0.04,
        roughness: 0.22,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
        isMetallic: false,
      };
  }
}

/**
 * Finds 5- and 6-membered conjugated heavy-atom cycles and maps edge keys to their centroid.
 */
function findAromaticRingEdgeCenters(
  atoms: CenteredAtom3D[],
  edges: Array<{ a: number; b: number; distanceAng: number }>
): Map<string, Vec3Tuple> {
  const result = new Map<string, Vec3Tuple>();
  const adj = new Map<number, number[]>();
  const edgeDist = new Map<string, number>();
  const keyOf = (u: number, v: number) => (u < v ? `${u}:${v}` : `${v}:${u}`);

  for (const e of edges) {
    if (atoms[e.a].element === 'H' || atoms[e.b].element === 'H') continue;
    if (!adj.has(e.a)) adj.set(e.a, []);
    if (!adj.has(e.b)) adj.set(e.b, []);
    adj.get(e.a)!.push(e.b);
    adj.get(e.b)!.push(e.a);
    edgeDist.set(keyOf(e.a, e.b), e.distanceAng);
  }

  const seenCycles = new Set<string>();
  const path: number[] = [];

  const dfs = (start: number, current: number) => {
    if (path.length > 6) return;
    const neighbors = adj.get(current) ?? [];
    for (const next of neighbors) {
      if (next === start && (path.length === 5 || path.length === 6)) {
        const canonical = [...path].sort((x, y) => x - y).join(',');
        if (seenCycles.has(canonical)) continue;
        seenCycles.add(canonical);

        const lengths: number[] = [];
        let allConjugated = true;
        for (let i = 0; i < path.length; i++) {
          const u = path[i];
          const v = path[(i + 1) % path.length];
          const symU = atoms[u].element;
          const symV = atoms[v].element;
          if (!['C', 'N', 'O', 'S'].includes(symU) || !['C', 'N', 'O', 'S'].includes(symV)) {
            allConjugated = false;
            break;
          }
          const d = edgeDist.get(keyOf(u, v)) ?? 0;
          if (d < 1.28 || d > 1.48) {
            allConjugated = false;
            break;
          }
          lengths.push(d);
        }
        if (!allConjugated) continue;
        const spread = Math.max(...lengths) - Math.min(...lengths);
        if (spread > 0.08) continue;

        let rx = 0;
        let ry = 0;
        let rz = 0;
        for (const idx of path) {
          rx += atoms[idx].position[0];
          ry += atoms[idx].position[1];
          rz += atoms[idx].position[2];
        }
        const center: Vec3Tuple = [rx / path.length, ry / path.length, rz / path.length];
        for (let i = 0; i < path.length; i++) {
          const k = keyOf(path[i], path[(i + 1) % path.length]);
          if (!result.has(k)) {
            result.set(k, center);
          }
        }
        continue;
      }
      if (next > start && !path.includes(next)) {
        path.push(next);
        dfs(start, next);
        path.pop();
      }
    }
  };

  for (const start of adj.keys()) {
    path.length = 0;
    path.push(start);
    dfs(start, start);
  }

  return result;
}

/**
 * Infers single, aromatic (1.5), double, and triple bonds across all 118 elements.
 */
export function inferBonds(atoms: CenteredAtom3D[]): InferredBond3D[] {
  const candidates: Array<{ a: number; b: number; distanceAng: number; covSum: number }> = [];

  for (let i = 0; i < atoms.length; i++) {
    for (let j = i + 1; j < atoms.length; j++) {
      const dx = atoms[j].position[0] - atoms[i].position[0];
      const dy = atoms[j].position[1] - atoms[i].position[1];
      const dz = atoms[j].position[2] - atoms[i].position[2];
      const distanceAng = Math.hypot(dx, dy, dz);
      const covSum = atoms[i].covalentRadiusAng + atoms[j].covalentRadiusAng;
      if (distanceAng > 0.2 && distanceAng <= covSum * 1.32) {
        candidates.push({ a: i, b: j, distanceAng, covSum });
      }
    }
  }

  const aromaticCenters = findAromaticRingEdgeCenters(atoms, candidates);
  const keyOf = (u: number, v: number) => (u < v ? `${u}:${v}` : `${v}:${u}`);

  return candidates.map(({ a, b, distanceAng, covSum }) => {
    const ringCenter = aromaticCenters.get(keyOf(a, b)) ?? null;
    if (ringCenter) {
      return { a, b, distanceAng, order: 1.5, ringCenter };
    }
    const isHydrogen = atoms[a].element === 'H' || atoms[b].element === 'H';
    let order: BondOrder = 1;
    if (!isHydrogen) {
      const ratio = distanceAng / covSum;
      if (ratio < 0.81) {
        order = 3;
      } else if (ratio < 0.94) {
        order = 2;
      }
    }
    return { a, b, distanceAng, order, ringCenter: null };
  });
}

function normalize3(v: Vec3Tuple): Vec3Tuple | null {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-6) return null;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function cross3(a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

/**
 * Estimates a molecular plane normal when at least three non-collinear atoms are roughly coplanar.
 */
export function estimatePlaneNormal(atoms: CenteredAtom3D[]): Vec3Tuple | null {
  if (atoms.length < 3) return null;
  const p0 = atoms[0].position;
  for (let i = 1; i < atoms.length - 1; i++) {
    const u: Vec3Tuple = [
      atoms[i].position[0] - p0[0],
      atoms[i].position[1] - p0[1],
      atoms[i].position[2] - p0[2],
    ];
    for (let j = i + 1; j < atoms.length; j++) {
      const v: Vec3Tuple = [
        atoms[j].position[0] - p0[0],
        atoms[j].position[1] - p0[1],
        atoms[j].position[2] - p0[2],
      ];
      const n = normalize3(cross3(u, v));
      if (!n) continue;
      let planar = true;
      for (const atom of atoms) {
        const dx = atom.position[0] - p0[0];
        const dy = atom.position[1] - p0[1];
        const dz = atom.position[2] - p0[2];
        if (Math.abs(dx * n[0] + dy * n[1] + dz * n[2]) > 0.12) {
          planar = false;
          break;
        }
      }
      return planar ? n : null;
    }
  }
  return null;
}

/**
 * Returns a deterministic unit vector perpendicular to bondDir, aligning smoothly
 * inside the molecular plane when planeNormal is available (ideal for C=C and C=O).
 */
export function computePerpendicularAxis(
  bondDir: Vec3Tuple,
  preferredHint: Vec3Tuple | null
): Vec3Tuple {
  const dir = normalize3(bondDir) ?? [0, 1, 0];
  if (preferredHint) {
    const candidate = normalize3(cross3(dir, preferredHint));
    if (candidate) return candidate;
  }
  const fallback: Vec3Tuple = Math.abs(dir[1]) < 0.85 ? [0, 1, 0] : [1, 0, 0];
  return normalize3(cross3(dir, fallback)) ?? [1, 0, 0];
}

/**
 * Builds the complete centered 3D molecular description used by the Three.js scene builder.
 */
export function buildCenteredMoleculeGeometry(
  rawAtoms: AtomCoordinate[],
  mode: MoleculeRenderMode
): CenteredMoleculeGeometry {
  const { atoms, centroid } = centerAtoms(rawAtoms);
  const bonds = inferBonds(atoms);
  let boundingRadius = atoms.length <= 1 ? 1.45 : 0.9;
  let minY = atoms.length === 0 ? -0.8 : Infinity;

  for (const atom of atoms) {
    const r = computeAtomVisualRadius(atom.covalentRadiusAng, mode, atoms.length);
    const extent = Math.hypot(atom.position[0], atom.position[1], atom.position[2]) + r;
    if (extent > boundingRadius) boundingRadius = extent;
    if (atom.position[1] - r < minY) minY = atom.position[1] - r;
  }

  return {
    atoms,
    centroid,
    bonds,
    boundingRadius,
    minY,
    planeNormal: estimatePlaneNormal(atoms),
  };
}

/**
 * Computes an appealing three-quarter laboratory camera offset scaled to the bounding radius.
 */
export function computeDefaultCameraOffset(
  moleculeId: string,
  boundingRadius: number,
  atomCount: number,
  mode: MoleculeRenderMode = 'ball-stick'
): Vec3Tuple {
  const mult =
    atomCount <= 1
      ? mode === 'homo' || mode === 'lumo'
        ? 3.7
        : 3.5
      : mode === 'space-fill'
        ? 3.35
        : mode === 'homo' || mode === 'lumo'
          ? 3.45
          : 3.0;
  const distance = Math.max(4.1, boundingRadius * mult);
  const id = moleculeId.toLowerCase();

  let dir: Vec3Tuple;
  if (atomCount <= 1) {
    dir = [0.52, 0.34, 0.78];
  } else if (id === 'benzene') {
    dir = [0.34, 0.56, 0.75];
  } else if (id === 'water') {
    dir = [0.84, 0.31, 0.44];
  } else if (id === 'methane' || id === 'ammonia') {
    dir = [0.64, 0.44, 0.63];
  } else {
    dir = [0.66, 0.36, 0.66];
  }

  const unit = normalize3(dir) ?? [0.6, 0.38, 0.7];
  return [unit[0] * distance, unit[1] * distance, unit[2] * distance];
}

/**
 * Picks crisp foreground text color (dark ink vs. white) against a hex CPK accent swatch.
 */
export function getContrastInk(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#0f172a' : '#ffffff';
}
