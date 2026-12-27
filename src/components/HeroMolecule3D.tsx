import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { motion } from 'motion/react';
import { useMotionEngine } from '../motion/SmoothScrollProvider';

type Elem = 'O' | 'C' | 'H';

interface Atom3DTarget {
  pos: [number, number, number];
  el: Elem;
  r: number;
  active: boolean;
}

interface Bond3DEdge {
  a: number;
  b: number;
  order: 1 | 2;
}

interface HeroMol3D {
  id: 'water' | 'acetone' | 'benzene' | 'methane';
  label: string;
  formula: string;
  pointGroup: string;
  note: string;
  accent: string;
  textAccent: string;
  aromaticRing?: boolean;
  atoms: Atom3DTarget[];
  bonds: Bond3DEdge[];
}

const ELEM_COLORS: Record<Elem, { color: number; emissive: number; rough: number; metal: number }> = {
  O: { color: 0xef4444, emissive: 0x5c0d0d, rough: 0.14, metal: 0.15 },
  C: { color: 0x475569, emissive: 0x0f172a, rough: 0.18, metal: 0.35 },
  H: { color: 0xf1f5f9, emissive: 0x334155, rough: 0.16, metal: 0.08 },
};

const hSlot = (x = 0, y = 0, z = 0, el: Elem = 'H'): Atom3DTarget => ({
  pos: [x, y, z],
  el,
  r: 0.001,
  active: false,
});

// True 3D Cartesian coordinates (in scaled Angstroms) sharing 12 reusable glossy PBR atom spheres.
const HERO_MOLECULES: HeroMol3D[] = [
  {
    id: 'water',
    label: 'Water',
    formula: 'H₂O',
    pointGroup: 'C₂v · 104.5°',
    note: 'Bent polar · μ = 1.85 D',
    accent: '#38bdf8',
    textAccent: 'text-sky-700 dark:text-sky-400',
    atoms: [
      { pos: [0, 0.34, 0], el: 'O', r: 0.62, active: true },
      { pos: [-1.18, -0.58, 0.15], el: 'H', r: 0.36, active: true },
      { pos: [1.18, -0.58, -0.15], el: 'H', r: 0.36, active: true },
      hSlot(0, 0, 0, 'C'),
      hSlot(-0.5, 0, 0, 'C'),
      hSlot(0.5, 0, 0, 'C'),
      hSlot(-0.9, -0.2, 0.2),
      hSlot(0.9, -0.2, -0.2),
      hSlot(-0.7, 0.2, -0.2),
      hSlot(0.7, 0.2, 0.2),
      hSlot(-0.2, -0.5, 0),
      hSlot(0.2, -0.5, 0),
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
    textAccent: 'text-rose-700 dark:text-rose-400',
    atoms: [
      { pos: [0, 1.38, 0], el: 'O', r: 0.54, active: true }, // 0 carbonyl O
      { pos: [-2.12, -0.78, 0.45], el: 'H', r: 0.3, active: true }, // 1
      { pos: [2.12, -0.78, -0.45], el: 'H', r: 0.3, active: true }, // 2
      { pos: [0, 0.08, 0], el: 'C', r: 0.52, active: true }, // 3 carbonyl C
      { pos: [-1.36, -0.72, 0.05], el: 'C', r: 0.48, active: true }, // 4 left methyl C
      { pos: [1.36, -0.72, -0.05], el: 'C', r: 0.48, active: true }, // 5 right methyl C
      { pos: [-1.42, -1.58, -0.56], el: 'H', r: 0.3, active: true }, // 6
      { pos: [1.42, -1.58, 0.56], el: 'H', r: 0.3, active: true }, // 7
      { pos: [-1.72, -0.25, -0.82], el: 'H', r: 0.3, active: true }, // 8
      { pos: [1.72, -0.25, 0.82], el: 'H', r: 0.3, active: true }, // 9
      { pos: [-1.96, -1.25, 0.78], el: 'H', r: 0.28, active: true }, // 10
      { pos: [1.96, -1.25, -0.78], el: 'H', r: 0.28, active: true }, // 11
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
    textAccent: 'text-indigo-700 dark:text-indigo-400',
    aromaticRing: true,
    atoms: [
      ...Array.from({ length: 6 }, (_, i): Atom3DTarget => {
        const ang = (Math.PI / 3) * i;
        return {
          pos: [Math.cos(ang) * 1.38, Math.sin(ang) * 1.38, 0],
          el: 'C',
          r: 0.48,
          active: true,
        };
      }),
      ...Array.from({ length: 6 }, (_, i): Atom3DTarget => {
        const ang = (Math.PI / 3) * i;
        return {
          pos: [Math.cos(ang) * 2.38, Math.sin(ang) * 2.38, 0],
          el: 'H',
          r: 0.3,
          active: true,
        };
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
    textAccent: 'text-emerald-700 dark:text-emerald-400',
    atoms: [
      { pos: [0, 0, 0], el: 'C', r: 0.58, active: true },
      { pos: [1.02, 1.02, 1.02], el: 'H', r: 0.36, active: true },
      { pos: [-1.02, -1.02, 1.02], el: 'H', r: 0.36, active: true },
      { pos: [-1.02, 1.02, -1.02], el: 'H', r: 0.36, active: true },
      { pos: [1.02, -1.02, -1.02], el: 'H', r: 0.36, active: true },
      hSlot(0, 0, 0, 'C'),
      hSlot(0.5, 0.5, 0),
      hSlot(-0.5, -0.5, 0),
      hSlot(-0.5, 0.5, 0),
      hSlot(0.5, -0.5, 0),
      hSlot(0, 0.5, 0.5),
      hSlot(0, -0.5, -0.5),
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
      { a: 0, b: 4, order: 1 },
    ],
  },
];

const UP_VEC = new THREE.Vector3(0, 1, 0);
const tmpCylDir = new THREE.Vector3();
const tmpCylPos = new THREE.Vector3();

function orientCylinder(
  mesh: THREE.Mesh,
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
  opacity: number
) {
  tmpCylDir.subVectors(end, start);
  const len = tmpCylDir.length();
  if (len < 0.02 || opacity < 0.02) {
    mesh.visible = false;
    return;
  }
  mesh.visible = true;
  tmpCylPos.copy(start).add(end).multiplyScalar(0.5);
  mesh.position.copy(tmpCylPos);
  mesh.scale.set(radius, len, radius);
  mesh.quaternion.setFromUnitVectors(UP_VEC, tmpCylDir.normalize());
  (mesh.material as THREE.MeshPhysicalMaterial).opacity = opacity;
}

export const HeroMolecule3D: React.FC = () => {
  const { reducedMotion } = useMotionEngine();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const [webglFallback, setWebglFallback] = useState(false);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const indexRef = useRef(0);
  const pausedRef = useRef(false);
  const inViewRef = useRef(true);
  indexRef.current = index;
  pausedRef.current = paused;
  inViewRef.current = inView;

  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        setInView(Boolean(entries[0]?.isIntersecting));
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (paused || !inView) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % HERO_MOLECULES.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, [paused, inView]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0.32, 10.45);

    // Three-point studio lighting giving glossy clearcoat PBR depth
    const amb = new THREE.AmbientLight(0xdbeafe, 0.65);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(5, 7, 8);
    const rim = new THREE.DirectionalLight(0x818cf8, 1.5);
    rim.position.set(-6, -3, -5);
    const fill = new THREE.PointLight(0x38bdf8, 2.4, 24);
    fill.position.set(-4, 3, 5);
    const warm = new THREE.PointLight(0xfb7185, 1.6, 20);
    warm.position.set(4, -3, 3);
    scene.add(amb, key, rim, fill, warm);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // Delicate 3D orbiting electron rings
    const ringGeoA = new THREE.TorusGeometry(2.95, 0.016, 16, 128);
    const ringMatA = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.34,
    });
    const ringA = new THREE.Mesh(ringGeoA, ringMatA);
    ringA.rotation.set(Math.PI * 0.38, Math.PI * 0.18, 0);
    const electronAGeo = new THREE.SphereGeometry(0.085, 20, 20);
    const electronAMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    const electronA = new THREE.Mesh(electronAGeo, electronAMat);
    electronA.position.set(2.95, 0, 0);
    ringA.add(electronA);

    const ringGeoB = new THREE.TorusGeometry(2.75, 0.014, 16, 128);
    const ringMatB = new THREE.MeshBasicMaterial({
      color: 0xa78bfa,
      transparent: true,
      opacity: 0.28,
    });
    const ringB = new THREE.Mesh(ringGeoB, ringMatB);
    ringB.rotation.set(-Math.PI * 0.32, Math.PI * 0.42, 0.4);
    const electronBGeo = new THREE.SphereGeometry(0.075, 20, 20);
    const electronBMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const electronB = new THREE.Mesh(electronBGeo, electronBMat);
    electronB.position.set(-2.75, 0, 0);
    ringB.add(electronB);

    worldGroup.add(ringA, ringB);

    const molGroup = new THREE.Group();
    worldGroup.add(molGroup);

    // Glowing benzene aromatic pi ring cloud (dual subtle tori above & below ring plane)
    const piRingGeo = new THREE.TorusGeometry(1.06, 0.075, 20, 96);
    const piRingMat = new THREE.MeshPhysicalMaterial({
      color: 0x818cf8,
      emissive: 0x4f46e5,
      emissiveIntensity: 0.9,
      roughness: 0.22,
      metalness: 0.1,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const piRingTop = new THREE.Mesh(piRingGeo, piRingMat);
    piRingTop.position.z = 0.26;
    const piRingBot = new THREE.Mesh(piRingGeo, piRingMat);
    piRingBot.position.z = -0.26;
    molGroup.add(piRingTop, piRingBot);

    // 12 reusable glossy PBR clearcoat spheres
    const sphereGeo = new THREE.SphereGeometry(1, 40, 32);
    const atomMeshes: THREE.Mesh[] = [];
    const curPositions: THREE.Vector3[] = [];
    const curRadii: number[] = [];
    const curColors: THREE.Color[] = [];
    const curEmissives: THREE.Color[] = [];

    for (let i = 0; i < 12; i++) {
      const start = HERO_MOLECULES[0].atoms[i];
      const st = ELEM_COLORS[start.el];
      const mat = new THREE.MeshPhysicalMaterial({
        color: st.color,
        emissive: st.emissive,
        emissiveIntensity: 0.35,
        roughness: st.rough,
        metalness: st.metal,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        reflectivity: 0.95,
      });
      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.position.set(...start.pos);
      mesh.scale.setScalar(start.r);
      molGroup.add(mesh);
      atomMeshes.push(mesh);
      curPositions.push(new THREE.Vector3(...start.pos));
      curRadii.push(start.r);
      curColors.push(new THREE.Color(st.color));
      curEmissives.push(new THREE.Color(st.emissive));
    }

    // 16 reusable glossy bond cylinders (covers max 12 single bonds + double bond offset pair)
    const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 20, 1);
    const bondMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshPhysicalMaterial({
        color: 0xcbd5e1,
        emissive: 0x1e293b,
        emissiveIntensity: 0.25,
        roughness: 0.24,
        metalness: 0.52,
        clearcoat: 0.7,
        transparent: true,
        opacity: 0.92,
      });
      const mesh = new THREE.Mesh(cylGeo, mat);
      mesh.visible = false;
      molGroup.add(mesh);
      bondMeshes.push(mesh);
    }

    let width = mount.clientWidth || 440;
    let height = mount.clientHeight || 340;
    const resize = () => {
      width = mount.clientWidth || 440;
      height = mount.clientHeight || 340;
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    // Subtle pointer drag orbit right on the hero molecule!
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let yaw = 0.32;
    let pitch = 0.28;
    let targetYaw = 0.32;
    let targetPitch = 0.28;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      targetYaw += (e.clientX - lastX) * 0.011;
      targetPitch = Math.max(-0.9, Math.min(0.9, targetPitch + (e.clientY - lastY) * 0.009));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    let rafId = 0;
    let prevTime = performance.now();
    let piOpacity = 0;
    const tmpTargetPos = new THREE.Vector3();
    const tmpTargetColor = new THREE.Color();
    const tmpTargetEmissive = new THREE.Color();
    const tmpOffset = new THREE.Vector3();
    const tmpPerp = new THREE.Vector3();
    const tmpA = new THREE.Vector3();
    const tmpB = new THREE.Vector3();
    const tmpFillColor = new THREE.Color();

    const tick = (now: number) => {
      if (!inViewRef.current) {
        prevTime = now;
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      prevTime = now;
      const lerpAlpha = reducedMotion ? 1 : 1 - Math.exp(-5.8 * dt);

      const mol = HERO_MOLECULES[indexRef.current];

      if (!dragging && !reducedMotion) {
        // Gentle three-quarter sway keeps planar rings (like Benzene) richly legible instead of edge-on
        targetYaw = Math.sin(now * 0.00055) * 0.58;
      }
      yaw += (targetYaw - yaw) * (1 - Math.exp(-5.0 * dt));
      pitch += (targetPitch - pitch) * (1 - Math.exp(-5.0 * dt));

      molGroup.rotation.y = yaw;
      molGroup.rotation.x = pitch + (reducedMotion ? 0 : Math.sin(now * 0.00042) * 0.1);
      molGroup.position.y = reducedMotion ? 0 : Math.sin(now * 0.0012) * 0.08;

      if (!reducedMotion) {
        ringA.rotation.z += dt * 0.36;
        ringB.rotation.z -= dt * 0.28;
      }

      // Morph atoms smoothly in 3D space
      for (let i = 0; i < 12; i++) {
        const tgt = mol.atoms[i];
        const st = ELEM_COLORS[tgt.el];
        tmpTargetPos.set(...tgt.pos);
        tmpTargetColor.setHex(st.color);
        tmpTargetEmissive.setHex(st.emissive);

        curPositions[i].lerp(tmpTargetPos, lerpAlpha);
        curRadii[i] += (tgt.r - curRadii[i]) * lerpAlpha;
        curColors[i].lerp(tmpTargetColor, lerpAlpha);
        curEmissives[i].lerp(tmpTargetEmissive, lerpAlpha);

        const mesh = atomMeshes[i];
        mesh.position.copy(curPositions[i]);
        mesh.scale.setScalar(Math.max(0.001, curRadii[i]));
        mesh.visible = curRadii[i] > 0.015;
        const mat = mesh.material as THREE.MeshPhysicalMaterial;
        mat.color.copy(curColors[i]);
        mat.emissive.copy(curEmissives[i]);
        mat.roughness = st.rough;
        mat.metalness = st.metal;
      }

      // Animate Benzene aromatic pi torus clouds
      const targetPi = mol.aromaticRing ? 0.52 : 0;
      piOpacity += (targetPi - piOpacity) * lerpAlpha;
      piRingMat.opacity = piOpacity;
      piRingTop.visible = piOpacity > 0.02;
      piRingBot.visible = piOpacity > 0.02;

      // Update glossy PBR bonds smoothly attached to moving spheres
      let bIdx = 0;
      for (const bond of mol.bonds) {
        if (bIdx >= bondMeshes.length) break;
        const pA = curPositions[bond.a];
        const pB = curPositions[bond.b];
        const visibleWeight = Math.min(1, Math.min(curRadii[bond.a], curRadii[bond.b]) / 0.25);

        if (bond.order === 2 && bIdx + 1 < bondMeshes.length) {
          tmpOffset.subVectors(pB, pA);
          tmpPerp.set(-tmpOffset.y, tmpOffset.x, 0.08).normalize().multiplyScalar(0.1);
          tmpA.copy(pA).add(tmpPerp);
          tmpB.copy(pB).add(tmpPerp);
          orientCylinder(bondMeshes[bIdx++], tmpA, tmpB, 0.068, visibleWeight * 0.92);
          tmpA.copy(pA).sub(tmpPerp);
          tmpB.copy(pB).sub(tmpPerp);
          orientCylinder(bondMeshes[bIdx++], tmpA, tmpB, 0.068, visibleWeight * 0.92);
        } else {
          orientCylinder(bondMeshes[bIdx++], pA, pB, 0.085, visibleWeight * 0.92);
        }
      }
      for (let i = bIdx; i < bondMeshes.length; i++) {
        bondMeshes[i].visible = false;
      }

      // Shift subtle accent fill light hue smoothly (no per-frame Color allocation)
      tmpFillColor.set(mol.accent);
      fill.color.lerp(tmpFillColor, lerpAlpha * 0.7);
      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      sphereGeo.dispose();
      cylGeo.dispose();
      ringGeoA.dispose();
      ringMatA.dispose();
      electronAGeo.dispose();
      electronAMat.dispose();
      ringGeoB.dispose();
      ringMatB.dispose();
      electronBGeo.dispose();
      electronBMat.dispose();
      piRingGeo.dispose();
      piRingMat.dispose();
      for (const m of atomMeshes) (m.material as THREE.Material).dispose();
      for (const m of bondMeshes) (m.material as THREE.Material).dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [reducedMotion]);

  const mol = HERO_MOLECULES[index];

  return (
    <div
      ref={cardRef}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative w-full max-w-[580px] mx-auto overflow-visible flex flex-col items-center"
    >
      {/* Seamless atmospheric aura radiating behind the free-floating 3D molecule (zero card edges) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[54%] w-[128%] h-[112%] transition-opacity duration-700"
        style={{
          background: `radial-gradient(closest-side, ${mol.accent}33 0%, ${mol.accent}18 36%, rgba(66,133,244,0.08) 62%, transparent 100%)`,
          filter: 'blur(36px)',
        }}
      />
      {/* Subtle tilted ambient depth halo matching the orbiting rings */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[44%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[78%] h-[58%] rounded-full border border-black/[0.05] dark:border-white/[0.055] opacity-65"
        style={{
          transform: 'translate(-50%, -50%) rotate(-18deg)',
          maskImage: 'radial-gradient(ellipse at center, black 40%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse at center, black 40%, transparent 100%)',
        }}
      />

      {/* Quiet floating interaction whisper (visible on hover / subtle at rest) */}
      <div className="relative z-10 h-5 flex items-center justify-center gap-2 text-[10px] font-mono tracking-wider text-[#64748b] dark:text-[#94a3b8]/85 transition-opacity duration-300">
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rounded-full ${paused ? 'bg-amber-400' : 'animate-pulse'}`}
          style={paused ? undefined : { backgroundColor: mol.accent }}
        />
        <span className={paused ? 'opacity-100' : 'opacity-70'}>
          {paused ? 'Drag to rotate' : mol.pointGroup}
        </span>
      </div>

      {/* Real Three.js PBR 3D Stage — fully transparent, floating directly on the hero canvas */}
      <div className="relative h-[340px] sm:h-[385px] lg:h-[410px] w-full">
        {webglFallback ? (
          <img
            src="/images/orbital-glass.webp"
            alt="Glowing 3D quantum orbital density cloud"
            className="w-full h-full object-cover opacity-90"
            style={{
              maskImage: 'radial-gradient(ellipse 68% 68% at 50% 50%, black 42%, transparent 95%)',
              WebkitMaskImage: 'radial-gradient(ellipse 68% 68% at 50% 50%, black 42%, transparent 95%)',
            }}
          />
        ) : (
          <div
            ref={mountRef}
            data-lenis-prevent
            aria-label={`Interactive 3D WebGL model morphing into ${mol.label} (${mol.formula})`}
            className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
          />
        )}
      </div>

      {/* Borderless floating molecule caption + minimal frosted pill switcher */}
      <div className="relative z-10 mt-2 flex flex-col items-center gap-2.5 px-2">
        <div className="flex flex-wrap items-baseline justify-center gap-x-2.5 gap-y-0.5 text-center">
          <span className="text-base sm:text-lg font-display font-bold text-[#0f172a] dark:text-white">
            {mol.label}
          </span>
          <span className={`text-xs font-mono font-semibold ${mol.textAccent}`}>
            {mol.formula}
          </span>
          <span className="text-[11px] font-mono text-[#64748b] dark:text-[#94a3b8]">
            {mol.note}
          </span>
        </div>

        <div
          className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] dark:border-white/[0.1] bg-white/45 dark:bg-white/[0.04] backdrop-blur-md p-1"
          role="tablist"
          aria-label="Choose hero 3D molecule"
        >
          {HERO_MOLECULES.map((item, idx) => {
            const active = idx === index;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setIndex(idx)}
                className={`relative px-3 py-1 rounded-full text-[10.5px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#0f172a] dark:text-white font-semibold'
                    : 'text-[#64748b] dark:text-[#94a3b8] hover:text-[#0f172a] dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="hero-mol-3d-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full border border-black/[0.1] dark:border-white/[0.16] bg-white/85 dark:bg-white/[0.12] -z-10"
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
