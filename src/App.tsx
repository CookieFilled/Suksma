import React, { useEffect, useRef, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import {
  Play,
  Layers,
  FileCode2,
  Check,
  AlertTriangle,
  XCircle,
  Sun,
  Moon,
  Grid3X3,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import {
  BENCHMARK_MOLECULES,
  MOLECULES,
  SUPPORTED_METHODS,
  SUPPORTED_MOLECULES,
} from './quantum/constants';
import { MoleculeViewer } from './components/MoleculeViewer';
import { BenchmarkCharts, OrbitalAndScfCharts } from './components/OrbitalAndScfCharts';
import { BenchmarkTable } from './components/BenchmarkTable';
import { AgentRuntimePanel } from './components/AgentRuntimePanel';
import { SpecConformancePanel } from './components/SpecConformancePanel';
import { PeriodicTableModal } from './components/PeriodicTableModal';
import { AmbientFieldCanvas } from './components/AmbientFieldCanvas';
import { CursorTrailCanvas } from './components/CursorTrailCanvas';
import { BrandMark } from './components/BrandMark';
import { MaskedText } from './components/MaskedText';
import { Magnetic } from './components/Magnetic';
import { PipelineShowcase } from './components/PipelineShowcase';
import { useMotionEngine } from './motion/SmoothScrollProvider';
import { downloadMoleculeCsv, downloadMoleculePdf } from './utils/reportExport';
import type {
  BenchmarkResponse,
  CalculationOutput,
  CalculationRequest,
  MoleculeId,
  PresetMoleculeId,
  SolverBasisId,
  SolverMethodId,
} from './types/quantum';

type WorkspaceTab = 'workbench' | 'benchmarks' | 'pipeline' | 'protocol';
type SystemMode = 'presets' | 'elements' | 'xyz';
type InspectorTab = 'orbitals' | 'scf' | 'wavefunction';

const WORKSPACE_TABS: Array<{ id: WorkspaceTab; label: string; dotColor: string }> = [
  { id: 'workbench', label: 'Workbench', dotColor: '#4285F4' },
  { id: 'benchmarks', label: 'Benchmarks', dotColor: '#EA4335' },
  { id: 'pipeline', label: 'Pipeline', dotColor: '#FBBC05' },
  { id: 'protocol', label: 'Protocol', dotColor: '#34A853' },
];

const INSPECTOR_TABS: Array<{ id: InspectorTab; label: string; dotColor: string }> = [
  { id: 'orbitals', label: 'Orbitals', dotColor: '#4285F4' },
  { id: 'scf', label: 'SCF Curve', dotColor: '#EA4335' },
  { id: 'wavefunction', label: 'Wavefunction', dotColor: '#34A853' },
];

const QUICK_ELEMENTS = ['H', 'C', 'N', 'O', 'Fe', 'Cu', 'Ag', 'Au', 'Og'];

const XYZ_TEMPLATES: Array<{ label: string; name: string; xyz: string }> = [
  {
    label: 'HCl (Polar Diatomic)',
    name: 'HCl',
    xyz: 'H 0.000 0.000 0.000\nCl 0.000 0.000 1.275',
  },
  {
    label: 'FeO (Iron Monoxide)',
    name: 'FeO',
    xyz: 'Fe 0.000 0.000 0.000\nO 0.000 0.000 1.616',
  },
  {
    label: 'HCN (Linear Nitrile)',
    name: 'HCN',
    xyz: 'H 0.000 0.000 -1.064\nC 0.000 0.000 0.000\nN 0.000 0.000 1.156',
  },
];

async function readApiPayload(resp: Response): Promise<{ data?: any; textError?: string }> {
  const raw = await resp.text();
  try {
    return { data: JSON.parse(raw) };
  } catch {
    return { textError: raw.trim() || `HTTP ${resp.status}` };
  }
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return false;
  });

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('workbench');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('orbitals');

  const [systemMode, setSystemMode] = useState<SystemMode>('presets');
  const [molecule, setMolecule] = useState<MoleculeId>('water');
  const [elementQuery, setElementQuery] = useState<string>('Fe');
  const [xyzName, setXyzName] = useState<string>('HCl');
  const [xyzText, setXyzText] = useState<string>('H 0.000 0.000 0.000\nCl 0.000 0.000 1.275');
  const [pubchemQuery, setPubchemQuery] = useState<string>('glycine');
  const [pubchemLoading, setPubchemLoading] = useState<boolean>(false);
  const [pubchemNote, setPubchemNote] = useState<string | null>(null);
  const [charge, setCharge] = useState<number>(0);
  const [spinMode, setSpinMode] = useState<string>('auto');

  const [method, setMethod] = useState<SolverMethodId>('HF');
  const [basis, setBasis] = useState<SolverBasisId>('sto-3g');
  const [availableMethods, setAvailableMethods] = useState<SolverMethodId[]>(['HF', 'B3LYP']);
  const [availableBases, setAvailableBases] = useState<SolverBasisId[]>(['sto-3g', '6-31g*']);

  const [periodicOpen, setPeriodicOpen] = useState(false);

  const [calculation, setCalculation] = useState<CalculationOutput | null>(null);
  const [calcLoading, setCalcLoading] = useState(false);
  const [calcError, setCalcError] = useState<string | null>(null);

  const [benchmark, setBenchmark] = useState<BenchmarkResponse | null>(null);
  const [benchLoading, setBenchLoading] = useState(false);
  const [showMolden, setShowMolden] = useState(false);

  const { scrollTo, refreshScroll } = useMotionEngine();
  const pageRef = useRef<HTMLDivElement | null>(null);

  const toggleTheme = () => {
    setDarkMode((prev) => {
      const next = !prev;
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next);
      }
      try {
        localStorage.setItem('suksma_theme', next ? 'dark' : 'light');
      } catch {
        /* ignore storage restrictions */
      }
      return next;
    });
  };

  const parsedSpin = spinMode === 'auto' ? undefined : Number(spinMode);

  const runCalculation = async (override?: Partial<CalculationRequest>) => {
    setCalcLoading(true);
    setCalcError(null);

    const activeTarget =
      override?.molecule ??
      (systemMode === 'presets'
        ? molecule
        : systemMode === 'elements'
        ? elementQuery.trim()
        : xyzName.trim() || 'custom');

    const payload: CalculationRequest = {
      molecule: activeTarget,
      xyz:
        override?.xyz !== undefined
          ? override.xyz
          : systemMode === 'xyz'
          ? xyzText
          : undefined,
      charge: override?.charge !== undefined ? override.charge : charge,
      spin: override?.spin !== undefined ? override.spin : parsedSpin,
      method: override?.method ?? method,
      basis: override?.basis ?? basis,
    };

    try {
      const resp = await fetch('/api/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const parsed = await readApiPayload(resp);
      if (!resp.ok || !parsed.data) {
        setCalcError(
          parsed.data?.detail ||
            parsed.data?.error ||
            parsed.textError ||
            `HTTP ${resp.status}`
        );
        return;
      }
      setCalculation(parsed.data);
    } catch (err) {
      setCalcError(err instanceof Error ? err.message : String(err));
    } finally {
      setCalcLoading(false);
    }
  };

  const runFullBenchmark = async () => {
    setBenchLoading(true);
    setCalcError(null);
    try {
      const resp = await fetch('/api/benchmark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          molecules: BENCHMARK_MOLECULES,
          methods: [
            { type: 'HF', basis: 'sto-3g' },
            { type: 'B3LYP', basis: '6-31g*' },
          ],
        }),
      });
      const parsed = await readApiPayload(resp);
      if (!resp.ok || !parsed.data) {
        setCalcError(
          parsed.data?.detail ||
            parsed.data?.error ||
            parsed.textError ||
            `HTTP ${resp.status}`
        );
        return;
      }
      setBenchmark(parsed.data);
      setWorkspaceTab('benchmarks');
    } catch (err) {
      setCalcError(err instanceof Error ? err.message : String(err));
    } finally {
      setBenchLoading(false);
    }
  };

  const lookupPubchemGeometry = async () => {
    const q = pubchemQuery.trim();
    if (!q) return;
    setPubchemLoading(true);
    setPubchemNote(null);
    setCalcError(null);
    try {
      const resp = await fetch(`/api/resolve-molecule?name=${encodeURIComponent(q)}`);
      const parsed = await readApiPayload(resp);
      if (!resp.ok || !parsed.data) {
        setCalcError(
          parsed.data?.detail || parsed.data?.error || parsed.textError || `HTTP ${resp.status}`
        );
        return;
      }
      const mol = parsed.data;
      setSystemMode('xyz');
      setXyzName(q);
      setXyzText(mol.xyz);
      setCharge(typeof mol.charge === 'number' ? mol.charge : 0);
      setSpinMode('auto');
      setPubchemNote(
        `Loaded ${mol.formula}${mol.cid ? ` · PubChem CID ${mol.cid}` : ''} (${mol.atom_count} atoms)`
      );
      await runCalculation({
        molecule: q,
        xyz: mol.xyz,
        charge: typeof mol.charge === 'number' ? mol.charge : 0,
        method,
        basis,
      });
    } catch (err) {
      setCalcError(err instanceof Error ? err.message : String(err));
    } finally {
      setPubchemLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    void runCalculation({ molecule: 'water', method: 'HF', basis: 'sto-3g', charge: 0 });
    void fetch('/api/capabilities')
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((data) => {
        if (!active || !data?.solver_engine) return;
        const methods = data.solver_engine.available_methods;
        const bases = data.solver_engine.available_bases;
        if (Array.isArray(methods) && methods.length > 0) {
          setAvailableMethods(methods as SolverMethodId[]);
        }
        if (Array.isArray(bases) && bases.length > 0) {
          setAvailableBases(bases as SolverBasisId[]);
        }
      })
      .catch(() => {
        /* keep default built-in method/basis lists when capability discovery is unavailable */
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => refreshScroll());
    return () => window.cancelAnimationFrame(id);
  }, [workspaceTab, inspectorTab, benchmark, showMolden, systemMode, calcError, calculation?.molecule, refreshScroll]);

  const switchWorkspaceTab = (tab: WorkspaceTab) => {
    setWorkspaceTab(tab);
    scrollTo(0, { offset: 0 });
  };

  const handleMethodPreset = (m: SolverMethodId, b: SolverBasisId) => {
    setMethod(m);
    setBasis(b);
  };

  const handleSelectRow = (row: CalculationOutput) => {
    setSystemMode('presets');
    setMolecule(row.molecule);
    setMethod(row.method);
    setBasis(row.basis);
    setCharge(row.charge ?? 0);
    setSpinMode('auto');
    setCalculation(row);
    setWorkspaceTab('workbench');
    scrollTo(0, { offset: 0 });
  };

  const handleSelectFromPeriodicTable = (targetId: string, recommendedSpin?: number) => {
    setSystemMode('elements');
    setElementQuery(targetId);
    setMolecule(targetId);
    setCharge(0);
    setSpinMode(recommendedSpin !== undefined ? String(recommendedSpin) : 'auto');
    setWorkspaceTab('workbench');
    void runCalculation({
      molecule: targetId,
      xyz: undefined,
      charge: 0,
      spin: recommendedSpin,
      method,
      basis,
    });
  };

  const activeMoleculeForViewer =
    systemMode === 'presets'
      ? molecule
      : systemMode === 'elements'
      ? elementQuery.trim() || 'Fe'
      : xyzName.trim() || 'custom';

  return (
    <MotionConfig reducedMotion="user">
      <div aria-hidden="true" className="suksma-glass-backdrop" />
      <AmbientFieldCanvas />
      <CursorTrailCanvas />
      <div
        ref={pageRef}
        className="relative z-10 min-h-screen bg-transparent text-[#1d1d1f] dark:text-[#f5f5f7] flex flex-col transition-colors duration-200"
      >
        {/* Strict 3-Zone Rainbow Liquid Glass Header */}
        <header className="rainbow-glass-header sticky top-0 z-30">
          <div className="max-w-[1440px] mx-auto px-6 py-3 flex items-center justify-between gap-8">
            {/* Zone 1: सूक्ष्म -> Sūkṣma Hover Wordmark */}
            <Magnetic strength={0.12} maxOffset={4}>
              <BrandMark onClick={() => switchWorkspaceTab('workbench')} />
            </Magnetic>

            {/* Zone 2: Rainbow Liquid Glass Workspace Tabs (Desktop) */}
            <nav
              role="tablist"
              aria-label="Primary workspace navigation"
              className="hidden md:flex items-center p-1 rounded-full rainbow-glass-track"
            >
              {WORKSPACE_TABS.map((tab) => {
                const active = workspaceTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchWorkspaceTab(tab.id)}
                    className={`relative px-4 py-1.5 rounded-full text-xs font-medium transition-colors z-10 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                      active
                        ? 'text-[#1d1d1f] dark:text-[#f5f5f7]'
                        : 'text-[#5f6368] dark:text-[#98989d] hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="workspace-tab-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-full rainbow-glass-pill -z-10"
                      />
                    )}
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: tab.dotColor, opacity: active ? 1 : 0.45 }}
                      className="w-1.5 h-1.5 rounded-full transition-opacity"
                    />
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: 1 Primary CTA */}
            <div className="flex items-center shrink-0">
              <Magnetic strength={0.22} maxOffset={6} disabled={benchLoading}>
                <button
                  type="button"
                  onClick={runFullBenchmark}
                  disabled={benchLoading}
                  className="qb-interactive rainbow-cta-btn px-4 py-1.5 text-xs font-medium text-white disabled:opacity-50 rounded-full whitespace-nowrap shrink-0"
                >
                  {benchLoading ? 'Benchmarking...' : 'Run Benchmark'}
                </button>
              </Magnetic>
            </div>
          </div>
        </header>

        <main className="max-w-[1440px] w-full mx-auto px-6 py-6 flex-1 space-y-6">
          {/* Open Editorial Header Strip */}
          <section className="flex flex-wrap items-end justify-between gap-4 border-b border-black/[0.06] dark:border-white/[0.08] pb-5">
            <div className="max-w-2xl">
              <MaskedText
                as="h1"
                immediate
                text="Ab-Initio Quantum Chemistry Workbench"
                className="text-2xl sm:text-[32px] font-display font-semibold tracking-[-0.015em] leading-tight text-[#1d1d1f] dark:text-[#f5f5f7] text-balance"
              />
              <p className="text-sm text-[#5f6368] dark:text-[#98989d] mt-1.5 leading-relaxed">
                Deterministic ab-initio SCF/DFT (HF, B3LYP, PBE, PBE0) across all 118 elements, PubChem 3D compounds, spin multiplicities, and Molden validation.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Magnetic strength={0.18} maxOffset={5}>
                <button
                  type="button"
                  onClick={() => setPeriodicOpen(true)}
                  className="qb-interactive rainbow-glass-track inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#1d1d1f] dark:text-[#f5f5f7] rounded-full whitespace-nowrap"
                >
                  <Grid3X3 className="w-3.5 h-3.5 text-[#4285F4]" aria-hidden="true" />
                  Periodic Table (118)
                </button>
              </Magnetic>

              <Magnetic strength={0.18} maxOffset={5}>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
                  className="qb-interactive rainbow-glass-track inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#1d1d1f] dark:text-[#f5f5f7] rounded-full whitespace-nowrap"
                >
                  {darkMode ? (
                    <>
                      <Sun className="w-3.5 h-3.5 text-[#FBBC05]" aria-hidden="true" />
                      Light
                    </>
                  ) : (
                    <>
                      <Moon className="w-3.5 h-3.5 text-[#5f6368]" aria-hidden="true" />
                      Dark
                    </>
                  )}
                </button>
              </Magnetic>
            </div>
          </section>

          {/* Compact Mobile Rainbow Glass Tab Bar (< md viewports) */}
          <div
            role="tablist"
            aria-label="Mobile workspace tabs"
            className="flex md:hidden items-center justify-between gap-0.5 p-1 rounded-full rainbow-glass-track"
          >
            {WORKSPACE_TABS.map((tab) => {
              const active = workspaceTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchWorkspaceTab(tab.id)}
                  className={`relative px-2.5 py-1.5 rounded-full text-[11px] font-medium transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                    active
                      ? 'rainbow-glass-pill text-[#1d1d1f] dark:text-[#f5f5f7]'
                      : 'text-[#5f6368] dark:text-[#98989d]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: tab.dotColor, opacity: active ? 1 : 0.45 }}
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Persistent Workbench (kept mounted via hidden so nsDeploy agent session never resets) */}
          <section
            aria-hidden={workspaceTab !== 'workbench'}
            className={
              workspaceTab === 'workbench'
                ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'
                : 'hidden'
            }
          >
            {/* Left System & Theory Liquid Glass Card */}
            <div className="lg:col-span-3 glass-card p-5 space-y-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-display font-semibold tracking-tight text-[#1d1d1f] dark:text-[#f5f5f7]">
                    System Selection
                  </h2>
                  <span className="text-[11px] font-mono text-[#5f6368] dark:text-[#98989d]">
                    Z = 1..118
                  </span>
                </div>

                {/* Rainbow Glass Input Mode Switcher */}
                <div
                  role="tablist"
                  aria-label="System input mode"
                  className="grid grid-cols-3 p-1 rainbow-glass-track rounded-full text-xs"
                >
                  {(
                    [
                      { id: 'presets', label: 'Presets' },
                      { id: 'elements', label: 'Elements' },
                      { id: 'xyz', label: 'XYZ' },
                    ] as const
                  ).map((tab) => {
                    const active = systemMode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSystemMode(tab.id)}
                        className={`relative py-1 px-2 rounded-full text-[11px] font-medium transition-colors z-10 ${
                          active
                            ? 'text-[#1d1d1f] dark:text-[#f5f5f7]'
                            : 'text-[#5f6368] dark:text-[#98989d] hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="system-mode-pill"
                            transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                            className="absolute inset-0 rounded-full rainbow-glass-pill -z-10"
                          />
                        )}
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {systemMode === 'presets' && (
                  <motion.div
                    key="mode-presets"
                    initial={{ opacity: 0.92, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
                    className="divide-y divide-black/[0.05] dark:divide-white/[0.07]"
                  >
                    {SUPPORTED_MOLECULES.map((id: PresetMoleculeId) => {
                      const meta = MOLECULES[id];
                      const active = molecule === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setMolecule(id);
                            setCharge(0);
                            setSpinMode('auto');
                          }}
                          className={`w-full text-left px-2.5 py-2.5 transition-colors rounded-xl ${
                            active
                              ? 'bg-[#e8f2fc] dark:bg-[#0a84ff]/15 text-[#1d1d1f] dark:text-[#f5f5f7]'
                              : 'text-[#1d1d1f] dark:text-[#d1d1d6] hover:bg-[#f2f2f7] dark:hover:bg-[#1c1c1e]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium flex items-center gap-2">
                              <span
                                className={`w-1.5 h-1.5 rounded-full transition-opacity ${
                                  active ? 'bg-[#0071e3] dark:bg-[#0a84ff] opacity-100' : 'opacity-0'
                                }`}
                                aria-hidden="true"
                              />
                              {meta.name}
                            </span>
                            <span className="text-xs font-mono text-[#6e6e73] dark:text-[#98989d]">
                              {meta.formula} · {meta.pointGroup}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#6e6e73] dark:text-[#98989d] mt-0.5 pl-3.5 leading-snug">
                            {meta.keyFeature}
                          </p>
                        </button>
                      );
                    })}
                  </motion.div>
                )}

                {systemMode === 'elements' && (
                  <motion.div
                    key="mode-elements"
                    initial={{ opacity: 0.92, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-3 pt-1"
                  >
                    <button
                      type="button"
                      onClick={() => setPeriodicOpen(true)}
                      className="qb-interactive w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-medium bg-[#f2f2f7] dark:bg-[#1c1c1e] hover:bg-[#e5e5ea] dark:hover:bg-[#2c2c30] rounded-xl text-[#1d1d1f] dark:text-[#f5f5f7]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Grid3X3 className="w-4 h-4 text-[#0071e3] dark:text-[#0a84ff]" aria-hidden="true" />
                        Open Periodic Table
                      </span>
                      <span className="font-mono text-[11px] text-[#6e6e73] dark:text-[#98989d]">
                        118 Elements
                      </span>
                    </button>

                    <div>
                      <label
                        htmlFor="element-symbol-input"
                        className="block text-[11px] font-medium text-[#6e6e73] dark:text-[#98989d] mb-1.5"
                      >
                        Element Symbol, Name, or Dimer/Hydride
                      </label>
                      <input
                        id="element-symbol-input"
                        type="text"
                        value={elementQuery}
                        onChange={(e) => setElementQuery(e.target.value)}
                        placeholder="e.g. Fe, Au, Og, N2, HCl"
                        className="w-full px-3 py-2 text-xs font-mono bg-[#f2f2f7] dark:bg-[#1c1c1e] rounded-xl text-[#1d1d1f] dark:text-[#f5f5f7] focus:outline-none focus:ring-2 focus:ring-[#0071e3]/40"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_ELEMENTS.map((sym) => (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => setElementQuery(sym)}
                          className={`px-2.5 py-1 text-[11px] font-mono rounded-full transition-colors ${
                            elementQuery.trim().toLowerCase() === sym.toLowerCase()
                              ? 'bg-[#0071e3] dark:bg-[#0a84ff] text-white'
                              : 'bg-[#f2f2f7] dark:bg-[#1c1c1e] text-[#6e6e73] dark:text-[#d1d1d6] hover:text-[#1d1d1f] dark:hover:text-white'
                          }`}
                        >
                          {sym}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}

                {systemMode === 'xyz' && (
                  <motion.div
                    key="mode-xyz"
                    initial={{ opacity: 0.92, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-3 pt-1"
                  >
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void lookupPubchemGeometry();
                      }}
                      className="space-y-1.5"
                    >
                      <label
                        htmlFor="pubchem-lookup-input"
                        className="block text-[11px] font-medium text-[#6e6e73] dark:text-[#98989d]"
                      >
                        PubChem 3D Lookup (e.g. glycine, aspirin, ethanol)
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          id="pubchem-lookup-input"
                          type="text"
                          value={pubchemQuery}
                          onChange={(e) => setPubchemQuery(e.target.value)}
                          placeholder="glycine, aspirin, acetone..."
                          className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-[#f2f2f7] dark:bg-[#1c1c1e] rounded-xl text-[#1d1d1f] dark:text-[#f5f5f7] focus:outline-none focus:ring-2 focus:ring-[#0071e3]/40"
                        />
                        <button
                          type="submit"
                          disabled={pubchemLoading || calcLoading}
                          className="px-3 py-1.5 text-xs font-medium rounded-xl bg-[#0071e3] text-white hover:bg-[#0077ed] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          {pubchemLoading ? 'Fetching...' : 'Fetch & Solve'}
                        </button>
                      </div>
                      {pubchemNote && (
                        <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                          {pubchemNote}
                        </p>
                      )}
                    </form>
                    <div className="flex flex-wrap gap-1.5">
                      {XYZ_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.name}
                          type="button"
                          onClick={() => {
                            setXyzName(tpl.name);
                            setXyzText(tpl.xyz);
                            setPubchemNote(null);
                          }}
                          className="px-2.5 py-1 text-[11px] font-mono bg-[#f2f2f7] dark:bg-[#1c1c1e] hover:bg-[#e5e5ea] dark:hover:bg-[#2c2c30] rounded-full text-[#1d1d1f] dark:text-[#d1d1d6] transition-colors"
                        >
                          {tpl.name}
                        </button>
                      ))}
                    </div>
                    <div>
                      <label
                        htmlFor="xyz-coords-input"
                        className="block text-[11px] font-medium text-[#6e6e73] dark:text-[#98989d] mb-1.5"
                      >
                        Cartesian Coordinates (Angstrom, max 25 atoms)
                      </label>
                      <textarea
                        id="xyz-coords-input"
                        rows={4}
                        value={xyzText}
                        onChange={(e) => setXyzText(e.target.value)}
                        className="w-full px-3 py-2 text-[11px] font-mono bg-[#f2f2f7] dark:bg-[#1c1c1e] rounded-xl text-[#1d1d1f] dark:text-[#f5f5f7] focus:outline-none focus:ring-2 focus:ring-[#0071e3]/40"
                      />
                    </div>
                  </motion.div>
                )}

                {/* Charge & Spin Controls */}
                <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                  <div>
                    <label
                      htmlFor="charge-select"
                      className="block text-[11px] font-medium text-[#6e6e73] dark:text-[#98989d] mb-1"
                    >
                      Net Charge
                    </label>
                    <select
                      id="charge-select"
                      value={charge}
                      onChange={(e) => setCharge(Number(e.target.value))}
                      className="w-full px-3 py-1.5 text-xs font-mono bg-[#f2f2f7] dark:bg-[#1c1c1e] rounded-xl text-[#1d1d1f] dark:text-[#f5f5f7] focus:outline-none focus:ring-2 focus:ring-[#0071e3]/40"
                    >
                      {[-2, -1, 0, 1, 2, 3].map((q) => (
                        <option key={q} value={q}>
                          {q > 0 ? `+${q}` : q}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="spin-select"
                      className="block text-[11px] font-medium text-[#6e6e73] dark:text-[#98989d] mb-1"
                    >
                      Spin (2S)
                    </label>
                    <select
                      id="spin-select"
                      value={spinMode}
                      onChange={(e) => setSpinMode(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs font-mono bg-[#f2f2f7] dark:bg-[#1c1c1e] rounded-xl text-[#1d1d1f] dark:text-[#f5f5f7] focus:outline-none focus:ring-2 focus:ring-[#0071e3]/40"
                    >
                      <option value="auto">Auto (Ground)</option>
                      <option value="0">0 (Singlet)</option>
                      <option value="1">1 (Doublet)</option>
                      <option value="2">2 (Triplet)</option>
                      <option value="3">3 (Quartet)</option>
                      <option value="4">4 (Quintet)</option>
                      <option value="5">5 (Sextet)</option>
                      <option value="6">6 (Septet)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Theory & Basis Selection */}
              <div className="space-y-3 pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
                <h2 className="text-sm font-display font-semibold tracking-tight text-[#1d1d1f] dark:text-[#f5f5f7]">
                  Theory &amp; Basis Set
                </h2>
                <div className="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
                  {SUPPORTED_METHODS.map((m) => {
                    const active = method === m.type && basis === m.basis;
                    return (
                      <button
                        key={m.label}
                        type="button"
                        onClick={() => handleMethodPreset(m.type, m.basis)}
                        className={`w-full text-left px-2.5 py-2 transition-colors rounded-xl ${
                          active
                            ? 'bg-[#e8f2fc] dark:bg-[#0a84ff]/15 text-[#1d1d1f] dark:text-[#f5f5f7]'
                            : 'text-[#1d1d1f] dark:text-[#d1d1d6] hover:bg-[#f2f2f7] dark:hover:bg-[#1c1c1e]'
                        }`}
                      >
                        <div className="text-xs font-mono font-semibold">{m.label}</div>
                        <div className="text-[11px] text-[#6e6e73] dark:text-[#98989d] mt-0.5">
                          {m.description}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  <div>
                    <label
                      htmlFor="method-select"
                      className="block text-[11px] font-medium text-[#6e6e73] dark:text-[#98989d] mb-1"
                    >
                      Method
                    </label>
                    <select
                      id="method-select"
                      value={method}
                      onChange={(e) => setMethod(e.target.value as SolverMethodId)}
                      className="w-full px-3 py-1.5 text-xs font-mono bg-[#f2f2f7] dark:bg-[#1c1c1e] rounded-xl text-[#1d1d1f] dark:text-[#f5f5f7] focus:outline-none focus:ring-2 focus:ring-[#0071e3]/40"
                    >
                      {availableMethods.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="basis-select"
                      className="block text-[11px] font-medium text-[#6e6e73] dark:text-[#98989d] mb-1"
                    >
                      Basis Set
                    </label>
                    <select
                      id="basis-select"
                      value={basis}
                      onChange={(e) => setBasis(e.target.value as SolverBasisId)}
                      className="w-full px-3 py-1.5 text-xs font-mono bg-[#f2f2f7] dark:bg-[#1c1c1e] rounded-xl text-[#1d1d1f] dark:text-[#f5f5f7] focus:outline-none focus:ring-2 focus:ring-[#0071e3]/40"
                    >
                      {availableBases.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <Magnetic className="block w-full" strength={0.14} maxOffset={5} disabled={calcLoading}>
                  <button
                    type="button"
                    onClick={() => runCalculation()}
                    disabled={calcLoading}
                    className="qb-interactive rainbow-cta-btn w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50 rounded-full whitespace-nowrap"
                  >
                    <Play className="w-4 h-4" aria-hidden="true" />
                    {calcLoading ? 'Solving SCF Equations...' : 'Run Calculation'}
                  </button>
                </Magnetic>
                <Magnetic className="block w-full" strength={0.12} maxOffset={4} disabled={benchLoading}>
                  <button
                    type="button"
                    onClick={runFullBenchmark}
                    disabled={benchLoading}
                    className="qb-interactive rainbow-glass-track w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-[#1d1d1f] dark:text-[#f5f5f7] disabled:opacity-50 rounded-full whitespace-nowrap"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#34A853]" aria-hidden="true" />
                    {benchLoading ? 'Running 5x2 Suite...' : 'Run Full 5x2 Benchmark'}
                  </button>
                </Magnetic>
              </div>
            </div>

            {/* Center Scientific Viewport Column (metrics & inspector in glass cards; 3D WebGL stage kept blur-free) */}
            <div className="lg:col-span-5 space-y-5">
              {calcError && (
                <div
                  role="alert"
                  className="p-3 bg-rose-50 dark:bg-rose-950/40 rounded-2xl border border-rose-200/70 dark:border-rose-800/50 text-xs text-rose-700 dark:text-rose-200"
                >
                  {calcError}
                </div>
              )}

              {/* Selective Glass Card: Active Calculation Summary & 4 Metrics */}
              <div className="glass-card p-5 space-y-4">

              {/* Open Active System Header + Export Pills */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-mono text-[#6e6e73] dark:text-[#98989d]">
                    Active Calculation Report
                  </div>
                  <div className="text-base font-display font-semibold tracking-tight text-[#1d1d1f] dark:text-[#f5f5f7]">
                    {calculation
                      ? `${calculation.name || calculation.molecule} (${calculation.formula}) · ${calculation.spin_treatment || calculation.method}/${calculation.basis}`
                      : 'Awaiting calculation...'}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Magnetic strength={0.18} maxOffset={5} disabled={!calculation || calcLoading}>
                    <button
                      type="button"
                      disabled={!calculation || calcLoading}
                      onClick={() => calculation && downloadMoleculeCsv(calculation)}
                      className="qb-interactive inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1d1d1f] dark:text-[#f5f5f7] bg-[#f2f2f7] dark:bg-[#1c1c1e] hover:bg-[#e5e5ea] dark:hover:bg-[#2c2c30] disabled:opacity-40 rounded-full whitespace-nowrap"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      CSV
                    </button>
                  </Magnetic>
                  <Magnetic strength={0.18} maxOffset={5} disabled={!calculation || calcLoading}>
                    <button
                      type="button"
                      disabled={!calculation || calcLoading}
                      onClick={() => calculation && downloadMoleculePdf(calculation)}
                      className="qb-interactive inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1d1d1f] dark:bg-[#0a84ff] hover:bg-[#3a3a3c] dark:hover:bg-[#1a8dff] disabled:opacity-40 rounded-full whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      PDF
                    </button>
                  </Magnetic>
                </div>
              </div>

              {/* Open Unboxed 4-Metric Typography Ribbon */}
              <motion.div
                key={calculation ? `${calculation.molecule}-${calculation.method}-${calculation.basis}-${calculation.energy_hartree}` : 'empty'}
                initial={{ opacity: 0.85, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
                className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3.5 border-y border-black/[0.06] dark:border-white/[0.08]"
              >
                <div>
                  <div className="text-[11px] font-medium text-[#6e6e73] dark:text-[#98989d]">
                    Total Energy
                  </div>
                  <div className="mt-1 flex items-baseline">
                    <span className="text-lg font-mono font-semibold tabular-nums text-[#1d1d1f] dark:text-[#f5f5f7]">
                      {calculation ? calculation.energy_hartree.toFixed(4) : '--'}
                    </span>
                    <span className="text-[11px] font-mono text-[#8e8e93] ml-1">Ha</span>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-medium text-[#6e6e73] dark:text-[#98989d]">
                    HOMO-LUMO Gap
                  </div>
                  <div className="mt-1 flex items-baseline">
                    <span className="text-lg font-mono font-semibold tabular-nums text-[#0071e3] dark:text-[#0a84ff]">
                      {calculation ? calculation.gap_ev.toFixed(3) : '--'}
                    </span>
                    <span className="text-[11px] font-mono text-[#8e8e93] ml-1">eV</span>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-medium text-[#6e6e73] dark:text-[#98989d]">
                    Dipole Moment
                  </div>
                  <div className="mt-1 flex items-baseline">
                    <span className="text-lg font-mono font-semibold tabular-nums text-[#1d1d1f] dark:text-[#f5f5f7]">
                      {calculation ? calculation.dipole_debye.toFixed(3) : '--'}
                    </span>
                    <span className="text-[11px] font-mono text-[#8e8e93] ml-1">D</span>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-medium text-[#6e6e73] dark:text-[#98989d]">
                    Audit Status
                  </div>
                  <div className="mt-1.5">
                    {!calculation ? (
                      <span className="text-sm font-mono text-[#8e8e93]">--</span>
                    ) : calculation.validation.status === 'pass' ? (
                      <span className="inline-flex items-center gap-1 text-sm font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        <Check className="w-4 h-4" aria-hidden="true" /> Pass
                      </span>
                    ) : calculation.validation.status === 'warn' ? (
                      <span className="inline-flex items-center gap-1 text-sm font-mono font-semibold text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="w-4 h-4" aria-hidden="true" /> Warn
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-sm font-mono font-semibold text-rose-700 dark:text-rose-400">
                        <XCircle className="w-4 h-4" aria-hidden="true" /> Fail
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
              </div>

              {/* Crisp Non-Blurred 3D Studio Stage */}
              <MoleculeViewer
                molecule={activeMoleculeForViewer}
                xyz={systemMode === 'xyz' ? xyzText : undefined}
                charge={charge}
                spin={parsedSpin}
                calculation={calculation}
                visible={workspaceTab === 'workbench'}
              />

              {/* Selective Glass Card: Tabbed Scientific Inspector */}
              <div className="glass-card p-5 space-y-4">
                <div
                  role="tablist"
                  aria-label="Calculation analysis inspector"
                  className="inline-flex flex-wrap items-center p-1 rounded-full rainbow-glass-track"
                >
                  {INSPECTOR_TABS.map((tab) => {
                    const active = inspectorTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setInspectorTab(tab.id)}
                        className={`relative px-3.5 py-1 rounded-full text-xs font-medium transition-colors z-10 whitespace-nowrap inline-flex items-center gap-1.5 ${
                          active
                            ? 'text-[#1d1d1f] dark:text-[#f5f5f7]'
                            : 'text-[#5f6368] dark:text-[#98989d] hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="inspector-tab-pill"
                            transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                            className="absolute inset-0 rounded-full rainbow-glass-pill -z-10"
                          />
                        )}
                        <span
                          aria-hidden="true"
                          style={{ backgroundColor: tab.dotColor, opacity: active ? 1 : 0.45 }}
                          className="w-1.5 h-1.5 rounded-full transition-opacity"
                        />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {inspectorTab === 'orbitals' && (
                  <motion.div
                    key="insp-orbitals"
                    initial={{ opacity: 0.92, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <OrbitalAndScfCharts calculation={calculation} mode="orbitals" />
                  </motion.div>
                )}

                {inspectorTab === 'scf' && (
                  <motion.div
                    key="insp-scf"
                    initial={{ opacity: 0.92, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <OrbitalAndScfCharts calculation={calculation} mode="scf" />
                  </motion.div>
                )}

                {inspectorTab === 'wavefunction' && (
                  <motion.div
                    key="insp-wavefunction"
                    initial={{ opacity: 0.92, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-4"
                  >
                    {!calculation ? (
                      <p className="text-sm text-[#6e6e73] dark:text-[#98989d]">
                        Run a calculation to inspect wavefunction validation and Molden output.
                      </p>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-display font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                              Wavefunction &amp; Symmetry Verification
                            </h3>
                            <p className="text-xs text-[#6e6e73] dark:text-[#98989d] font-mono">
                              {calculation.engine ? `${calculation.engine} · ` : ''}
                              {calculation.spin_treatment || calculation.method}/{calculation.basis} ·{' '}
                              {calculation.n_basis} AOs · {calculation.n_electrons} e- (2S+1 ={' '}
                              {calculation.multiplicity})
                              {calculation.s2_expectation !== undefined
                                ? ` · <S^2> = ${calculation.s2_expectation.toFixed(3)}`
                                : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowMolden((v) => !v)}
                            className="qb-interactive inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1d1d1f] dark:text-[#f5f5f7] bg-[#f2f2f7] dark:bg-[#1c1c1e] hover:bg-[#e5e5ea] dark:hover:bg-[#2c2c30] rounded-full whitespace-nowrap shrink-0"
                          >
                            <FileCode2 className="w-3.5 h-3.5 text-[#0071e3] dark:text-[#0a84ff]" aria-hidden="true" />
                            {showMolden ? 'Hide Molden' : 'Inspect Molden'}
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-3 border-y border-black/[0.06] dark:border-white/[0.08] text-xs font-mono">
                          <div>
                            <span className="text-[#6e6e73] dark:text-[#98989d] block text-[11px]">
                              SCF Converged
                            </span>
                            <span
                              className={
                                calculation.validation.checks.scf_converged
                                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                  : 'text-rose-700 dark:text-rose-400 font-semibold'
                              }
                            >
                              {calculation.validation.checks.scf_converged ? 'Nominal (True)' : 'Failed'}
                            </span>
                          </div>

                          <div>
                            <span className="text-[#6e6e73] dark:text-[#98989d] block text-[11px]">
                              Molden Round-Trip
                            </span>
                            <span
                              className={
                                (calculation.validation.checks.molden_roundtrip ??
                                calculation.validation.checks.iodata_roundtrip)
                                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                  : 'text-rose-700 dark:text-rose-400 font-semibold'
                              }
                            >
                              {(calculation.validation.checks.molden_roundtrip ??
                              calculation.validation.checks.iodata_roundtrip)
                                ? 'Verified'
                                : 'Mismatch'}
                            </span>
                          </div>

                          <div>
                            <span className="text-[#6e6e73] dark:text-[#98989d] block text-[11px]">
                              Symmetry Dipole
                            </span>
                            <span className="text-[#1d1d1f] dark:text-[#f5f5f7] font-semibold">
                              {calculation.validation.checks.symmetry_zero_dipole !== undefined
                                ? calculation.validation.checks.symmetry_zero_dipole
                                  ? 'Zero (<0.01 D)'
                                  : 'Non-zero'
                                : `Polar (${calculation.point_group})`}
                            </span>
                          </div>
                        </div>

                        {calculation.validation.notes.length > 0 && (
                          <ul className="text-xs text-[#6e6e73] dark:text-[#98989d] space-y-1">
                            {calculation.validation.notes.map((note, idx) => (
                              <li key={idx}>{note}</li>
                            ))}
                          </ul>
                        )}

                        {showMolden && (
                          <pre
                            data-lenis-prevent
                            className="p-4 bg-[#1d1d1f] dark:bg-[#141416] text-[#f5f5f7] rounded-2xl text-[11px] font-mono overflow-x-auto max-h-56"
                          >
                            {calculation.molden_preview}
                          </pre>
                        )}
                      </>
                    )}
                  </motion.div>
                )}
              </div>
            </div>

            {/* Right Agentic Web Console (Liquid Glass Card) */}
            <div className="lg:col-span-4 glass-card p-5">
              <AgentRuntimePanel
                selected={{
                  molecule: activeMoleculeForViewer,
                  method,
                  basis,
                  charge,
                  spin: parsedSpin,
                  xyz: systemMode === 'xyz' ? xyzText : undefined,
                }}
                latestCalculation={calculation}
                benchmark={benchmark}
                onCalculationResult={(res) => {
                  const lowerId = res.molecule.toLowerCase();
                  if (Object.prototype.hasOwnProperty.call(MOLECULES, lowerId)) {
                    setSystemMode('presets');
                    setMolecule(lowerId);
                  } else if (res.atoms && res.atoms.length > 1) {
                    setSystemMode('xyz');
                    setXyzName(res.name || res.molecule);
                    setXyzText(
                      res.atoms
                        .map(
                          (a) =>
                            `${a.element.padEnd(2)} ${a.coordsAng[0].toFixed(6).padStart(11)} ${a.coordsAng[1].toFixed(6).padStart(11)} ${a.coordsAng[2].toFixed(6).padStart(11)}`
                        )
                        .join('\n')
                    );
                    setMolecule(res.molecule);
                  } else {
                    setSystemMode('elements');
                    setElementQuery(res.molecule);
                    setMolecule(res.molecule);
                  }
                  setMethod(res.method);
                  setBasis(res.basis);
                  setCharge(res.charge ?? 0);
                  setSpinMode(res.spin !== undefined ? String(res.spin) : 'auto');
                  setCalculation(res);
                }}
                onBenchmarkResult={(bench) => {
                  setBenchmark(bench);
                }}
              />
            </div>
          </section>

          {/* Dedicated Full-Width Tab Views (Benchmarks | Pipeline | Protocol) */}
          {workspaceTab === 'benchmarks' && (
            <motion.div
              key="tab-benchmarks"
              initial={{ opacity: 0.92, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-8"
            >
              <BenchmarkTable
                benchmark={benchmark}
                running={benchLoading}
                onRunBenchmark={runFullBenchmark}
                onSelectRow={handleSelectRow}
              />
              <BenchmarkCharts results={benchmark?.results ?? []} />
            </motion.div>
          )}

          {workspaceTab === 'pipeline' && (
            <motion.div
              key="tab-pipeline"
              initial={{ opacity: 0.92, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            >
              <PipelineShowcase calculation={calculation} />
            </motion.div>
          )}

          {workspaceTab === 'protocol' && (
            <motion.div
              key="tab-protocol"
              initial={{ opacity: 0.92, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            >
              <SpecConformancePanel />
            </motion.div>
          )}
        </main>

        <footer className="border-t border-black/[0.06] dark:border-white/[0.08] mt-10">
          <div className="max-w-[1440px] mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#5f6368] dark:text-[#98989d]">
            <span>सूक्ष्म · Sūkṣma · Open Agentic Web Node</span>
            <div className="flex items-center gap-5">
              <a href="/agent-manifest.json" className="hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7]">
                agent-manifest.json
              </a>
              <a
                href="/quantum_chem.network.json"
                className="hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7]"
              >
                quantum_chem.network.json
              </a>
              <a href="/api/capabilities" className="hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7]">
                /api/capabilities
              </a>
            </div>
          </div>
        </footer>

        <PeriodicTableModal
          open={periodicOpen}
          selectedSymbol={systemMode === 'elements' ? elementQuery : undefined}
          onClose={() => setPeriodicOpen(false)}
          onSelectTarget={handleSelectFromPeriodicTable}
        />
      </div>
    </MotionConfig>
  );
}
