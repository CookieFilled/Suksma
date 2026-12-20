/**
 * Modular Three.js PBR molecular scene controller.
 * Provides hardware-accelerated glossy/metallic CPK atoms, multi-order covalent bonds
 * with aromatic resonant dashes, composite single-atom orbital models, a 3D dipole arrow,
 * studio RoomEnvironment reflections, radial contact grounding, and software-WebGL pacing.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildCenteredMoleculeGeometry,
  computeAtomVisualRadius,
  computeDefaultCameraOffset,
  computePerpendicularAxis,
  getElementSurfaceFinish,
  type CenteredAtom3D,
  type CenteredMoleculeGeometry,
  type InferredBond3D,
  type MoleculeRenderMode,
  type Vec3Tuple,
} from './molecule3d';
import type {
  AtomCoordinate,
  FrontierOrbitalSpec,
  FrontierOrbitalsData,
} from '../types/quantum';

export interface MoleculeSceneInput {
  moleculeKey: string;
  moleculeId: string;
  atoms: AtomCoordinate[];
  mode: MoleculeRenderMode;
  dipoleVector: Vec3Tuple;
  dipoleMagnitude: number;
  frontierOrbitals?: FrontierOrbitalsData | null;
  resetCamera: boolean;
}

export interface ProjectedLabelPositions {
  atoms: Array<{ x: number; y: number; depth: number; visible: boolean }>;
  dipole: { x: number; y: number; visible: boolean } | null;
}

export interface MoleculeSceneCallbacks {
  onHoverAtom: (index: number | null) => void;
  onProjectLabels: (positions: ProjectedLabelPositions) => void;
  onCameraAngles?: (azimuthDeg: number, polarDeg: number) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

// Reusable scratch math objects kept outside the render loop to eliminate GC churn.
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vPerp = new THREE.Vector3();
const _vOrtho = new THREE.Vector3();
const _vOffset = new THREE.Vector3();
const _vTarget = new THREE.Vector3();
const _vProj = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

export function detectWebGlCapability(): { supported: boolean; isSoftwareGl: boolean } {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) {
      return { supported: false, isSoftwareGl: true };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.52)');
    grad.addColorStop(0.42, 'rgba(15, 23, 42, 0.22)');
    grad.addColorStop(0.75, 'rgba(15, 23, 42, 0.06)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createMicroBumpTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  let seed = 1337;
  for (let y = 0; y < size; y++) {
    const band = Math.sin((y / size) * Math.PI * 16) * 14;
    for (let x = 0; x < size; x++) {
      seed = (seed * 16807) % 2147483647;
      const fine = ((seed & 0xff) / 255 - 0.5) * 20;
      const v = Math.max(0, Math.min(255, Math.round(128 + band + fine)));
      const idx = (y * size + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  return tex;
}

function tuneAtomHex(hex: string, symbol: string, isDark: boolean): string {
  if (symbol === 'H') {
    return isDark ? '#eef2f6' : '#e6edf4';
  }
  if (symbol === 'C') {
    return isDark ? '#4b5563' : '#2d3748';
  }
  if (symbol === 'O') {
    return isDark ? '#ef4444' : '#dc2626';
  }
  if (symbol === 'N') {
    return isDark ? '#3b82f6' : '#2563eb';
  }
  return hex;
}

function createOrbitalLobeGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const alpha = (Math.PI / 2) * (1 - i / steps);
    const r = Math.pow(Math.cos(alpha), 1.45);
    const y = r * Math.cos(alpha);
    const rho = r * Math.sin(alpha) * 1.15;
    pts.push(new THREE.Vector2(rho, y));
  }
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.computeVertexNormals();
  return geo;
}

function disposeObjectMaterials(root: THREE.Object3D, sharedGeos: Set<THREE.BufferGeometry>): void {
  const disposedMats = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !sharedGeos.has(mesh.geometry)) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of list) {
        if (!disposedMats.has(mat)) {
          disposedMats.add(mat);
          mat.dispose();
        }
      }
    }
  });
}

export class MoleculeSceneController {
  private readonly container: HTMLElement;
  private readonly callbacks: MoleculeSceneCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly envTexture: THREE.Texture;
  private readonly isSoftwareGl: boolean;
  private readonly reducedMotion: boolean;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly stageGroup: THREE.Group;
  private readonly shadowPlane: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly innerRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly outerRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly moleculeGroup: THREE.Group;
  private readonly orbitalRings: THREE.Group[] = [];

  private readonly shadowTexture: THREE.CanvasTexture;
  private readonly microBumpTexture: THREE.DataTexture;

  private readonly unitSphere: THREE.SphereGeometry;
  private readonly unitCylinder: THREE.CylinderGeometry;
  private readonly unitCollar: THREE.TorusGeometry;
  private readonly unitCone: THREE.ConeGeometry;
  private readonly orbitalTrackGeo: THREE.TorusGeometry;
  private readonly electronBeadGeo: THREE.SphereGeometry;
  private readonly orbitalLobeGeo: THREE.LatheGeometry;
  private readonly sharedGeos: Set<THREE.BufferGeometry>;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private pickableAtoms: THREE.Mesh[] = [];
  private atomMeshes: Array<{ mesh: THREE.Mesh; baseRadius: number; worldPos: THREE.Vector3 }> = [];
  private dipoleTipWorld: THREE.Vector3 | null = null;
  private hoveredIndex: number | null = null;
  private lastRaycastMs = 0;

  private currentInput: MoleculeSceneInput | null = null;
  private currentGeometry: CenteredMoleculeGeometry | null = null;
  private lastRenderMode: MoleculeRenderMode | null = null;
  private defaultCamPos = new THREE.Vector3(2.8, 1.3, 2.2);
  private targetCamPos: THREE.Vector3 | null = null;
  private isDark = false;
  private width = 420;
  private height = 288;
  private contextLost = false;
  private disposed = false;

  // Rendering scheduler supporting both 60fps damped GPU motion and fence-paced software WebGL.
  private frameId = 0;
  private timeoutId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private lastFrameMs = 0;
  private userDragging = false;
  private resumeRotateAt = 0;

  private readonly resizeObserver: ResizeObserver;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerLeaveBound: () => void;
  private readonly onContextLostBound: (e: Event) => void;
  private readonly onContextRestoredBound: () => void;

  constructor(
    container: HTMLElement,
    options: { isSoftwareGl: boolean; isDark: boolean; reducedMotion: boolean },
    callbacks: MoleculeSceneCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = options.isSoftwareGl;
    this.isDark = options.isDark;
    this.reducedMotion = options.reducedMotion;

    const rect = container.getBoundingClientRect();
    this.width = Math.max(120, Math.floor(rect.width || 420));
    this.height = Math.max(120, Math.floor(rect.height || 288));

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(34, this.width / this.height, 0.1, 60);
    this.camera.position.copy(this.defaultCamPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.setAttribute('data-testid', 'molecule-webgl-canvas');
    container.replaceChildren();
    container.appendChild(canvas);

    // Procedural studio reflection environment (zero external HDR assets).
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envTexture = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.78;

    // Warm/cool 3-point laboratory studio lighting rig.
    this.hemiLight = new THREE.HemisphereLight(0xeef5ff, 0xcbd5e1, 0.9);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff6ea, 1.85);
    this.keyLight.position.set(4.8, 6.4, 5.2);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 22;
    const d = 4.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0xcbe4ff, 0.78);
    this.fillLight.position.set(-5.2, 2.2, 3.8);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0xdbeafe, 0.92);
    this.rimLight.position.set(-1.5, 4.1, -5.8);
    this.scene.add(this.rimLight);

    // Shared procedural textures and primitive geometries.
    this.shadowTexture = createContactShadowTexture();
    this.microBumpTexture = createMicroBumpTexture();

    this.unitSphere = new THREE.SphereGeometry(1, 32, 24);
    this.unitCylinder = new THREE.CylinderGeometry(1, 1, 1, 18, 1);
    this.unitCollar = new THREE.TorusGeometry(1, 0.2, 10, 22);
    this.unitCone = new THREE.ConeGeometry(1, 1, 22);
    this.orbitalTrackGeo = new THREE.TorusGeometry(1, 0.014, 10, 72);
    this.electronBeadGeo = new THREE.SphereGeometry(0.056, 16, 12);
    this.orbitalLobeGeo = createOrbitalLobeGeometry();

    this.sharedGeos = new Set<THREE.BufferGeometry>([
      this.unitSphere,
      this.unitCylinder,
      this.unitCollar,
      this.unitCone,
      this.orbitalTrackGeo,
      this.electronBeadGeo,
      this.orbitalLobeGeo,
    ]);

    // Grounded contact shadow disc + delicate concentric calibration rings (offset on Y to prevent Z-fighting).
    this.stageGroup = new THREE.Group();
    const shadowGeo = new THREE.CircleGeometry(1, 48);
    shadowGeo.rotateX(-Math.PI / 2);
    this.shadowPlane = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({
        map: this.shadowTexture,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );
    this.shadowPlane.renderOrder = 0;
    this.stageGroup.add(this.shadowPlane);

    const innerRingGeo = new THREE.RingGeometry(0.76, 0.782, 64);
    innerRingGeo.rotateX(-Math.PI / 2);
    this.innerRing = new THREE.Mesh(
      innerRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    this.innerRing.position.y = 0.022;
    this.stageGroup.add(this.innerRing);

    const outerRingGeo = new THREE.RingGeometry(1.18, 1.196, 72);
    outerRingGeo.rotateX(-Math.PI / 2);
    this.outerRing = new THREE.Mesh(
      outerRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    this.outerRing.position.y = 0.044;
    this.stageGroup.add(this.outerRing);
    this.scene.add(this.stageGroup);

    this.moleculeGroup = new THREE.Group();
    this.scene.add(this.moleculeGroup);

    // OrbitControls: drag to orbit freely; wheel zoom kept disabled so Lenis page scrolling stays unobstructed.
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.enableZoom = false;
    this.controls.enableRotate = true;
    this.controls.rotateSpeed = 0.85;
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.autoRotate = !this.isSoftwareGl && !this.reducedMotion;
    this.controls.autoRotateSpeed = 0.72;
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 16.0;
    this.controls.target.set(0, 0, 0);

    this.controls.addEventListener('start', () => {
      this.userDragging = true;
      this.targetCamPos = null;
      this.controls.autoRotate = false;
      this.requestRender();
    });
    this.controls.addEventListener('end', () => {
      this.userDragging = false;
      if (!this.isSoftwareGl && !this.reducedMotion) {
        this.resumeRotateAt = performance.now() + 2600;
      }
      this.requestRender();
    });
    this.controls.addEventListener('change', () => {
      this.emitCameraAngles();
      this.requestRender();
    });

    this.applyTheme(this.isDark);

    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onPointerLeaveBound = this.handlePointerLeave.bind(this);
    this.onContextLostBound = (event: Event) => {
      event.preventDefault();
      this.contextLost = true;
      this.callbacks.onContextLost?.();
    };
    this.onContextRestoredBound = () => {
      this.contextLost = false;
      this.callbacks.onContextRestored?.();
      this.requestRender();
    };

    canvas.addEventListener('pointermove', this.onPointerMoveBound, { passive: true });
    canvas.addEventListener('pointerleave', this.onPointerLeaveBound, { passive: true });
    canvas.addEventListener('webglcontextlost', this.onContextLostBound);
    canvas.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public applyTheme(isDark: boolean): void {
    const changed = this.isDark !== isDark;
    this.isDark = isDark;
    const bgHex = isDark ? 0x131622 : 0xf6f8fd;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.Fog(bgHex, 15, 36);

    this.scene.environmentIntensity = isDark ? 0.88 : 0.72;
    this.hemiLight.color.setHex(isDark ? 0xcfdff5 : 0xfafcff);
    this.hemiLight.groundColor.setHex(isDark ? 0x1e2430 : 0xd1d5db);
    this.hemiLight.intensity = isDark ? 0.88 : 0.96;
    this.keyLight.intensity = isDark ? 2.0 : 1.78;
    this.fillLight.intensity = isDark ? 0.85 : 0.75;
    this.rimLight.intensity = isDark ? 1.2 : 0.72;

    this.shadowPlane.material.opacity = isDark ? 0.44 : 0.2;
    this.innerRing.material.color.setHex(isDark ? 0x52525b : 0xa1a1aa);
    this.innerRing.material.opacity = isDark ? 0.34 : 0.28;
    this.outerRing.material.color.setHex(isDark ? 0x3f3f46 : 0xa1a1aa);
    this.outerRing.material.opacity = isDark ? 0.22 : 0.16;

    if (changed && this.currentInput) {
      this.setMolecule({ ...this.currentInput, resetCamera: false });
    } else {
      this.requestRender();
    }
  }

  public setMolecule(input: MoleculeSceneInput): void {
    this.currentInput = input;
    const geom = buildCenteredMoleculeGeometry(input.atoms, input.mode);
    this.currentGeometry = geom;

    disposeObjectMaterials(this.moleculeGroup, this.sharedGeos);
    this.moleculeGroup.clear();
    this.orbitalRings.length = 0;
    this.pickableAtoms = [];
    this.atomMeshes = [];
    this.dipoleTipWorld = null;
    if (this.hoveredIndex !== null) {
      this.hoveredIndex = null;
      this.callbacks.onHoverAtom(null);
    }

    const materialCache = new Map<string, THREE.MeshPhysicalMaterial>();
    const bondMatCache = new Map<string, THREE.MeshPhysicalMaterial>();
    const collarMat = new THREE.MeshStandardMaterial({
      color: this.isDark ? 0x334155 : 0x94a3b8,
      metalness: 0.65,
      roughness: 0.44,
    });
    const aromaticMat = new THREE.MeshStandardMaterial({
      color: this.isDark ? 0x38bdf8 : 0x475569,
      metalness: 0.42,
      roughness: 0.42,
    });

    const getAtomMaterial = (atom: CenteredAtom3D): THREE.MeshPhysicalMaterial => {
      const key = `${atom.element}|${this.isDark ? 'd' : 'l'}`;
      const existing = materialCache.get(key);
      if (existing) return existing;
      const finish = getElementSurfaceFinish(atom.category);
      const colorHex = tuneAtomHex(atom.cpkColor, atom.element, this.isDark);
      const mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(colorHex),
        metalness: finish.metalness,
        roughness: finish.roughness,
        clearcoat: finish.clearcoat,
        clearcoatRoughness: finish.clearcoatRoughness,
        bumpMap: finish.isMetallic ? this.microBumpTexture : null,
        bumpScale: finish.isMetallic ? 0.012 : 0,
      });
      materialCache.set(key, mat);
      return mat;
    };

    const getBondMaterial = (atom: CenteredAtom3D): THREE.MeshPhysicalMaterial => {
      const key = `bond|${atom.element}|${this.isDark ? 'd' : 'l'}`;
      const existing = bondMatCache.get(key);
      if (existing) return existing;
      const baseColor = new THREE.Color(tuneAtomHex(atom.cpkColor, atom.element, this.isDark));
      const neutral = new THREE.Color(this.isDark ? 0x64748b : 0x94a3b8);
      baseColor.lerp(neutral, 0.34);
      const mat = new THREE.MeshPhysicalMaterial({
        color: baseColor,
        metalness: 0.18,
        roughness: 0.52, // >= 0.26 rougher than glossy atom spheres for tactile material contrast
        clearcoat: 0.1,
        clearcoatRoughness: 0.45,
      });
      bondMatCache.set(key, mat);
      return mat;
    };

    // Atom spheres (cloned per-atom material only when hovered later? Keep individual small pool for crisp hover emissive).
    for (const atom of geom.atoms) {
      const radius = computeAtomVisualRadius(atom.covalentRadiusAng, input.mode, geom.atoms.length);
      const mat = getAtomMaterial(atom).clone();
      const mesh = new THREE.Mesh(this.unitSphere, mat);
      mesh.position.set(atom.position[0], atom.position[1], atom.position[2]);
      mesh.scale.setScalar(radius);
      mesh.castShadow = !this.isSoftwareGl;
      mesh.receiveShadow = !this.isSoftwareGl;
      mesh.userData.atomIndex = atom.index;
      this.moleculeGroup.add(mesh);
      this.pickableAtoms.push(mesh);
      this.atomMeshes.push({
        mesh,
        baseRadius: radius,
        worldPos: new THREE.Vector3(atom.position[0], atom.position[1], atom.position[2]),
      });
    }

    // For single elements (e.g. Fe, Au, Og), sculpt translucent valence density shell in structural modes.
    if (geom.atoms.length === 1 && (input.mode === 'ball-stick' || input.mode === 'space-fill')) {
      this.buildSingleAtomAccents(geom.atoms[0], input.mode);
    }

    // Covalent multi-order bonds in Ball-and-Stick and Orbital modes.
    const showBonds = input.mode !== 'space-fill';
    if (showBonds) {
      for (const bond of geom.bonds) {
        this.addBondMesh(bond, geom.atoms, geom.planeNormal, getBondMaterial, collarMat, aromaticMat);
      }
    }

    // 3D HOMO / LUMO molecular orbital phase lobes overlay.
    if (input.mode === 'homo' || input.mode === 'lumo') {
      const targetOrbital =
        input.mode === 'homo' ? input.frontierOrbitals?.homo : input.frontierOrbitals?.lumo;
      if (targetOrbital) {
        this.addFrontierOrbitalLobes(targetOrbital, geom);
      }
    }

    // 3D dipole moment vector arrow when polarity is significant.
    if (input.dipoleMagnitude >= 0.05) {
      this.addDipoleArrow(input.dipoleVector, geom.boundingRadius);
    }

    // Dispose unused template materials held only in local lookup map.
    materialCache.forEach((m) => m.dispose());
    const hasBondsRendered = showBonds && geom.bonds.length > 0;
    const hasAromatic = hasBondsRendered && geom.bonds.some((b) => b.order === 1.5);
    if (!hasBondsRendered) {
      collarMat.dispose();
    }
    if (!hasAromatic) {
      aromaticMat.dispose();
    }

    // Reposition contact grounding plane cleanly below the molecule.
    const floorY = Math.min(-0.95, geom.minY - (geom.atoms.length === 1 ? 0.56 : 0.34));
    const stageScale = Math.max(1.35, geom.boundingRadius * 1.18);
    this.stageGroup.position.set(0, floorY, 0);
    this.stageGroup.scale.set(stageScale, 1, stageScale);

    const defOffset = computeDefaultCameraOffset(
      input.moleculeId,
      geom.boundingRadius,
      geom.atoms.length,
      input.mode
    );
    const prevMode = this.lastRenderMode;
    this.lastRenderMode = input.mode;
    this.defaultCamPos.set(defOffset[0], defOffset[1], defOffset[2]);
    this.controls.minDistance = Math.max(1.85, geom.boundingRadius * 1.45);
    this.controls.maxDistance = Math.max(10.5, geom.boundingRadius * 6.0);

    if (input.resetCamera) {
      this.targetCamPos = null;
      this.camera.position.copy(this.defaultCamPos);
      this.controls.target.set(0, 0, 0);
      this.controls.update();
    } else if (prevMode && prevMode !== input.mode) {
      // Preserve manual orbit angles while smoothly adapting framing radius for Ball-and-Stick <-> Space-Fill.
      const desiredDist = this.defaultCamPos.length();
      const dir = this.camera.position.clone().sub(this.controls.target);
      if (dir.lengthSq() < 1e-6) dir.copy(this.defaultCamPos);
      dir.setLength(desiredDist);
      const nextPos = this.controls.target.clone().add(dir);
      if (this.isSoftwareGl || this.reducedMotion) {
        this.targetCamPos = null;
        this.camera.position.copy(nextPos);
        this.controls.update();
      } else {
        this.targetCamPos = nextPos;
      }
    }

    this.emitCameraAngles();
    this.requestRender();
  }

  private buildSingleAtomAccents(atom: CenteredAtom3D, mode: MoleculeRenderMode): void {
    const baseR = computeAtomVisualRadius(atom.covalentRadiusAng, mode, 1);
    const accentColor = new THREE.Color(tuneAtomHex(atom.cpkColor, atom.element, this.isDark));

    const shellMat = new THREE.MeshPhysicalMaterial({
      color: accentColor.clone().lerp(new THREE.Color(this.isDark ? 0xe2e8f0 : 0xffffff), 0.55),
      metalness: 0.05,
      roughness: 0.18,
      transparent: true,
      opacity: this.isDark ? 0.12 : 0.1,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const shell = new THREE.Mesh(this.unitSphere, shellMat);
    shell.scale.setScalar(baseR * (mode === 'space-fill' ? 1.16 : 1.52));
    shell.renderOrder = 2;
    this.moleculeGroup.add(shell);

    const ringCount = mode === 'space-fill' ? 1 : atom.twoS >= 3 ? 3 : atom.period >= 2 ? 2 : 1;
    const tilts: Array<[number, number, number]> = [
      [Math.PI * 0.36, Math.PI * 0.14, 0],
      [-Math.PI * 0.32, Math.PI * 0.42, Math.PI * 0.12],
      [Math.PI * 0.12, -Math.PI * 0.38, Math.PI * 0.44],
    ];
    const ringMat = new THREE.MeshStandardMaterial({
      color: accentColor.clone().lerp(new THREE.Color(this.isDark ? 0xcbd5e1 : 0x64748b), 0.48),
      metalness: 0.65,
      roughness: 0.36,
      transparent: true,
      opacity: this.isDark ? 0.62 : 0.52,
    });
    const beadMat = new THREE.MeshPhysicalMaterial({
      color: this.isDark ? 0x38bdf8 : 0x0284c7,
      metalness: 0.3,
      roughness: 0.18,
      clearcoat: 0.9,
      emissive: this.isDark ? 0x0284c7 : 0x000000,
      emissiveIntensity: this.isDark ? 0.35 : 0,
    });

    for (let i = 0; i < ringCount; i++) {
      const pivot = new THREE.Group();
      const [rx, ry, rz] = tilts[i];
      pivot.rotation.set(rx, ry, rz);
      const rScale = baseR * (1.36 + i * 0.13);

      const track = new THREE.Mesh(this.orbitalTrackGeo, ringMat);
      track.scale.setScalar(rScale);
      pivot.add(track);

      const beads = i === 0 && atom.atomicNumber === 1 ? 1 : 2;
      for (let b = 0; b < beads; b++) {
        const angle = i * 1.1 + (b * Math.PI * 2) / beads;
        const bead = new THREE.Mesh(this.electronBeadGeo, beadMat);
        bead.position.set(Math.cos(angle) * rScale, Math.sin(angle) * rScale, 0);
        pivot.add(bead);
      }

      pivot.userData.spinSpeed = (i % 2 === 0 ? 1 : -1) * (0.28 + i * 0.11);
      this.moleculeGroup.add(pivot);
      this.orbitalRings.push(pivot);
    }
  }

  private addSplitCylinder(
    pA: THREE.Vector3,
    pB: THREE.Vector3,
    radius: number,
    matA: THREE.Material,
    matB: THREE.Material,
    collarMat: THREE.Material,
    withCollar: boolean
  ): void {
    _vDir.subVectors(pB, pA);
    const len = _vDir.length();
    if (len < 1e-4) return;
    _vDir.divideScalar(len);
    _quat.setFromUnitVectors(_vUp, _vDir);
    _vMid.addVectors(pA, pB).multiplyScalar(0.5);

    const halfLen = len * 0.5;

    const cylA = new THREE.Mesh(this.unitCylinder, matA);
    cylA.position.copy(pA).addScaledVector(_vDir, halfLen * 0.5);
    cylA.quaternion.copy(_quat);
    cylA.scale.set(radius, halfLen, radius);
    cylA.castShadow = !this.isSoftwareGl;
    cylA.receiveShadow = !this.isSoftwareGl;
    this.moleculeGroup.add(cylA);

    const cylB = new THREE.Mesh(this.unitCylinder, matB);
    cylB.position.copy(pB).addScaledVector(_vDir, -halfLen * 0.5);
    cylB.quaternion.copy(_quat);
    cylB.scale.set(radius, halfLen, radius);
    cylB.castShadow = !this.isSoftwareGl;
    cylB.receiveShadow = !this.isSoftwareGl;
    this.moleculeGroup.add(cylB);

    if (withCollar) {
      const collar = new THREE.Mesh(this.unitCollar, collarMat);
      collar.position.copy(_vMid);
      collar.quaternion.copy(_quat);
      collar.rotateX(Math.PI / 2);
      collar.scale.setScalar(radius * 1.04);
      this.moleculeGroup.add(collar);
    }
  }

  private addBondMesh(
    bond: InferredBond3D,
    atoms: CenteredAtom3D[],
    planeNormal: Vec3Tuple | null,
    getBondMat: (atom: CenteredAtom3D) => THREE.MeshPhysicalMaterial,
    collarMat: THREE.Material,
    aromaticMat: THREE.Material
  ): void {
    const atomA = atoms[bond.a];
    const atomB = atoms[bond.b];
    const matA = getBondMat(atomA);
    const matB = getBondMat(atomB);

    _vA.set(atomA.position[0], atomA.position[1], atomA.position[2]);
    _vB.set(atomB.position[0], atomB.position[1], atomB.position[2]);
    const bondDir: Vec3Tuple = [
      atomB.position[0] - atomA.position[0],
      atomB.position[1] - atomA.position[1],
      atomB.position[2] - atomA.position[2],
    ];
    const perpTuple = computePerpendicularAxis(bondDir, planeNormal);
    _vPerp.set(perpTuple[0], perpTuple[1], perpTuple[2]);

    if (bond.order === 1) {
      this.addSplitCylinder(_vA.clone(), _vB.clone(), 0.088, matA, matB, collarMat, true);
      return;
    }

    if (bond.order === 2) {
      const sep = 0.098;
      for (const sign of [-1, 1]) {
        const a = _vA.clone().addScaledVector(_vPerp, sign * sep);
        const b = _vB.clone().addScaledVector(_vPerp, sign * sep);
        this.addSplitCylinder(a, b, 0.056, matA, matB, collarMat, true);
      }
      return;
    }

    if (bond.order === 3) {
      const dirNorm = _vB.clone().sub(_vA).normalize();
      _vOrtho.crossVectors(dirNorm, _vPerp).normalize();
      const sep = 0.1;
      for (let k = 0; k < 3; k++) {
        const ang = (k * Math.PI * 2) / 3;
        _vOffset
          .copy(_vPerp)
          .multiplyScalar(Math.cos(ang) * sep)
          .addScaledVector(_vOrtho, Math.sin(ang) * sep);
        this.addSplitCylinder(_vA.clone().add(_vOffset), _vB.clone().add(_vOffset), 0.044, matA, matB, collarMat, false);
      }
      return;
    }

    // Aromatic bond (order 1.5): solid outer ring edge + segmented interior resonant dashes.
    this.addSplitCylinder(_vA.clone(), _vB.clone(), 0.078, matA, matB, collarMat, true);

    const mid = _vA.clone().add(_vB).multiplyScalar(0.5);
    const inward = bond.ringCenter
      ? new THREE.Vector3(bond.ringCenter[0], bond.ringCenter[1], bond.ringCenter[2]).sub(mid)
      : _vPerp.clone();
    const dirNorm = _vB.clone().sub(_vA).normalize();
    inward.addScaledVector(dirNorm, -inward.dot(dirNorm));
    if (inward.lengthSq() < 1e-6) inward.copy(_vPerp);
    inward.normalize();

    const len = _vA.distanceTo(_vB);
    const inset = 0.24;
    const innerSpan = Math.max(0.2, len - inset * 2);
    const dashCount = 3;
    const dashLen = innerSpan / (dashCount * 1.48);
    const dashQuat = new THREE.Quaternion().setFromUnitVectors(_vUp, dirNorm);

    for (let d = 0; d < dashCount; d++) {
      const t = (d + 0.5) / dashCount;
      const along = inset + t * innerSpan;
      const dash = new THREE.Mesh(this.unitCylinder, aromaticMat);
      dash.position.copy(_vA).addScaledVector(dirNorm, along).addScaledVector(inward, 0.155);
      dash.quaternion.copy(dashQuat);
      dash.scale.set(0.036, dashLen, 0.036);
      this.moleculeGroup.add(dash);
    }
  }

  private addDipoleArrow(dipoleVector: Vec3Tuple, boundingRadius: number): void {
    const dir = new THREE.Vector3(dipoleVector[0], dipoleVector[1], dipoleVector[2]);
    if (dir.lengthSq() < 1e-6) return;
    dir.normalize();

    const totalLen = Math.max(1.38, Math.min(2.35, boundingRadius * 1.12));
    const headLen = 0.29;
    const headRadius = 0.105;
    const shaftRadius = 0.034;
    const shaftLen = totalLen - headLen;

    const arrowHex = this.isDark ? 0x0a84ff : 0x0071e3;
    const shaftMat = new THREE.MeshPhysicalMaterial({
      color: arrowHex,
      metalness: 0.24,
      roughness: 0.26,
      clearcoat: 0.72,
      emissive: this.isDark ? 0x0055d4 : 0x000000,
      emissiveIntensity: this.isDark ? 0.24 : 0,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: this.isDark ? 0x60a5fa : 0x0051a8,
      metalness: 0.55,
      roughness: 0.34,
    });

    const arrowGroup = new THREE.Group();
    arrowGroup.quaternion.setFromUnitVectors(_vUp, dir);

    // Origin anchor sphere
    const anchor = new THREE.Mesh(this.unitSphere, trimMat);
    anchor.scale.setScalar(0.062);
    arrowGroup.add(anchor);

    // Subtle positive-end cross flange sitting near the origin tail
    const crossA = new THREE.Mesh(this.unitCylinder, trimMat);
    crossA.position.y = 0.22;
    crossA.rotation.z = Math.PI / 2;
    crossA.scale.set(0.02, 0.18, 0.02);
    arrowGroup.add(crossA);

    // Main shaft cylinder
    const shaft = new THREE.Mesh(this.unitCylinder, shaftMat);
    shaft.position.y = shaftLen * 0.5;
    shaft.scale.set(shaftRadius, shaftLen, shaftRadius);
    arrowGroup.add(shaft);

    // Precision collar right behind the arrowhead
    const neckCollar = new THREE.Mesh(this.unitCollar, trimMat);
    neckCollar.position.y = shaftLen;
    neckCollar.rotation.x = Math.PI / 2;
    neckCollar.scale.setScalar(headRadius * 0.72);
    arrowGroup.add(neckCollar);

    // Tapered cone arrowhead
    const head = new THREE.Mesh(this.unitCone, shaftMat);
    head.position.y = shaftLen + headLen * 0.5;
    head.scale.set(headRadius, headLen, headRadius);
    arrowGroup.add(head);

    this.moleculeGroup.add(arrowGroup);
    this.dipoleTipWorld = dir.clone().multiplyScalar(totalLen + 0.54);
  }

  private addFrontierOrbitalLobes(
    orbital: FrontierOrbitalSpec,
    geom: CenteredMoleculeGeometry
  ): void {
    if (!orbital.contributions || orbital.contributions.length !== geom.atoms.length) return;
    let maxAmp = 0;
    for (const c of orbital.contributions) {
      if (c.weight > maxAmp) maxAmp = c.weight;
    }
    if (maxAmp < 1e-6) return;

    const posMat = new THREE.MeshPhysicalMaterial({
      color: this.isDark ? 0x38bdf8 : 0x2563eb,
      metalness: 0.04,
      roughness: 0.16,
      clearcoat: 0.65,
      transparent: true,
      opacity: this.isDark ? 0.64 : 0.58,
      depthWrite: false,
      side: THREE.FrontSide,
      emissive: this.isDark ? 0x0284c7 : 0x1d4ed8,
      emissiveIntensity: this.isDark ? 0.22 : 0.12,
    });
    const negMat = new THREE.MeshPhysicalMaterial({
      color: this.isDark ? 0xfb7185 : 0xe11d48,
      metalness: 0.04,
      roughness: 0.16,
      clearcoat: 0.65,
      transparent: true,
      opacity: this.isDark ? 0.64 : 0.58,
      depthWrite: false,
      side: THREE.FrontSide,
      emissive: this.isDark ? 0xe11d48 : 0xbe123c,
      emissiveIntensity: this.isDark ? 0.22 : 0.12,
    });

    const placeLobe = (
      origin: Vec3Tuple,
      dirX: number,
      dirY: number,
      dirZ: number,
      length: number,
      mat: THREE.Material
    ) => {
      if (length < 0.09) return;
      _vDir.set(dirX, dirY, dirZ).normalize();
      const lobe = new THREE.Mesh(this.orbitalLobeGeo, mat);
      lobe.position.set(origin[0], origin[1], origin[2]);
      lobe.quaternion.setFromUnitVectors(_vUp, _vDir);
      lobe.scale.set(length * 0.72, length * 1.08, length * 0.72);
      lobe.renderOrder = 3;
      this.moleculeGroup.add(lobe);
    };

    const baseScale = geom.atoms.length === 1 ? 1.48 : 1.06;
    let lobesAdded = 0;

    for (let i = 0; i < geom.atoms.length; i++) {
      const atom = geom.atoms[i];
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
        placeLobe(atom.position, 0.92, 0.26, 0.28, dLen, posMat);
        placeLobe(atom.position, -0.92, -0.26, -0.28, dLen, posMat);
        placeLobe(atom.position, -0.28, 0.24, 0.92, dLen, negMat);
        placeLobe(atom.position, 0.28, -0.24, -0.92, dLen, negMat);
        lobesAdded += 4;
      } else if (pMag >= Math.abs(sNorm) * 0.35 && pMag >= 0.08) {
        const ux = pxNorm / pMag;
        const uy = pyNorm / pMag;
        const uz = pzNorm / pMag;
        const posAmp = pMag + 0.55 * sNorm;
        const negAmp = -pMag + 0.55 * sNorm;
        const denom = Math.max(pMag + Math.abs(sNorm) * 0.55, 1e-4);
        const l1 = ampRadius * 1.16 * Math.min(1.25, Math.abs(posAmp) / denom);
        const l2 = ampRadius * 1.16 * Math.min(1.25, Math.abs(negAmp) / denom);
        placeLobe(atom.position, ux, uy, uz, l1, posAmp >= 0 ? posMat : negMat);
        placeLobe(atom.position, -ux, -uy, -uz, l2, negAmp >= 0 ? posMat : negMat);
        lobesAdded += 2;
      } else if (Math.abs(sNorm) >= 0.14) {
        const sSphere = new THREE.Mesh(this.unitSphere, sNorm >= 0 ? posMat : negMat);
        sSphere.position.set(atom.position[0], atom.position[1], atom.position[2]);
        sSphere.scale.setScalar(ampRadius * 0.78);
        sSphere.renderOrder = 3;
        this.moleculeGroup.add(sSphere);
        lobesAdded += 1;
      }
    }

    if (lobesAdded === 0) {
      posMat.dispose();
      negMat.dispose();
    }
  }

  public zoomBy(factor: number): void {
    const base = this.targetCamPos ? this.targetCamPos.clone() : this.camera.position.clone();
    const offset = base.sub(this.controls.target);
    const nextDist = THREE.MathUtils.clamp(
      offset.length() * factor,
      this.controls.minDistance,
      this.controls.maxDistance
    );
    offset.setLength(nextDist);
    const destination = this.controls.target.clone().add(offset);

    if (this.isSoftwareGl || this.reducedMotion) {
      this.targetCamPos = null;
      this.camera.position.copy(destination);
      this.controls.update();
    } else {
      this.targetCamPos = destination;
    }
    this.requestRender();
  }

  public resetView(): void {
    if (this.isSoftwareGl || this.reducedMotion) {
      this.targetCamPos = null;
      this.camera.position.copy(this.defaultCamPos);
      this.controls.target.set(0, 0, 0);
      this.controls.update();
    } else {
      this.targetCamPos = this.defaultCamPos.clone();
      this.controls.autoRotate = true;
    }
    this.requestRender();
  }

  private resize(): void {
    if (this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(120, Math.floor(rect.width));
    const h = Math.max(120, Math.floor(rect.height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.requestRender();
  }

  private handlePointerMove(event: PointerEvent): void {
    if (this.userDragging || this.pickableAtoms.length === 0) return;
    const now = performance.now();
    if (now - this.lastRaycastMs < 48) return;
    this.lastRaycastMs = now;

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickableAtoms, false);
    const nextIdx =
      hits.length > 0 && typeof hits[0].object.userData.atomIndex === 'number'
        ? (hits[0].object.userData.atomIndex as number)
        : null;

    if (nextIdx !== this.hoveredIndex) {
      this.hoveredIndex = nextIdx;
      this.renderer.domElement.style.cursor = nextIdx !== null ? 'pointer' : 'grab';
      this.applyHoverVisuals(true);
      this.callbacks.onHoverAtom(nextIdx);
      this.requestRender();
    }
  }

  private handlePointerLeave(): void {
    if (this.hoveredIndex !== null) {
      this.hoveredIndex = null;
      this.renderer.domElement.style.cursor = 'grab';
      this.applyHoverVisuals(true);
      this.callbacks.onHoverAtom(null);
      this.requestRender();
    }
  }

  private applyHoverVisuals(immediate: boolean, dt = 0.016): boolean {
    let moving = false;
    for (let i = 0; i < this.atomMeshes.length; i++) {
      const entry = this.atomMeshes[i];
      const hovered = this.hoveredIndex === i;
      const targetScale = entry.baseRadius * (hovered ? 1.1 : 1.0);
      const nextScale = immediate
        ? targetScale
        : THREE.MathUtils.damp(entry.mesh.scale.x, targetScale, 14, dt);
      if (Math.abs(nextScale - targetScale) > 0.002) moving = true;
      entry.mesh.scale.setScalar(nextScale);

      const mat = entry.mesh.material as THREE.MeshPhysicalMaterial;
      if (hovered) {
        mat.emissive.setHex(this.isDark ? 0x0891b2 : 0x0284c7);
        mat.emissiveIntensity = this.isDark ? 0.36 : 0.2;
      } else if (mat.emissiveIntensity !== 0) {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    }
    return moving;
  }

  private emitCameraAngles(): void {
    if (!this.callbacks.onCameraAngles) return;
    const az = Math.round(THREE.MathUtils.radToDeg(this.controls.getAzimuthalAngle()));
    const pol = Math.round(THREE.MathUtils.radToDeg(this.controls.getPolarAngle()));
    this.callbacks.onCameraAngles(az, pol);
  }

  private projectOverlayLabels(): void {
    const halfW = this.width * 0.5;
    const halfH = this.height * 0.5;

    const atoms = this.atomMeshes.map((entry) => {
      _vProj.copy(entry.worldPos);
      _vProj.project(this.camera);
      const visible = _vProj.z >= -1 && _vProj.z <= 1;
      return {
        x: (_vProj.x + 1) * halfW,
        y: (1 - _vProj.y) * halfH,
        depth: _vProj.z,
        visible,
      };
    });

    let dipole: { x: number; y: number; visible: boolean } | null = null;
    if (this.dipoleTipWorld) {
      _vProj.copy(this.dipoleTipWorld);
      _vProj.project(this.camera);
      dipole = {
        x: THREE.MathUtils.clamp((_vProj.x + 1) * halfW, 56, this.width - 56),
        y: THREE.MathUtils.clamp((1 - _vProj.y) * halfH, 18, this.height - 18),
        visible: _vProj.z >= -1 && _vProj.z <= 1,
      };
    }

    this.callbacks.onProjectLabels({ atoms, dipole });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.timeoutId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const startedAt = performance.now();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      const timedOut = performance.now() - startedAt > 320;
      if (status === gl.UNSIGNALED && !timedOut) {
        this.timeoutId = window.setTimeout(poll, 8);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timeoutId = window.setTimeout(cb, 80);
      }
    };
    this.timeoutId = window.setTimeout(poll, 8);
  }

  public requestRender(): void {
    if (this.disposed || this.contextLost) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = window.requestAnimationFrame((now) => {
      if (this.disposed || this.contextLost) {
        this.renderBusy = false;
        return;
      }
      this.renderDirty = false;
      const dt = this.lastFrameMs > 0 ? Math.min((now - this.lastFrameMs) / 1000, 0.06) : 1 / 60;
      this.lastFrameMs = now;

      let keepAnimating = false;
      const done = () => {
        this.renderBusy = false;
        if (this.disposed) return;
        if (this.renderDirty || (keepAnimating && !document.hidden)) {
          this.requestRender();
        }
      };

      try {
        if (!this.isSoftwareGl && !this.reducedMotion && !this.userDragging) {
          if (this.resumeRotateAt > 0 && now >= this.resumeRotateAt) {
            this.controls.autoRotate = true;
            this.resumeRotateAt = 0;
          }
          if (this.controls.autoRotate) {
            keepAnimating = true;
          }
          if (this.orbitalRings.length > 0) {
            for (const pivot of this.orbitalRings) {
              const speed = Number(pivot.userData.spinSpeed || 0.3);
              pivot.rotation.z += speed * dt;
            }
            keepAnimating = true;
          }
        }

        if (this.targetCamPos) {
          _vTarget.copy(this.camera.position);
          this.camera.position.set(
            THREE.MathUtils.damp(this.camera.position.x, this.targetCamPos.x, 9, dt),
            THREE.MathUtils.damp(this.camera.position.y, this.targetCamPos.y, 9, dt),
            THREE.MathUtils.damp(this.camera.position.z, this.targetCamPos.z, 9, dt)
          );
          if (this.camera.position.distanceTo(this.targetCamPos) < 0.015) {
            this.camera.position.copy(this.targetCamPos);
            this.targetCamPos = null;
          } else {
            keepAnimating = true;
          }
        }

        if (this.applyHoverVisuals(this.isSoftwareGl, dt)) {
          keepAnimating = true;
        }

        const prevX = this.camera.position.x;
        const prevY = this.camera.position.y;
        const prevZ = this.camera.position.z;
        this.controls.update();
        if (
          !this.isSoftwareGl &&
          Math.hypot(
            this.camera.position.x - prevX,
            this.camera.position.y - prevY,
            this.camera.position.z - prevZ
          ) > 0.0005
        ) {
          keepAnimating = true;
        }

        this.renderer.render(this.scene, this.camera);
        this.camera.updateMatrixWorld();
        this.projectOverlayLabels();
        this.emitCameraAngles();
      } catch {
        this.renderBusy = false;
        return;
      }

      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  public getBondCount(): number {
    return this.currentGeometry?.bonds.length ?? 0;
  }

  /**
   * Captures the current WebGL view as a compact light-background PNG data URL
   * suitable for embedding in PDF reports, without enabling preserveDrawingBuffer.
   */
  public captureSnapshotDataUrl(maxWidth = 760, maxDataUrlChars = 190_000): string | null {
    if (this.disposed) return null;
    const prevBg = this.scene.background;
    const prevFog = this.scene.fog;
    const prevShadowOpacity = this.shadowPlane.material.opacity;
    const prevInnerColor = this.innerRing.material.color.getHex();
    const prevInnerOpacity = this.innerRing.material.opacity;
    const prevOuterColor = this.outerRing.material.color.getHex();
    const prevOuterOpacity = this.outerRing.material.opacity;
    const prevEnvIntensity = this.scene.environmentIntensity;

    try {
      this.scene.background = new THREE.Color(0xffffff);
      this.scene.fog = new THREE.Fog(0xffffff, 15, 36);
      this.shadowPlane.material.opacity = 0.16;
      this.innerRing.material.color.setHex(0x94a3b8);
      this.innerRing.material.opacity = 0.24;
      this.outerRing.material.color.setHex(0x94a3b8);
      this.outerRing.material.opacity = 0.14;
      this.scene.environmentIntensity = 0.72;

      this.renderer.render(this.scene, this.camera);

      const src = this.renderer.domElement;
      if (!src.width || !src.height) return null;
      const scale = Math.min(1, maxWidth / src.width);
      const outW = Math.max(120, Math.round(src.width * scale));
      const outH = Math.max(90, Math.round(src.height * scale));
      const offscreen = document.createElement('canvas');
      offscreen.width = outW;
      offscreen.height = outH;
      const ctx = offscreen.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(src, 0, 0, outW, outH);

      const url = offscreen.toDataURL('image/png');
      if (!url.startsWith('data:image/png;base64,') || url.length > maxDataUrlChars) {
        return null;
      }
      return url;
    } catch {
      return null;
    } finally {
      this.scene.background = prevBg;
      this.scene.fog = prevFog;
      this.shadowPlane.material.opacity = prevShadowOpacity;
      this.innerRing.material.color.setHex(prevInnerColor);
      this.innerRing.material.opacity = prevInnerOpacity;
      this.outerRing.material.color.setHex(prevOuterColor);
      this.outerRing.material.opacity = prevOuterOpacity;
      this.scene.environmentIntensity = prevEnvIntensity;
      try {
        this.renderer.render(this.scene, this.camera);
      } catch {
        /* ignore if context was lost */
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.timeoutId);
    this.resizeObserver.disconnect();

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.onPointerMoveBound);
    canvas.removeEventListener('pointerleave', this.onPointerLeaveBound);
    canvas.removeEventListener('webglcontextlost', this.onContextLostBound);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.controls.dispose();
    disposeObjectMaterials(this.moleculeGroup, this.sharedGeos);
    this.moleculeGroup.clear();

    this.shadowPlane.geometry.dispose();
    this.shadowPlane.material.dispose();
    this.innerRing.geometry.dispose();
    this.innerRing.material.dispose();
    this.outerRing.geometry.dispose();
    this.outerRing.material.dispose();

    this.sharedGeos.forEach((geo) => geo.dispose());
    this.shadowTexture.dispose();
    this.microBumpTexture.dispose();
    this.envTexture.dispose();
    this.renderer.dispose();
    this.container.replaceChildren();
  }
}
