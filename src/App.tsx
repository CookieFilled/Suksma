import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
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
  Atom,
  BarChart3,
  GitBranch,
  ShieldCheck,
  Search,
  PanelLeft,
  PanelBottom,
  PanelRight,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  ArrowUpRight,
  Code2,
  Home,
  Link2,
} from 'lucide-react';
import {
  BENCHMARK_MOLECULES,
  MOLECULES,
  SUPPORTED_METHODS,
  SUPPORTED_MOLECULES,
} from './quantum/constants';
import { MoleculeViewer } from './components/MoleculeViewer';
import { BenchmarkCharts, OrbitalAndScfCharts } from './components/OrbitalAndScfCharts';
import { AgentRuntimePanel, type WorkbenchUiViewPatch, type WorkbenchUiViewResult } from './components/AgentRuntimePanel';
import { AmbientFieldCanvas } from './components/AmbientFieldCanvas';
import { CursorTrailCanvas } from './components/CursorTrailCanvas';
import { BrandMark } from './components/BrandMark';
import { Magnetic } from './components/Magnetic';
import { ReceiptBadgeCard } from './components/ReceiptBadgeCard';
import { AiClaimVerifierModal } from './components/AiClaimVerifierModal';
import { KanaMascot } from './components/KanaMascot';
import { KanaChatDrawer } from './components/KanaChatDrawer';
import { KanaHighlightOverlay, type KanaHighlightState } from './components/KanaHighlightOverlay';
import { WorkbenchTour, type TourStepId } from './components/WorkbenchTour';
import type { UiGuideAction } from './utils/kanaBridge';
import {
  GITHUB_REPO_URL,
  LandingHero,
  LandingNavbar,
  LandingStoryBelow,
} from './components/LandingSections';
import { useMotionEngine } from './motion/SmoothScrollProvider';
import { formatPointGroup } from './utils/chemistryFormat';
import { loadByoCompute, requestByoComputeBenchmark, requestByoComputeCalculation } from './utils/byoCompute';
import { buildPermalinkSearch, parsePermalinkParams } from './utils/permalinks';
import { downloadMoleculeCsv, downloadMoleculePdfSmart } from './utils/reportExport';

const LazyBenchmarkTable = lazy(() =>
  import('./components/BenchmarkTable').then((m) => ({ default: m.BenchmarkTable }))
);
const LazySpecConformancePanel = lazy(() =>
  import('./components/SpecConformancePanel').then((m) => ({ default: m.SpecConformancePanel }))
);
const LazyPeriodicTableModal = lazy(() =>
  import('./components/PeriodicTableModal').then((m) => ({ default: m.PeriodicTableModal }))
);
const LazyPipelineShowcase = lazy(() =>
  import('./components/PipelineShowcase').then((m) => ({ default: m.PipelineShowcase }))
);

const ChunkFallback: React.FC<{ label: string }> = ({ label }) => (
  <div className="p-6 text-xs font-mono text-[#64748b] dark:text-[#94a3b8]">
    Loading {label}…
  </div>
);
import type { MoleculeRenderMode } from './utils/molecule3d';
import type {
  BenchmarkResponse,
  CalculationOutput,
  CalculationRequest,
  MoleculeId,
  PresetMoleculeId,
  SolverBasisId,
  SolverMethodId,
} from './types/quantum';

type AppRoute = 'landing' | 'workbench';
type WorkspaceTab = 'workbench' | 'benchmarks' | 'pipeline' | 'protocol';
type SystemMode = 'presets' | 'elements' | 'xyz';
type InspectorTab = 'orbitals' | 'scf' | 'dos' | 'charges' | 'wavefunction';

const WORKSPACE_TABS: Array<{ id: WorkspaceTab; label: string; fileTag: string; dotColor: string }> = [
  { id: 'workbench', label: 'Workbench', fileTag: 'viewport.3d', dotColor: '#3794ff' },
  { id: 'benchmarks', label: 'Benchmarks', fileTag: 'suite_5x2.csv', dotColor: '#4ec9b0' },
  { id: 'pipeline', label: 'Pipeline', fileTag: 'scf.trace', dotColor: '#dcdcaa' },
  { id: 'protocol', label: 'Protocol', fileTag: 'manifest.json', dotColor: '#c586c0' },
];

const INSPECTOR_TABS: Array<{ id: InspectorTab; label: string }> = [
  { id: 'orbitals', label: 'Orbitals' },
  { id: 'scf', label: 'SCF Curve' },
  { id: 'dos', label: 'DOS' },
  { id: 'charges', label: 'Charges' },
  { id: 'wavefunction', label: 'Wavefunction' },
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
    return true;
  });

  const [route, setRoute] = useState<AppRoute>(() => {
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/workbench')) {
      return 'workbench';
    }
    return 'landing';
  });
  const isLanding = route === 'landing';
  const isWorkbench = route === 'workbench';

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('workbench');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('orbitals');
  const [leftSidebarOpen, setLeftSidebarOpen] = useState<boolean>(true);
  const [bottomPanelOpen, setBottomPanelOpen] = useState<boolean>(true);
  const [rightSidebarOpen, setRightSidebarOpen] = useState<boolean>(true);
  const [leftPanelWidth, setLeftPanelWidth] = useState<number>(272);
  const [rightPanelWidth, setRightPanelWidth] = useState<number>(380);
  const [bottomPanelRatio, setBottomPanelRatio] = useState<number>(0.42);
  const [claimVerifierOpen, setClaimVerifierOpen] = useState<boolean>(false);
  const [tourReplayTick, setTourReplayTick] = useState<number>(0);
  const [tourVisible, setTourVisible] = useState<boolean>(false);
  const [sutraIntroActive, setSutraIntroActive] = useState<boolean>(false);
  const [kanaChatOpen, setKanaChatOpen] = useState<boolean>(false);
  const [kanaHighlight, setKanaHighlight] = useState<KanaHighlightState | null>(null);
  const [activeSplitter, setActiveSplitter] = useState<'left' | 'right' | 'bottom' | null>(null);
  const [secSystemOpen, setSecSystemOpen] = useState<boolean>(true);
  const [secChargeOpen, setSecChargeOpen] = useState<boolean>(true);
  const [secTheoryOpen, setSecTheoryOpen] = useState<boolean>(true);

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
  const calculationRef = useRef<CalculationOutput | null>(null);
  calculationRef.current = calculation;
  const [viewerRenderMode, setViewerRenderMode] = useState<MoleculeRenderMode>('ball-stick');
  const [viewerEngine, setViewerEngine] = useState<'3d' | 'svg'>('3d');
  const [calcLoading, setCalcLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const captureSnapshotRef = useRef<(() => { pngDataUrl: string | null; renderMode: MoleculeRenderMode; viewEngine: '3d' | 'svg' }) | null>(null);
  const [calcError, setCalcError] = useState<string | null>(null);

  const [benchmark, setBenchmark] = useState<BenchmarkResponse | null>(null);
  const [benchLoading, setBenchLoading] = useState(false);
  const [showMolden, setShowMolden] = useState(false);

  const { scrollTo, refreshScroll } = useMotionEngine();
  const pageRef = useRef<HTMLDivElement | null>(null);
  const workspaceRowRef = useRef<HTMLDivElement | null>(null);
  const middleSplitRef = useRef<HTMLDivElement | null>(null);
  const resizeCleanupRef = useRef<(() => void) | null>(null);
  const calcAbortRef = useRef<AbortController | null>(null);
  const calcSeqRef = useRef<number>(0);
  const pubchemAbortRef = useRef<AbortController | null>(null);
  const pubchemSeqRef = useRef<number>(0);
  const benchAbortRef = useRef<AbortController | null>(null);
  const benchSeqRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      resizeCleanupRef.current?.();
      calcAbortRef.current?.abort();
      pubchemAbortRef.current?.abort();
      benchAbortRef.current?.abort();
    };
  }, []);

  const beginResize = (kind: 'left' | 'right' | 'bottom', e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    resizeCleanupRef.current?.();

    const startX = e.clientX;
    const startY = e.clientY;
    const startLeft = leftPanelWidth;
    const startRight = rightPanelWidth;
    const startBottom = bottomPanelRatio;
    const cls = kind === 'bottom' ? 'is-resizing-row' : 'is-resizing-col';

    setActiveSplitter(kind);
    document.body.classList.add(cls);

    const onMove = (ev: PointerEvent) => {
      const rowRect = workspaceRowRef.current?.getBoundingClientRect();
      if (kind === 'left') {
        const navW = 48;
        const maxLeft = rowRect
          ? Math.min(460, rowRect.width - navW - (rightSidebarOpen ? rightPanelWidth : 0) - 340)
          : 460;
        const nextW = Math.max(210, Math.min(Math.max(210, maxLeft), startLeft + (ev.clientX - startX)));
        setLeftPanelWidth(Math.round(nextW));
      } else if (kind === 'right') {
        const navW = 48;
        const maxRight = rowRect
          ? Math.min(
              560,
              rowRect.width - navW - (leftSidebarOpen && workspaceTab === 'workbench' ? leftPanelWidth : 0) - 340
            )
          : 560;
        const nextW = Math.max(290, Math.min(Math.max(290, maxRight), startRight - (ev.clientX - startX)));
        setRightPanelWidth(Math.round(nextW));
      } else {
        const midRect = middleSplitRef.current?.getBoundingClientRect();
        if (!midRect || midRect.height <= 0) return;
        const deltaRatio = (ev.clientY - startY) / midRect.height;
        const nextRatio = Math.max(0.24, Math.min(0.72, startBottom - deltaRatio));
        setBottomPanelRatio(Number(nextRatio.toFixed(4)));
      }
    };

    const stop = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      document.body.classList.remove('is-resizing-col', 'is-resizing-row');
      setActiveSplitter(null);
      resizeCleanupRef.current = null;
    };

    resizeCleanupRef.current = stop;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };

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

  const handlePrepareTourStep = useCallback((step: TourStepId) => {
    setWorkspaceTab('workbench');
    setSutraIntroActive(step === 'sutra');
    if (step === 'systems') setLeftSidebarOpen(true);
    if (step === 'analysis') setBottomPanelOpen(true);
    if (step === 'sutra') setRightSidebarOpen(true);
  }, []);

  const handleClearKanaHighlight = useCallback(() => {
    setKanaHighlight(null);
  }, []);

  // Strictly scoped to /workbench: Kaṇa can switch tabs/inspectors/system modes and
  // highlight controls, but NEVER leave /workbench or click compute/export actions.
  const handleKanaUiGuide = useCallback((action: UiGuideAction) => {
    if (action.tab) {
      setWorkspaceTab(action.tab);
      if (action.tab === 'workbench') {
        scrollTo(0, { offset: 0 });
      }
    }
    if (action.inspector) {
      setWorkspaceTab('workbench');
      setBottomPanelOpen(true);
      setInspectorTab(action.inspector);
    }
    if (action.systemMode) {
      setWorkspaceTab('workbench');
      setLeftSidebarOpen(true);
      setSystemMode(action.systemMode);
    }
    if (action.periodicTable !== undefined) {
      setPeriodicOpen(action.periodicTable);
    }
    if (action.highlight) {
      if (
        action.highlight === 'run-calculation' ||
        action.highlight === 'run-benchmark' ||
        action.highlight === 'systems-panel'
      ) {
        setWorkspaceTab('workbench');
        setLeftSidebarOpen(true);
      } else if (action.highlight === 'byok-settings' || action.highlight === 'sutra-panel') {
        setRightSidebarOpen(true);
      } else if (
        action.highlight === 'report-pdf' ||
        action.highlight === 'csv-export' ||
        action.highlight === 'permalink'
      ) {
        setWorkspaceTab('workbench');
      }
      setKanaHighlight({
        target: action.highlight,
        label: action.label,
        nonce: Date.now(),
      });
    }
  }, [scrollTo]);

  const parsedSpin = spinMode === 'auto' ? undefined : Number(spinMode);

  const runCalculation = async (override?: Partial<CalculationRequest>) => {
    calcAbortRef.current?.abort();
    const controller = new AbortController();
    calcAbortRef.current = controller;
    const reqId = ++calcSeqRef.current;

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
        override && 'xyz' in override
          ? override.xyz
          : systemMode === 'xyz'
          ? xyzText
          : undefined,
      charge: override && 'charge' in override && override.charge !== undefined ? override.charge : charge,
      spin: override && 'spin' in override ? override.spin : parsedSpin,
      method: override?.method ?? method,
      basis: override?.basis ?? basis,
    };

    try {
      const byo = loadByoCompute();
      if (byo?.enabled) {
        const directRes = await requestByoComputeCalculation(byo, payload, controller.signal);
        if (reqId !== calcSeqRef.current) return;
        setCalculation(directRes);
        return;
      }

      const resp = await fetch('/api/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const parsed = await readApiPayload(resp);
      if (reqId !== calcSeqRef.current) return;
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
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (reqId !== calcSeqRef.current) return;
      const baseMsg = err instanceof Error ? err.message : String(err);
      const byoActive = Boolean(loadByoCompute()?.enabled);
      setCalcError(
        byoActive
          ? `${baseMsg} (BYO-Compute active — verify your PySCF server/token or click "Use Oracle" in Settings.)`
          : baseMsg
      );
    } finally {
      if (reqId === calcSeqRef.current) {
        setCalcLoading(false);
      }
    }
  };

  const runFullBenchmark = async () => {
    benchAbortRef.current?.abort();
    const controller = new AbortController();
    benchAbortRef.current = controller;
    const reqId = ++benchSeqRef.current;

    setBenchLoading(true);
    setCalcError(null);
    try {
      const byo = loadByoCompute();
      if (byo?.enabled) {
        const directBench = await requestByoComputeBenchmark(
          byo,
          BENCHMARK_MOLECULES,
          [
            { type: 'HF', basis: 'sto-3g' },
            { type: 'B3LYP', basis: '6-31g*' },
          ],
          controller.signal
        );
        if (reqId !== benchSeqRef.current) return;
        setBenchmark(directBench);
        setWorkspaceTab('benchmarks');
        return;
      }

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
        signal: controller.signal,
      });
      const parsed = await readApiPayload(resp);
      if (reqId !== benchSeqRef.current) return;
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
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (reqId !== benchSeqRef.current) return;
      const baseMsg = err instanceof Error ? err.message : String(err);
      const byoActive = Boolean(loadByoCompute()?.enabled);
      setCalcError(
        byoActive
          ? `${baseMsg} (BYO-Compute active — verify your PySCF server/token or click "Use Oracle" in Settings.)`
          : baseMsg
      );
    } finally {
      if (reqId === benchSeqRef.current) {
        setBenchLoading(false);
      }
    }
  };

  const lookupPubchemGeometry = async () => {
    const q = pubchemQuery.trim();
    if (!q) return;
    pubchemAbortRef.current?.abort();
    const controller = new AbortController();
    pubchemAbortRef.current = controller;
    const reqId = ++pubchemSeqRef.current;

    setPubchemLoading(true);
    setPubchemNote(null);
    setCalcError(null);
    try {
      const resp = await fetch(`/api/resolve-molecule?name=${encodeURIComponent(q)}`, {
        signal: controller.signal,
      });
      const parsed = await readApiPayload(resp);
      if (reqId !== pubchemSeqRef.current) return;
      if (!resp.ok || !parsed.data) {
        setCalcError(
          parsed.data?.detail || parsed.data?.error || parsed.textError || `HTTP ${resp.status}`
        );
        return;
      }
      const mol = parsed.data;
      const nextCharge = typeof mol.charge === 'number' ? mol.charge : 0;
      setSystemMode('xyz');
      setXyzName(q);
      setXyzText(mol.xyz);
      setCharge(nextCharge);
      setSpinMode('auto');
      setPubchemNote(
        `Loaded ${mol.formula}${mol.cid ? ` · PubChem CID ${mol.cid}` : ''} (${mol.atom_count} atoms)`
      );
      await runCalculation({
        molecule: q,
        xyz: mol.xyz,
        charge: nextCharge,
        spin: undefined,
        method,
        basis,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (reqId !== pubchemSeqRef.current) return;
      setCalcError(err instanceof Error ? err.message : String(err));
    } finally {
      if (reqId === pubchemSeqRef.current) {
        setPubchemLoading(false);
      }
    }
  };

  useEffect(() => {
    let active = true;
    const pl = typeof window !== 'undefined' ? parsePermalinkParams(window.location.search) : {};
    const initMethod: SolverMethodId = pl.method ?? 'HF';
    const initBasis: SolverBasisId = pl.basis ?? 'sto-3g';
    const initTarget = pl.molecule ?? 'water';

    if (pl.workspaceTab) setWorkspaceTab(pl.workspaceTab);
    if (pl.inspectorTab) setInspectorTab(pl.inspectorTab);
    if (pl.renderMode) setViewerRenderMode(pl.renderMode);
    if (pl.viewEngine) setViewerEngine(pl.viewEngine);
    setMethod(initMethod);
    setBasis(initBasis);

    const runInitialTarget = async () => {
      const lower = initTarget.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(MOLECULES, lower)) {
        setSystemMode('presets');
        setMolecule(lower);
        await runCalculation({ molecule: lower, method: initMethod, basis: initBasis, charge: 0 });
        return;
      }
      if (/^[A-Z][a-z]?$/.test(initTarget)) {
        setSystemMode('elements');
        setElementQuery(initTarget);
        setMolecule(initTarget);
        await runCalculation({ molecule: initTarget, method: initMethod, basis: initBasis, charge: 0 });
        return;
      }
      // Named PubChem 3D compound in permalink (e.g. ?m=glycine)
      try {
        const res = await fetch(`/api/resolve-molecule?name=${encodeURIComponent(initTarget)}`);
        if (!active) return;
        if (res.ok) {
          const mol = await res.json();
          const q = typeof mol.charge === 'number' ? mol.charge : 0;
          setSystemMode('xyz');
          setXyzName(initTarget);
          setXyzText(mol.xyz);
          setCharge(q);
          setPubchemQuery(initTarget);
          setMolecule(initTarget);
          await runCalculation({ molecule: initTarget, xyz: mol.xyz, charge: q, method: initMethod, basis: initBasis });
          return;
        }
      } catch {
        /* fall back to water if permalink lookup fails */
      }
      if (active) {
        await runCalculation({ molecule: 'water', method: 'HF', basis: 'sto-3g', charge: 0 });
      }
    };

    void runInitialTarget();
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
    if (!isWorkbench || typeof window === 'undefined') return;
    const targetMol =
      systemMode === 'presets'
        ? molecule
        : systemMode === 'elements'
          ? elementQuery.trim()
          : xyzName.trim();
    if (!targetMol) return;
    const nextSearch = buildPermalinkSearch({
      molecule: targetMol,
      method,
      basis,
      workspaceTab,
      inspectorTab,
      renderMode: viewerRenderMode,
      viewEngine: viewerEngine,
    });
    if (window.location.search !== nextSearch) {
      try {
        window.history.replaceState(null, '', `${window.location.pathname}${nextSearch}${window.location.hash}`);
      } catch {
        /* ignore history restrictions */
      }
    }
  }, [isWorkbench, systemMode, molecule, elementQuery, xyzName, method, basis, workspaceTab, inspectorTab, viewerRenderMode, viewerEngine]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(window.location.pathname.startsWith('/workbench') ? 'workbench' : 'landing');
      window.requestAnimationFrame(() => {
        refreshScroll();
        window.dispatchEvent(new Event('resize'));
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [refreshScroll]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => refreshScroll());
    return () => window.cancelAnimationFrame(id);
  }, [route, workspaceTab, inspectorTab, benchmark, showMolden, systemMode, calcError, calculation?.molecule, refreshScroll]);

  const navigateTo = (nextRoute: AppRoute, targetTab?: WorkspaceTab) => {
    if (targetTab) setWorkspaceTab(targetTab);
    if (typeof window !== 'undefined') {
      const targetPath = nextRoute === 'workbench' ? '/workbench' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
    setRoute(nextRoute);
    scrollTo(0, { immediate: true });
    window.requestAnimationFrame(() => {
      refreshScroll();
      window.dispatchEvent(new Event('resize'));
    });
  };

  const scrollToLandingSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      scrollTo(el, { offset: -64 });
    }
  };

  const runQuickPlaygroundMolecule = async (preset: 'water' | 'benzene' | 'glycine' | 'Au') => {
    if (preset === 'water') {
      setSystemMode('presets');
      setMolecule('water');
      setCharge(0);
      setSpinMode('auto');
      setMethod('HF');
      setBasis('sto-3g');
      await runCalculation({ molecule: 'water', xyz: undefined, charge: 0, spin: undefined, method: 'HF', basis: 'sto-3g' });
      return;
    }
    if (preset === 'benzene') {
      const m: SolverMethodId = availableMethods.includes('B3LYP') ? 'B3LYP' : 'HF';
      const b: SolverBasisId = availableBases.includes('6-31g*') ? '6-31g*' : 'sto-3g';
      setSystemMode('presets');
      setMolecule('benzene');
      setCharge(0);
      setSpinMode('auto');
      setMethod(m);
      setBasis(b);
      await runCalculation({ molecule: 'benzene', xyz: undefined, charge: 0, spin: undefined, method: m, basis: b });
      return;
    }
    if (preset === 'Au') {
      const m: SolverMethodId = availableMethods.includes('B3LYP') ? 'B3LYP' : 'HF';
      const b: SolverBasisId = availableBases.includes('def2-svp') ? 'def2-svp' : 'sto-3g';
      setSystemMode('elements');
      setElementQuery('Au');
      setMolecule('Au');
      setCharge(0);
      setSpinMode('auto');
      setMethod(m);
      setBasis(b);
      await runCalculation({ molecule: 'Au', xyz: undefined, charge: 0, spin: undefined, method: m, basis: b });
      return;
    }
    // Glycine via PubChem 3D
    setPubchemQuery('glycine');
    setPubchemLoading(true);
    setCalcError(null);
    try {
      const resp = await fetch('/api/resolve-molecule?name=glycine');
      const parsed = await readApiPayload(resp);
      if (!resp.ok || !parsed.data?.xyz) {
        setCalcError(parsed.data?.detail || parsed.data?.error || 'Could not resolve glycine from PubChem');
        return;
      }
      const m: SolverMethodId = availableMethods.includes('B3LYP') ? 'B3LYP' : 'HF';
      const b: SolverBasisId = availableBases.includes('6-31g*') ? '6-31g*' : 'sto-3g';
      setSystemMode('xyz');
      setXyzName(parsed.data.name || 'glycine');
      setXyzText(parsed.data.xyz);
      setCharge(parsed.data.charge ?? 0);
      setSpinMode('auto');
      setMethod(m);
      setBasis(b);
      setPubchemNote(`PubChem CID ${parsed.data.cid} · ${parsed.data.formula} (${parsed.data.atom_count} atoms)`);
      await runCalculation({
        molecule: parsed.data.name || 'glycine',
        xyz: parsed.data.xyz,
        charge: parsed.data.charge ?? 0,
        spin: undefined,
        method: m,
        basis: b,
      });
    } finally {
      setPubchemLoading(false);
    }
  };

  const switchWorkspaceTab = (tab: WorkspaceTab) => {
    setWorkspaceTab(tab);
    scrollTo(0, { offset: 0 });
  };

  const handleMethodPreset = (m: SolverMethodId, b: SolverBasisId) => {
    setMethod(m);
    setBasis(b);
  };

  const applyCalculationToWorkbench = (res: CalculationOutput) => {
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
    setWorkspaceTab('workbench');
  };

  const handleSelectRow = (row: CalculationOutput) => {
    applyCalculationToWorkbench(row);
    scrollTo(0, { offset: 0 });
  };

  const copyWorkbenchPermalink = () => {
    if (typeof window === 'undefined') return;
    const targetMol =
      systemMode === 'presets'
        ? molecule
        : systemMode === 'elements'
          ? elementQuery.trim()
          : xyzName.trim() || 'water';
    const search = buildPermalinkSearch({
      molecule: targetMol,
      method,
      basis,
      workspaceTab,
      inspectorTab,
      renderMode: viewerRenderMode,
      viewEngine: viewerEngine,
    });
    const shareUrl = `${window.location.origin}/workbench${search}`;
    const showCopied = (msg: string) => {
      setPdfNotice(msg);
      window.setTimeout(() => {
        setPdfNotice((cur) => (cur === msg ? null : cur));
      }, 4000);
    };
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(shareUrl)
        .then(() => showCopied(`Copied permalink: /workbench${search}`))
        .catch(() => showCopied(shareUrl));
    } else {
      showCopied(shareUrl);
    }
  };

  const triggerJudgeDemo = (kind: 'glycine' | 'fail-closed' | 'citeguard') => {
    const input = document.querySelector<HTMLTextAreaElement | HTMLInputElement>(
      '#agent-app #ns-input, #agent-app .ns-input, #agent-app textarea, #agent-app input[type="text"]'
    );
    const sendBtn = document.querySelector<HTMLButtonElement>(
      '#agent-app #ns-send, #agent-app .ns-send, #agent-app button[type="submit"]'
    );
    const prompts: Record<typeof kind, string> = {
      glycine: 'Solve glycine via PubChem 3D at B3LYP/6-31G*',
      'fail-closed': 'Calculate aspirin at CCSD(T)',
      citeguard: 'Ask CiteGuard Desk if there are retraction issues on aspirin DOI 10.1000/test',
    };
    if (input && sendBtn) {
      input.value = prompts[kind];
      input.dispatchEvent(new Event('input', { bubbles: true }));
      sendBtn.click();
    } else if (kind === 'glycine') {
      void runQuickPlaygroundMolecule('glycine');
    }
  };

  const triggerReportPdf = () => {
    const activeCalc = calculationRef.current;
    if (!activeCalc || pdfLoading) return;
    setPdfLoading(true);
    setPdfNotice(null);
    const snap = captureSnapshotRef.current?.() ?? {
      pngDataUrl: null,
      renderMode: viewerRenderMode,
      viewEngine: viewerEngine,
    };
    const svgTip =
      snap.viewEngine === '3d'
        ? ' Tip: switch to SVG mode for crisper vector PDFs; WebGL 3D is best for live viewing.'
        : '';
    void downloadMoleculePdfSmart(activeCalc, snap)
      .then((res) => {
        const msg =
          res.source === 'pyscf-matplotlib'
            ? `PySCF Matplotlib PDF downloaded (${
                res.usedPng ? 'WebGL 3D snapshot' : 'crisp vector projection'
              } + 2D HOMO/LUMO contours).${svgTip}`
            : `Vector backup PDF downloaded (${res.fallbackReason || 'offline backup'}).${svgTip}`;
        setPdfNotice(msg);
        window.setTimeout(() => {
          setPdfNotice((cur) => (cur === msg ? null : cur));
        }, 7000);
      })
      .finally(() => setPdfLoading(false));
  };

  const handleControlUiView = (patch: WorkbenchUiViewPatch): WorkbenchUiViewResult => {
    const applied: Record<string, unknown> = {};
    const validRoutes = new Set(['landing', 'workbench']);
    const validWorkspaceTabs = new Set(['workbench', 'benchmarks', 'pipeline', 'protocol']);
    const validInspectorTabs = new Set(['orbitals', 'scf', 'dos', 'charges', 'wavefunction']);
    const validRenderModes = new Set(['ball-stick', 'space-fill', 'homo', 'lumo']);
    const validViewEngines = new Set(['3d', 'svg']);

    if (patch.route !== undefined) {
      if (!validRoutes.has(patch.route)) {
        return { ok: false, applied, reason: `Unsupported route "${String(patch.route)}".` };
      }
      navigateTo(patch.route);
      applied.route = patch.route;
    }

    if (patch.workspace_tab !== undefined) {
      if (!validWorkspaceTabs.has(patch.workspace_tab)) {
        return { ok: false, applied, reason: `Unsupported workspace_tab "${String(patch.workspace_tab)}".` };
      }
      navigateTo('workbench', patch.workspace_tab);
      applied.workspace_tab = patch.workspace_tab;
    }

    if (patch.inspector_tab !== undefined) {
      if (!validInspectorTabs.has(patch.inspector_tab)) {
        return { ok: false, applied, reason: `Unsupported inspector_tab "${String(patch.inspector_tab)}".` };
      }
      navigateTo('workbench', 'workbench');
      setBottomPanelOpen(true);
      setInspectorTab(patch.inspector_tab);
      applied.inspector_tab = patch.inspector_tab;
    }

    if (patch.render_mode !== undefined) {
      if (!validRenderModes.has(patch.render_mode)) {
        return { ok: false, applied, reason: `Unsupported render_mode "${String(patch.render_mode)}".` };
      }
      const fo = calculationRef.current?.frontier_orbitals;
      if (patch.render_mode === 'homo' && fo !== undefined && fo !== null && !fo.homo) {
        return { ok: false, applied, reason: 'HOMO orbital data is unavailable for the active calculation.' };
      }
      if (patch.render_mode === 'lumo' && fo !== undefined && fo !== null && !fo.lumo) {
        return { ok: false, applied, reason: 'LUMO orbital data is unavailable for the active calculation.' };
      }
      setViewerRenderMode(patch.render_mode);
      applied.render_mode = patch.render_mode;
    }

    if (patch.view_engine !== undefined) {
      if (!validViewEngines.has(patch.view_engine)) {
        return { ok: false, applied, reason: `Unsupported view_engine "${String(patch.view_engine)}".` };
      }
      setViewerEngine(patch.view_engine);
      applied.view_engine = patch.view_engine;
    }

    if (patch.periodic_table !== undefined) {
      if (typeof patch.periodic_table !== 'boolean') {
        return { ok: false, applied, reason: 'periodic_table must be a boolean.' };
      }
      setPeriodicOpen(patch.periodic_table);
      applied.periodic_table = patch.periodic_table;
    }

    if (Object.keys(applied).length === 0) {
      return { ok: false, applied, reason: 'Provide at least one UI view field to change.' };
    }
    return { ok: true, applied };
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
      {isLanding && <AmbientFieldCanvas />}
      <CursorTrailCanvas />
      <div
        ref={pageRef}
        className={
          isWorkbench
            ? 'relative z-10 min-h-screen lg:h-screen lg:overflow-hidden ide-chrome flex flex-col'
            : 'relative z-10 min-h-screen flex flex-col'
        }
      >
        {isLanding && (
          <>
            <LandingNavbar
              darkMode={darkMode}
              engineLabel={calculation?.engine_mode === 'pyscf' ? 'PySCF 2.9.0 Live' : 'Builtin-TS · Live'}
              onToggleTheme={toggleTheme}
              onOpenWorkbench={() => navigateTo('workbench', 'workbench')}
              onScrollToSection={scrollToLandingSection}
            />
            <LandingHero
              onTryLive={() => scrollToLandingSection('playground')}
              onOpenWorkbench={() => navigateTo('workbench', 'workbench')}
            />
          </>
        )}

        {/* Frosted Rainbow VS Code Title Bar & Command Center (Workbench Route) */}
        {isWorkbench && (
        <header className="rainbow-glass-header h-10 px-2.5 flex items-center justify-between gap-3 shrink-0 z-30">
          <div className="flex items-center gap-1.5 min-w-0">
            <Magnetic strength={0.14} maxOffset={4}>
              <BrandMark onClick={() => navigateTo('landing')} />
            </Magnetic>
            <button
              type="button"
              onClick={() => navigateTo('landing')}
              title="Back to story & beginner playground"
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono text-[#5c6370] dark:text-[#cbd5e1] hover:text-[#0f172a] dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Home className="w-3 h-3" aria-hidden="true" />
              Home
            </button>
          </div>

          {/* Center Frosted Quick Open Trigger */}
          <button
            type="button"
            data-kana-target="periodic-table"
            onClick={() => setPeriodicOpen(true)}
            title="Open Periodic Table (118 elements) or search targets"
            className="rainbow-glass-track hidden md:flex items-center justify-between gap-2 w-full max-w-md h-7 px-3 rounded-lg text-[11px] font-mono text-[#5c6370] dark:text-[#d4d7e0] hover:border-[#4285F4]/50 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Search className="w-3 h-3 text-[#4285F4] shrink-0" aria-hidden="true" />
              <span className="truncate">
                {calculation
                  ? `${calculation.name || calculation.molecule} (${calculation.formula}) · ${method}/${basis}`
                  : `${activeMoleculeForViewer} · ${method}/${basis}`}
              </span>
            </span>
            <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.08] text-[#64748b] dark:text-slate-300 shrink-0">
              118 elements
            </span>
          </button>

          {/* Right IDE Panel Controls & Magnetic Actions */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="kana-tour-replay-btn"
              onClick={() => setTourReplayTick((n) => n + 1)}
              title="Replay Kaṇa's workbench tour"
              aria-label="Replay workbench tour with Kaṇa"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono text-[#475569] dark:text-[#cbd5e1] hover:text-[#0f172a] dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer whitespace-nowrap"
            >
              <KanaMascot mood="curious" size={16} />
              <span className="hidden xl:inline">Tour</span>
            </button>
            <button
              type="button"
              onClick={() => setKanaChatOpen((v) => !v)}
              aria-label="Toggle Kaṇa tutor chat"
              aria-pressed={kanaChatOpen}
              title="Ask Kaṇa (tutor chat)"
              className={`lg:hidden inline-flex items-center justify-center p-1 rounded-md border transition-colors cursor-pointer ${
                kanaChatOpen
                  ? 'border-violet-500/50 bg-violet-500/15'
                  : 'border-transparent hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
              }`}
            >
              <KanaMascot mood={kanaChatOpen ? 'happy' : 'invite'} size={18} />
            </button>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              title="View source code on GitHub"
              aria-label="View source code on GitHub"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono text-[#475569] dark:text-[#cbd5e1] hover:text-[#0f172a] dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5 text-[#4285F4]" aria-hidden="true" />
              <span className="hidden xl:inline">GitHub</span>
              <ArrowUpRight className="w-3 h-3 opacity-60 hidden xl:inline" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={() => setLeftSidebarOpen((v) => !v)}
              aria-label="Toggle Primary Side Bar"
              title="Toggle Primary Side Bar"
              aria-pressed={leftSidebarOpen}
              className={`hidden lg:inline-flex p-1.5 rounded-md transition-colors cursor-pointer ${
                leftSidebarOpen
                  ? 'text-[#0f172a] dark:text-[#ffffff] bg-black/[0.07] dark:bg-white/[0.11]'
                  : 'text-[#5c6370] dark:text-[#8b93a6] hover:bg-black/[0.05] dark:hover:bg-white/[0.07]'
              }`}
            >
              <PanelLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setBottomPanelOpen((v) => !v)}
              aria-label={bottomPanelOpen ? 'Minimize bottom analysis window' : 'Restore bottom analysis window'}
              title={bottomPanelOpen ? 'Minimize Analysis Dock' : 'Restore Analysis Dock'}
              aria-pressed={bottomPanelOpen}
              className={`hidden lg:inline-flex p-1.5 rounded-md transition-colors cursor-pointer ${
                bottomPanelOpen
                  ? 'text-[#0f172a] dark:text-[#ffffff] bg-black/[0.07] dark:bg-white/[0.11]'
                  : 'text-[#5c6370] dark:text-[#8b93a6] hover:bg-black/[0.05] dark:hover:bg-white/[0.07]'
              }`}
            >
              <PanelBottom className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setRightSidebarOpen((v) => !v)}
              aria-label="Toggle Sūtra Side Bar"
              title="Toggle Sūtra"
              aria-pressed={rightSidebarOpen}
              className={`inline-flex p-1.5 rounded-md transition-colors cursor-pointer ${
                rightSidebarOpen
                  ? 'text-[#0f172a] dark:text-[#ffffff] bg-black/[0.07] dark:bg-white/[0.11]'
                  : 'text-[#5c6370] dark:text-[#8b93a6] hover:bg-black/[0.05] dark:hover:bg-white/[0.07]'
              }`}
            >
              <PanelRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </header>
        )}

        {/* Shared Persistent Workspace Shell: 2-col Beginner Playground on / and Full VS Code IDE on /workbench */}
        <section
          id="playground"
          aria-label={isLanding ? 'Interactive quantum chemistry playground' : 'Quantum chemistry workbench'}
          className={
            isLanding
              ? 'max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-14 sm:pt-20 pb-20 scroll-mt-20'
              : 'flex-1 min-h-0 flex flex-col'
          }
        >
          {isLanding && (
            <div className="flex flex-wrap items-end justify-between gap-3 mb-3.5 px-0.5">
              <p className="text-sm text-[#475569] dark:text-[#cbd5e1]">
                <strong className="font-display font-semibold text-[#0f172a] dark:text-white">Try it live</strong> — ask Sūtra on the right to solve any molecule and watch the 3D WebGL orbital structure on the left update live.
              </p>
              <button
                type="button"
                onClick={() => navigateTo('workbench', 'workbench')}
                className="qb-interactive inline-flex items-center gap-1.5 text-xs font-mono text-[#005fb8] dark:text-[#7dd3fc] hover:underline cursor-pointer"
              >
                <span>Need full controls? Open Workbench</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

        {/* Main Frosted Glass Body (NEVER remounts AgentRuntimePanel or MoleculeViewer across routes!) */}
        <motion.div
          key="shared-workspace-row"
          ref={workspaceRowRef}
          initial={isLanding ? { opacity: 0, y: 36, scale: 0.975 } : false}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.8, delay: isLanding ? 0.2 : 0, ease: [0.22, 1, 0.36, 1] }}
          className={
            isLanding
              ? 'rounded-2xl border border-black/[0.11] dark:border-white/[0.14] shadow-[0_24px_70px_-22px_rgba(15,23,42,0.35)] overflow-hidden flex flex-col lg:flex-row lg:h-[640px] bg-white/35 dark:bg-[#0d111d]/45 backdrop-blur-xl'
              : 'flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden'
          }
        >
          {/* Far-Left Activity Bar (Workbench only) */}
          <nav
            aria-label="Activity bar"
            className={
              isWorkbench
                ? 'ide-glass-pane hidden lg:flex w-12 shrink-0 flex-col items-center justify-between py-1.5 border-r border-black/[0.08] dark:border-white/[0.09]'
                : 'hidden'
            }
          >
            <div className="flex flex-col items-center w-full">
              {(
                [
                  { id: 'workbench', title: 'Explorer & 3D Workbench', icon: Atom, dot: '#4285F4' },
                  { id: 'benchmarks', title: 'Benchmark Matrix', icon: BarChart3, dot: '#EA4335' },
                  { id: 'pipeline', title: 'Deterministic Solver Pipeline', icon: GitBranch, dot: '#FBBC05' },
                  { id: 'protocol', title: 'Open Agentic Web Conformance', icon: ShieldCheck, dot: '#34A853' },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = workspaceTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.title}
                    aria-label={item.title}
                    onClick={() => {
                      if (item.id === 'workbench' && workspaceTab === 'workbench') {
                        setLeftSidebarOpen((v) => !v);
                      } else {
                        switchWorkspaceTab(item.id);
                      }
                    }}
                    className={`relative w-full h-11 flex items-center justify-center transition-colors cursor-pointer ${
                      active
                        ? 'text-[#0f172a] dark:text-[#ffffff]'
                        : 'text-[#5c6370] dark:text-[#8b93a6] hover:text-[#0f172a] dark:hover:text-[#ffffff]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="activity-bar-indicator"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        style={{ backgroundColor: item.dot }}
                        className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r-full"
                      />
                    )}
                    <Icon className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                );
              })}

              <button
                type="button"
                title="PubChem 3D & Custom XYZ Lookup"
                aria-label="PubChem 3D & Custom XYZ Lookup"
                onClick={() => {
                  switchWorkspaceTab('workbench');
                  setLeftSidebarOpen(true);
                  setSystemMode('xyz');
                }}
                className="w-full h-11 flex items-center justify-center text-[#5c6370] dark:text-[#8b93a6] hover:text-[#0f172a] dark:hover:text-[#ffffff] transition-colors cursor-pointer"
              >
                <Search className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </button>

              <button
                type="button"
                title="Periodic Table (Z=1..118)"
                aria-label="Periodic Table (Z=1..118)"
                onClick={() => setPeriodicOpen(true)}
                className="w-full h-11 flex items-center justify-center text-[#5c6370] dark:text-[#8b93a6] hover:text-[#0f172a] dark:hover:text-[#ffffff] transition-colors cursor-pointer"
              >
                <Grid3X3 className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            {/* Kaṇa Tutor Chat + Dark / Light Theme Toggle at Left Bottom */}
            <div className="flex flex-col items-center gap-2 w-full border-t border-black/[0.08] dark:border-white/[0.09] pt-2 pb-1">
              <button
                type="button"
                data-tour="kana-button"
                data-testid="kana-chat-launcher"
                title="Ask Kaṇa — zero-tool tutor chat (auto-asks Sūtra for math)"
                aria-label="Ask Kaṇa tutor chat"
                aria-pressed={kanaChatOpen}
                onClick={() => setKanaChatOpen((v) => !v)}
                className={`relative w-9 h-9 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                  kanaChatOpen
                    ? 'border-violet-400/70 bg-violet-500/18 shadow-[0_0_16px_rgba(139,92,246,0.45)]'
                    : 'border-black/[0.09] dark:border-white/[0.12] bg-white/60 dark:bg-white/[0.04] hover:border-violet-400/60 hover:bg-violet-500/10'
                }`}
              >
                <KanaMascot mood={kanaChatOpen ? 'happy' : 'invite'} size={28} />
              </button>

              <button
                type="button"
                title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
                aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
                onClick={toggleTheme}
                className="w-8 h-8 rounded-lg border border-black/[0.09] dark:border-white/[0.11] bg-white/60 dark:bg-white/[0.04] hover:border-[#4285F4]/50 hover:bg-white dark:hover:bg-white/[0.09] flex items-center justify-center transition-colors cursor-pointer"
              >
                {darkMode ? (
                  <Sun className="w-4 h-4 text-amber-300" strokeWidth={1.9} aria-hidden="true" />
                ) : (
                  <Moon className="w-4 h-4 text-[#4285F4]" strokeWidth={1.9} aria-hidden="true" />
                )}
              </button>
            </div>
          </nav>

          {/* Left Primary Side Bar (Resizable Frosted Glass Explorer) */}
          <aside
            data-tour="systems"
            data-kana-target="systems-panel"
            aria-label="Quantum systems explorer"
            style={{ '--pane-w': `${leftPanelWidth}px` } as React.CSSProperties}
            className={
              isWorkbench && workspaceTab === 'workbench' && leftSidebarOpen
                ? 'ide-glass-pane ide-resizable-col w-full shrink-0 border-b lg:border-b-0 border-black/[0.08] dark:border-white/[0.09] flex flex-col min-h-0'
                : 'hidden'
            }
          >
            <div className="h-10 px-3 flex items-center justify-between border-b border-black/[0.08] dark:border-white/[0.08] shrink-0">
              <span className="text-[11px] font-semibold tracking-wider uppercase text-[#5c6370] dark:text-[#cbd5e1]">
                Systems
              </span>
              <span className="text-[10px] font-mono text-[#64748b] dark:text-slate-400">
                {SUPPORTED_MOLECULES.length} presets
              </span>
            </div>

            <div
              data-lenis-prevent
              className="flex-1 min-h-0 ide-scroll-pane divide-y divide-black/[0.06] dark:divide-white/[0.07]"
            >
              {/* Accordion 1: System Selection */}
              <div>
                <button
                  type="button"
                  onClick={() => setSecSystemOpen((v) => !v)}
                  className="w-full h-7 px-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#1f2328] dark:text-[#e2e8f0] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] cursor-pointer transition-colors"
                >
                  <ChevronRight
                    className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${secSystemOpen ? 'rotate-90' : ''}`}
                  />
                  Input Geometry
                </button>

                <AnimatePresence initial={false}>
                  {secSystemOpen && (
                    <motion.div
                      key="sec-system"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="px-2.5 pb-3 pt-1 space-y-2.5">
                    <div
                      role="tablist"
                      aria-label="System input mode"
                      className="grid grid-cols-3 p-0.5 rainbow-glass-track rounded-md text-[11px]"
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
                            className={`relative py-1 px-2 rounded-[5px] font-medium transition-colors z-10 cursor-pointer ${
                              active
                                ? 'text-[#0f172a] dark:text-[#ffffff]'
                                : 'text-[#5c6370] dark:text-[#8b93a6] hover:text-[#0f172a] dark:hover:text-[#ffffff]'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="system-mode-pill"
                                transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                                className="absolute inset-0 rounded-[5px] rainbow-glass-pill -z-10"
                              />
                            )}
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>

                    {systemMode === 'presets' && (
                      <div className="space-y-1">
                        {SUPPORTED_MOLECULES.map((id: PresetMoleculeId) => {
                          const meta = MOLECULES[id];
                          const active = molecule === id;
                          const pg = formatPointGroup(meta.pointGroup);
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => {
                                setMolecule(id);
                                setCharge(0);
                                setSpinMode('auto');
                              }}
                              title={meta.keyFeature}
                              className={`relative w-full text-left px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer ${
                                active
                                  ? 'border-[#4285F4]/45 bg-[#4285F4]/[0.1] dark:bg-[#4285F4]/[0.14] text-[#0f172a] dark:text-[#f8fafc] shadow-[inset_2px_0_0_#4285F4]'
                                  : 'border-transparent text-[#1f2328] dark:text-[#cbd5e1] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:border-black/[0.06] dark:hover:border-white/[0.08]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-medium inline-flex items-center gap-2 truncate">
                                  <span
                                    aria-hidden="true"
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                      meta.isSymmetricNonpolar
                                        ? 'bg-emerald-500/75'
                                        : 'bg-sky-500'
                                    }`}
                                  />
                                  <span className="truncate">{meta.name}</span>
                                </span>
                                <span className="inline-flex items-center gap-1.5 shrink-0 font-mono">
                                  <span className="text-[10.5px] text-[#005fb8] dark:text-[#7dd3fc]">
                                    {meta.formula}
                                  </span>
                                  <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.07] text-[#64748b] dark:text-slate-400 leading-none">
                                    {pg}
                                  </span>
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {systemMode === 'elements' && (
                      <div className="space-y-2.5">
                        <button
                          type="button"
                          onClick={() => setPeriodicOpen(true)}
                          className="ide-btn-secondary w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Grid3X3 className="w-3.5 h-3.5 text-[#005fb8] dark:text-[#3794ff]" aria-hidden="true" />
                            Open Periodic Table
                          </span>
                          <span className="font-mono text-[10px] text-[#616670] dark:text-[#858585]">
                            118
                          </span>
                        </button>

                        <div>
                          <label
                            htmlFor="element-symbol-input"
                            className="block text-[11px] text-[#616670] dark:text-[#858585] mb-1"
                          >
                            Symbol, Name, or Dimer/Hydride
                          </label>
                          <input
                            id="element-symbol-input"
                            type="text"
                            value={elementQuery}
                            onChange={(e) => setElementQuery(e.target.value)}
                            placeholder="Fe, Au, Og, N2, HCl"
                            className="ide-input w-full px-2.5 py-1 text-xs font-mono"
                          />
                        </div>

                        <div className="flex flex-wrap gap-1">
                          {QUICK_ELEMENTS.map((sym) => (
                            <button
                              key={sym}
                              type="button"
                              onClick={() => setElementQuery(sym)}
                              className={`px-2 py-0.5 text-[11px] font-mono rounded-[3px] border transition-colors cursor-pointer ${
                                elementQuery.trim().toLowerCase() === sym.toLowerCase()
                                  ? 'bg-[#005fb8] dark:bg-[#0078d4] border-transparent text-white'
                                  : 'bg-[#ffffff] dark:bg-[#252526] border-[#cecece] dark:border-[#3c3c3c] text-[#616670] dark:text-[#cccccc] hover:bg-[#e8e8e8] dark:hover:bg-[#2a2d2e]'
                              }`}
                            >
                              {sym}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {systemMode === 'xyz' && (
                      <div className="space-y-2.5">
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void lookupPubchemGeometry();
                          }}
                          className="space-y-1.5"
                        >
                          <label
                            htmlFor="pubchem-lookup-input"
                            className="block text-[11px] text-[#616670] dark:text-[#858585]"
                          >
                            PubChem 3D Lookup (max 25 atoms)
                          </label>
                          <div className="flex gap-1">
                            <input
                              id="pubchem-lookup-input"
                              type="text"
                              value={pubchemQuery}
                              onChange={(e) => setPubchemQuery(e.target.value)}
                              placeholder="glycine, aspirin..."
                              className="ide-input flex-1 min-w-0 px-2 py-1 text-xs font-mono"
                            />
                            <button
                              type="submit"
                              disabled={pubchemLoading || calcLoading}
                              className="ide-btn-primary px-2.5 py-1 text-[11px] font-medium disabled:opacity-50 whitespace-nowrap cursor-pointer"
                            >
                              {pubchemLoading ? '...' : 'Fetch'}
                            </button>
                          </div>
                          {pubchemNote && (
                            <p className="text-[11px] font-mono text-emerald-700 dark:text-[#4ec9b0]">
                              {pubchemNote}
                            </p>
                          )}
                        </form>

                        <div className="flex flex-wrap gap-1">
                          {XYZ_TEMPLATES.map((tpl) => (
                            <button
                              key={tpl.name}
                              type="button"
                              onClick={() => {
                                setXyzName(tpl.name);
                                setXyzText(tpl.xyz);
                                setPubchemNote(null);
                              }}
                              className="px-2 py-0.5 text-[11px] font-mono rounded-[3px] border border-[#cecece] dark:border-[#3c3c3c] bg-[#ffffff] dark:bg-[#252526] text-[#1f2328] dark:text-[#cccccc] hover:bg-[#e8e8e8] dark:hover:bg-[#2a2d2e] cursor-pointer"
                            >
                              {tpl.name}
                            </button>
                          ))}
                        </div>

                        <div>
                          <label
                            htmlFor="xyz-coords-input"
                            className="block text-[11px] text-[#616670] dark:text-[#858585] mb-1"
                          >
                            Cartesian XYZ (Angstrom)
                          </label>
                          <textarea
                            id="xyz-coords-input"
                            rows={4}
                            value={xyzText}
                            onChange={(e) => setXyzText(e.target.value)}
                            className="ide-input w-full px-2 py-1.5 text-[11px] font-mono leading-relaxed"
                          />
                        </div>
                      </div>
                    )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Accordion 2: Charge & Multiplicity */}
              <div>
                <button
                  type="button"
                  onClick={() => setSecChargeOpen((v) => !v)}
                  className="w-full h-7 px-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#1f2328] dark:text-[#cccccc] hover:bg-[#e8e8e8] dark:hover:bg-[#2a2d2e] cursor-pointer transition-colors"
                >
                  <ChevronRight
                    className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${secChargeOpen ? 'rotate-90' : ''}`}
                  />
                  Charge &amp; Spin
                </button>
                <AnimatePresence initial={false}>
                  {secChargeOpen && (
                    <motion.div
                      key="sec-charge"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="px-2.5 pb-3 pt-1 grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="charge-select"
                        className="block text-[11px] text-[#616670] dark:text-[#858585] mb-1"
                      >
                        Charge
                      </label>
                      <select
                        id="charge-select"
                        value={charge}
                        onChange={(e) => setCharge(Number(e.target.value))}
                        className="ide-input w-full px-2 py-1 text-xs font-mono"
                      >
                        {Array.from({ length: 13 }, (_, idx) => idx - 6).map((q) => (
                          <option key={q} value={q}>
                            {q > 0 ? `+${q}` : q}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="spin-select"
                        className="block text-[11px] text-[#616670] dark:text-[#858585] mb-1"
                      >
                        Spin (2S)
                      </label>
                      <select
                        id="spin-select"
                        value={spinMode}
                        onChange={(e) => setSpinMode(e.target.value)}
                        className="ide-input w-full px-2 py-1 text-xs font-mono"
                      >
                        <option value="auto">Auto</option>
                        {[
                          [0, 'Singlet'],
                          [1, 'Doublet'],
                          [2, 'Triplet'],
                          [3, 'Quartet'],
                          [4, 'Quintet'],
                          [5, 'Sextet'],
                          [6, 'Septet'],
                          [7, 'Octet'],
                          [8, 'Nonet'],
                          [9, 'Decet'],
                          [10, 'Undecet'],
                          [11, 'Duodecet'],
                          [12, 'Tredecet'],
                        ].map(([val, label]) => (
                          <option key={val} value={String(val)}>
                            {val} ({label})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Accordion 3: Theory & Basis */}
              <div>
                <button
                  type="button"
                  onClick={() => setSecTheoryOpen((v) => !v)}
                  className="w-full h-7 px-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#1f2328] dark:text-[#cccccc] hover:bg-[#e8e8e8] dark:hover:bg-[#2a2d2e] cursor-pointer transition-colors"
                >
                  <ChevronRight
                    className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${secTheoryOpen ? 'rotate-90' : ''}`}
                  />
                  Theory &amp; Basis
                </button>
                <AnimatePresence initial={false}>
                  {secTheoryOpen && (
                    <motion.div
                      key="sec-theory"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="px-2.5 pb-3 pt-1 space-y-2.5">
                    <div className="space-y-1">
                      {SUPPORTED_METHODS.map((m) => {
                        const active = method === m.type && basis === m.basis;
                        return (
                          <button
                            key={m.label}
                            type="button"
                            onClick={() => handleMethodPreset(m.type, m.basis)}
                            title={m.description}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                              active
                                ? 'border-[#4285F4]/45 bg-[#4285F4]/[0.1] dark:bg-[#4285F4]/[0.14] text-[#0f172a] dark:text-[#f8fafc] shadow-[inset_2px_0_0_#4285F4]'
                                : 'border-transparent text-[#1f2328] dark:text-[#cbd5e1] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                            }`}
                          >
                            <span className="text-[11.5px] font-mono font-semibold truncate">{m.label}</span>
                            <span className="text-[9.5px] font-mono text-[#64748b] dark:text-slate-400 truncate max-w-[110px]">
                              {m.type === 'B3LYP' ? 'DFT' : 'HF'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label
                          htmlFor="method-select"
                          className="block text-[11px] text-[#616670] dark:text-[#858585] mb-1"
                        >
                          Method
                        </label>
                        <select
                          id="method-select"
                          value={method}
                          onChange={(e) => setMethod(e.target.value as SolverMethodId)}
                          className="ide-input w-full px-2 py-1 text-xs font-mono"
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
                          className="block text-[11px] text-[#616670] dark:text-[#858585] mb-1"
                        >
                          Basis Set
                        </label>
                        <select
                          id="basis-select"
                          value={basis}
                          onChange={(e) => setBasis(e.target.value as SolverBasisId)}
                          className="ide-input w-full px-2 py-1 text-xs font-mono"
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
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Sticky Frosted Execution Footer */}
            <div className="p-2.5 border-t border-black/[0.08] dark:border-white/[0.09] space-y-1.5 shrink-0">
              <Magnetic className="block w-full" strength={0.12} maxOffset={4} disabled={calcLoading}>
                <button
                  type="button"
                  data-kana-target="run-calculation"
                  onClick={() => runCalculation()}
                  disabled={calcLoading}
                  className="qb-interactive rainbow-cta-btn w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium disabled:opacity-50 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  {calcLoading ? 'Solving SCF Equations...' : 'Run Calculation'}
                </button>
              </Magnetic>
              <Magnetic className="block w-full" strength={0.1} maxOffset={3} disabled={benchLoading}>
                <button
                  type="button"
                  data-kana-target="run-benchmark"
                  onClick={runFullBenchmark}
                  disabled={benchLoading}
                  className="qb-interactive rainbow-glass-track w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md disabled:opacity-50 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-[#34A853]" aria-hidden="true" />
                  {benchLoading ? 'Benchmarking...' : 'Run Benchmark'}
                </button>
              </Magnetic>
            </div>
          </aside>

          {/* Resizable Splitter: Left Explorer <-> Middle Workspace */}
          {isWorkbench && workspaceTab === 'workbench' && leftSidebarOpen && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize left explorer panel"
              aria-valuenow={leftPanelWidth}
              aria-valuemin={210}
              aria-valuemax={460}
              data-testid="splitter-left"
              data-dragging={activeSplitter === 'left'}
              tabIndex={0}
              title="Drag to resize Explorer (double-click to reset)"
              onPointerDown={(e) => beginResize('left', e)}
              onDoubleClick={() => setLeftPanelWidth(272)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') setLeftPanelWidth((w) => Math.max(210, w - 16));
                if (e.key === 'ArrowRight') setLeftPanelWidth((w) => Math.min(460, w + 16));
              }}
              className="ide-splitter-v hidden lg:block"
            />
          )}

          {/* Center Frosted Glass Editor Workspace */}
          <main className="ide-glass-editor flex-1 min-w-0 min-h-0 flex flex-col">
            {/* Beginner Playground Header (Landing only) */}
            {isLanding && (
              <div className="px-4 py-2.5 border-b border-black/[0.08] dark:border-white/[0.09] bg-white/40 dark:bg-black/[0.2] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] font-mono text-[#5c6370] dark:text-[#94a3b8] mr-1">
                    Quick try:
                  </span>
                  {(
                    [
                      { id: 'water', label: 'Water' },
                      { id: 'benzene', label: 'Benzene' },
                      { id: 'glycine', label: 'Glycine' },
                      { id: 'Au', label: 'Au' },
                    ] as const
                  ).map((item) => {
                    const active = activeMoleculeForViewer.toLowerCase() === item.id.toLowerCase();
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={calcLoading || pubchemLoading}
                        onClick={() => void runQuickPlaygroundMolecule(item.id)}
                        className={`qb-interactive px-2.5 py-1 rounded-md border text-[11px] font-mono cursor-pointer transition-colors disabled:opacity-50 ${
                          active
                            ? 'border-[#0078d4] bg-[#e4eef9] dark:bg-[#04395e] text-[#005fb8] dark:text-[#7dd3fc] font-semibold'
                            : 'border-black/[0.09] dark:border-white/[0.12] bg-white/60 dark:bg-white/[0.05] text-[#334155] dark:text-[#cbd5e1] hover:border-[#4285F4]/60'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                {calcLoading || pubchemLoading ? (
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-sky-500/15 text-[10.5px] font-mono text-sky-700 dark:text-sky-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" aria-hidden="true" />
                    {pubchemLoading ? 'Resolving PubChem 3D…' : `Solving ${activeMoleculeForViewer}…`}
                  </div>
                ) : calculation && (
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-[#334155] dark:text-[#cbd5e1]">
                    <span>
                      <strong className="text-[#0f172a] dark:text-white">{calculation.energy_hartree.toFixed(4)}</strong> Ha
                    </span>
                    <span className="text-[#005fb8] dark:text-[#4fc1ff] font-semibold">
                      ΔE {calculation.gap_ev.toFixed(3)} eV
                    </span>
                    <span>μ {calculation.dipole_debye.toFixed(3)} D</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[9.5px] ${
                        calculation.engine_mode === 'pyscf'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      }`}
                    >
                      {calculation.engine_mode === 'pyscf' ? 'PySCF' : 'Builtin-TS'}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Frosted Editor Tab Strip (Workbench only) */}
            <div
              className={
                isWorkbench
                  ? 'h-9 flex items-center justify-between gap-2 border-b border-black/[0.08] dark:border-white/[0.09] bg-black/[0.025] dark:bg-black/[0.18] shrink-0 min-w-0'
                  : 'hidden'
              }
            >
              <div
                role="tablist"
                aria-label="Workspace editor tabs"
                className="flex items-center h-full overflow-x-auto min-w-0"
              >
                {WORKSPACE_TABS.map((tab) => {
                  const active = workspaceTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-kana-target={tab.id === 'workbench' ? undefined : `${tab.id}-tab`}
                      onClick={() => switchWorkspaceTab(tab.id)}
                      className={`relative h-full px-3 border-r border-black/[0.07] dark:border-white/[0.08] inline-flex items-center gap-1.5 text-xs whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                        active
                          ? 'bg-white/75 dark:bg-white/[0.06] text-[#0f172a] dark:text-[#ffffff] font-medium'
                          : 'text-[#5c6370] dark:text-[#98a2b3] hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="editor-tab-indicator"
                          transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                          style={{ backgroundColor: tab.dotColor }}
                          className="absolute top-0 left-0 right-0 h-[2px]"
                        />
                      )}
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: tab.dotColor }}
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                      />
                      <span>{tab.label}</span>
                      <span className="hidden 2xl:inline text-[10px] font-mono opacity-60">
                        {tab.fileTag}
                      </span>
                    </button>
                  );
                })}
              </div>

              {workspaceTab === 'workbench' && (
                <div data-tour="export" className="flex items-center gap-1 px-2 shrink-0">
                  <button
                    type="button"
                    data-kana-target="permalink"
                    onClick={copyWorkbenchPermalink}
                    title="Copy shareable permalink for this molecule, method, basis, and view"
                    aria-label="Copy shareable permalink"
                    className="qb-interactive ide-btn-secondary inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono cursor-pointer"
                  >
                    <Link2 className="w-3 h-3 text-[#8b5cf6]" aria-hidden="true" />
                    <span className="hidden xl:inline">Link</span>
                  </button>
                  <Magnetic strength={0.14} maxOffset={3} disabled={!calculation || calcLoading}>
                    <button
                      type="button"
                      data-kana-target="csv-export"
                      disabled={!calculation || calcLoading}
                      onClick={() => calculation && downloadMoleculeCsv(calculation)}
                      className="qb-interactive ide-btn-secondary inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono disabled:opacity-40 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3 h-3 text-[#34A853]" aria-hidden="true" />
                      CSV
                    </button>
                  </Magnetic>
                  <div className="relative group">
                    <Magnetic strength={0.14} maxOffset={3} disabled={!calculation || calcLoading || pdfLoading}>
                      <button
                        type="button"
                        data-kana-target="report-pdf"
                        disabled={!calculation || calcLoading || pdfLoading}
                        aria-describedby="report-pdf-preview"
                        onClick={triggerReportPdf}
                        className="qb-interactive ide-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-mono disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        <FileText className="w-3 h-3 text-[#4285F4]" aria-hidden="true" />
                        <span>{pdfLoading ? 'Building...' : 'Report PDF'}</span>
                        {calculation?.engine_mode === 'pyscf' && !pdfLoading && (
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)]"
                          />
                        )}
                      </button>
                    </Magnetic>

                    {/* Frosted Hover/Focus Preview Card */}
                    <div
                      id="report-pdf-preview"
                      role="tooltip"
                      className="pointer-events-none opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-150 absolute right-0 top-full mt-2 w-72 z-50 rounded-lg border border-black/10 dark:border-white/15 bg-white/95 dark:bg-[#1e222b]/95 backdrop-blur-md shadow-xl p-3 text-left"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-black/[0.07] dark:border-white/[0.09]">
                        <span className="text-[11px] font-display font-semibold text-[#0f172a] dark:text-[#f8fafc]">
                          {calculation?.engine_mode === 'pyscf'
                            ? 'PySCF Scientific Report'
                            : 'Client Vector Backup Report'}
                        </span>
                        <span
                          className={`text-[9.5px] font-mono px-1.5 py-0.5 rounded-full ${
                            calculation?.engine_mode === 'pyscf'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          {calculation?.engine_mode === 'pyscf' ? 'Matplotlib' : 'Vector PDF'}
                        </span>
                      </div>
                      <ul className="space-y-1.5 text-[10.5px] text-[#334155] dark:text-[#cbd5e1] leading-snug">
                        <li className="flex items-start gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#4285F4] mt-1 shrink-0" aria-hidden="true" />
                          <span>
                            Summary KPIs,{' '}
                            <code className="font-mono text-[10px]">
                              {calculation?.engine_mode === 'pyscf' ? 'qc-iodata' : 'Molden'}
                            </code>{' '}
                            audit &amp; Mulliken charge table
                          </span>
                        </li>
                        <li className="flex items-start gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#FBBC05] mt-1 shrink-0" aria-hidden="true" />
                          <span>
                            {calculation?.engine_mode === 'pyscf'
                              ? 'Frontier MO ladder, dual-axis SCF curve, DOS & charge bars'
                              : 'Frontier MO ladder, SCF curve, DOS & Mulliken charge bars'}
                          </span>
                        </li>
                        {calculation?.engine_mode === 'pyscf' && (
                          <li className="flex items-start gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#34A853] mt-1 shrink-0" aria-hidden="true" />
                            <span className="font-medium text-[#0f172a] dark:text-[#f1f5f9]">
                              Real 2D HOMO &amp; LUMO orbital contour slices
                            </span>
                          </li>
                        )}
                      </ul>
                      <p className="mt-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.08] text-[9.5px] font-mono text-[#64748b] dark:text-[#94a3b8]">
                        {calculation?.engine_mode === 'pyscf'
                          ? 'Auto-falls back to client vector PDF if PySCF is offline.'
                          : 'Works fully offline without the Hugging Face backend.'}
                      </p>
                      <p className="mt-1.5 text-[9.5px] font-mono leading-snug text-emerald-700 dark:text-emerald-300">
                        {viewerEngine === 'svg'
                          ? 'SVG mode active: crispest vector PDF output.'
                          : 'Tip: SVG mode gives crisper PDFs; WebGL 3D is best for live viewing.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Active Workbench View (always mounted inside DOM cleanly across / and /workbench) */}
            <section
              aria-hidden={isWorkbench && workspaceTab !== 'workbench'}
              className={isLanding || workspaceTab === 'workbench' ? 'flex-1 min-h-0 flex flex-col' : 'hidden'}
            >
              {/* Breadcrumb + Live Telemetry Strip (Workbench only) */}
              <div
                className={
                  isWorkbench
                    ? 'px-4 py-2 border-b border-black/[0.07] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3 shrink-0'
                    : 'hidden'
                }
              >
                <div className="text-[11px] font-mono text-[#616670] dark:text-[#969696] truncate">
                  <span>suksma</span>
                  <span className="mx-1.5 opacity-60">›</span>
                  <span>{systemMode}</span>
                  <span className="mx-1.5 opacity-60">›</span>
                  <span className="text-[#0f172a] dark:text-[#ffffff] font-medium">
                    {calculation
                      ? `${calculation.name || calculation.molecule} (${calculation.formula}) · ${calculation.spin_treatment || calculation.method}/${calculation.basis}`
                      : 'Awaiting calculation...'}
                  </span>
                </div>

                <motion.div
                  key={calculation ? `${calculation.molecule}-${calculation.energy_hartree.toFixed(5)}` : 'idle'}
                  initial={{ opacity: 0.6, y: 2 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="flex flex-wrap items-center divide-x divide-[#e5e5e5] dark:divide-[#2b2b2b] text-xs font-mono tabular-nums"
                >
                  <div className="pr-3">
                    <span className="text-[10px] text-[#616670] dark:text-[#858585] mr-1.5">E_tot</span>
                    <span className="font-semibold text-[#0f172a] dark:text-[#ffffff]">
                      {calculation ? `${calculation.energy_hartree.toFixed(4)} Ha` : '--'}
                    </span>
                  </div>
                  <div className="px-3">
                    <span className="text-[10px] text-[#616670] dark:text-[#858585] mr-1.5">Gap</span>
                    <span className="font-semibold text-[#005fb8] dark:text-[#4fc1ff]">
                      {calculation ? `${calculation.gap_ev.toFixed(3)} eV` : '--'}
                    </span>
                  </div>
                  <div className="px-3">
                    <span className="text-[10px] text-[#616670] dark:text-[#858585] mr-1.5">μ</span>
                    <span className="font-semibold text-[#0f172a] dark:text-[#ffffff]">
                      {calculation ? `${calculation.dipole_debye.toFixed(3)} D` : '--'}
                    </span>
                  </div>
                  <div className="pl-3 flex items-center gap-2">
                    {!calculation ? (
                      <span className="text-[#858585]">--</span>
                    ) : calculation.validation.status === 'pass' ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-[#4ec9b0]">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" /> Pass
                      </span>
                    ) : calculation.validation.status === 'warn' ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-[#cca700]">
                        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" /> Warn
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-[#f14c4c]">
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" /> Fail
                      </span>
                    )}
                    {calculation?.fallback_used && (
                      <span
                        title={calculation.fallback_reason || 'Computed via built-in TS fallback solver'}
                        className="hidden xl:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[9.5px] font-mono text-amber-800 dark:text-amber-300"
                      >
                        Fallback TS
                      </span>
                    )}
                    {calculation?.atoms.some((a) => a.atomicNumber > 86) && (
                      <span
                        title="Non-relativistic scalar ECP omits spin-orbit coupling for Z > 86"
                        className="hidden xl:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[9.5px] font-mono text-amber-800 dark:text-amber-300"
                      >
                        Z&gt;86 Qual.
                      </span>
                    )}
                  </div>
                </motion.div>
              </div>

              <div
                ref={middleSplitRef}
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
              >
                {calcError && (
                  <div
                    role="alert"
                    className="px-4 py-2 bg-rose-50 dark:bg-[#2d1619] border-b border-rose-300 dark:border-[#6e242a] text-xs font-mono text-rose-700 dark:text-[#f48771] shrink-0"
                  >
                    {calcError}
                  </div>
                )}

                {/* Middle Panel 1: Edge-to-Edge Docked 3D Molecular Viewport */}
                <div
                  data-testid="viewport-window"
                  data-tour="viewport"
                  data-kana-target="viewport"
                  className={
                    isLanding
                      ? 'px-3.5 py-3 flex-1 min-h-[360px] lg:min-h-[160px] flex flex-col overflow-hidden'
                      : 'px-4 py-3 flex-1 min-h-[160px] flex flex-col overflow-hidden'
                  }
                >
                  <MoleculeViewer
                    key="shared-molecule-viewer"
                    molecule={activeMoleculeForViewer}
                    xyz={systemMode === 'xyz' ? xyzText : undefined}
                    charge={charge}
                    spin={parsedSpin}
                    calculation={calculation}
                    visible={isLanding || workspaceTab === 'workbench'}
                    fillHeight
                    renderMode={viewerRenderMode}
                    onRenderModeChange={setViewerRenderMode}
                    viewEngine={viewerEngine}
                    onViewEngineChange={setViewerEngine}
                    captureSnapshotRef={captureSnapshotRef}
                  />
                </div>

                {/* Flush 1px VS Code Horizontal Sash Splitter (Workbench only) */}
                {isWorkbench && bottomPanelOpen && (
                  <div
                    role="separator"
                    aria-orientation="horizontal"
                    aria-label="Resize 3D viewport and analysis panel"
                    aria-valuenow={Math.round(bottomPanelRatio * 100)}
                    aria-valuemin={24}
                    aria-valuemax={72}
                    data-testid="splitter-bottom"
                    data-dragging={activeSplitter === 'bottom'}
                    tabIndex={0}
                    title="Drag to resize panels (double-click to reset)"
                    onPointerDown={(e) => beginResize('bottom', e)}
                    onDoubleClick={() => setBottomPanelRatio(0.42)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowUp') setBottomPanelRatio((r) => Math.min(0.72, Number((r + 0.04).toFixed(3))));
                      if (e.key === 'ArrowDown') setBottomPanelRatio((r) => Math.max(0.24, Number((r - 0.04).toFixed(3))));
                    }}
                    className="ide-splitter-h hidden lg:block"
                  />
                )}

                {/* Middle Panel 2: Merged Docked VS Code Analysis Panel */}
                <div
                  data-testid="analysis-window"
                  data-tour="analysis"
                  style={
                    bottomPanelOpen
                      ? ({ '--pane-h': `${(bottomPanelRatio * 100).toFixed(2)}%` } as React.CSSProperties)
                      : undefined
                  }
                  className={
                    isLanding
                      ? 'hidden'
                      : `shrink-0 flex flex-col overflow-hidden bg-white/30 dark:bg-black/[0.16] ${
                          bottomPanelOpen
                            ? 'ide-resizable-bottom border-t lg:border-t-0 border-black/[0.08] dark:border-white/[0.09]'
                            : 'border-t border-black/[0.08] dark:border-white/[0.09]'
                        } ${
                          activeSplitter === 'bottom'
                            ? ''
                            : 'transition-[height] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]'
                        }`
                  }
                >
                  <div
                    className={`h-8 px-4 shrink-0 flex items-center justify-between bg-black/[0.025] dark:bg-black/[0.18] ${
                      bottomPanelOpen ? 'border-b border-black/[0.07] dark:border-white/[0.08]' : ''
                    }`}
                  >
                    <div
                      role="tablist"
                      aria-label="Calculation analysis inspector"
                      className="flex items-center gap-4 h-full"
                    >
                      {INSPECTOR_TABS.map((tab) => {
                        const active = inspectorTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => {
                              setInspectorTab(tab.id);
                              setBottomPanelOpen(true);
                            }}
                            className={`relative h-full inline-flex items-center text-[11px] font-medium uppercase tracking-wider transition-colors cursor-pointer ${
                              active
                                ? 'text-[#0f172a] dark:text-[#ffffff]'
                                : 'text-[#5c6370] dark:text-[#8b93a6] hover:text-[#0f172a] dark:hover:text-[#e2e8f0]'
                            }`}
                          >
                            {tab.label}
                            {active && (
                              <motion.span
                                layoutId="inspector-line"
                                transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                                className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-[#4285F4] via-[#EA4335] to-[#34A853]"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {calculation && inspectorTab !== 'orbitals' && (
                        <span className="hidden sm:inline text-[10.5px] font-mono text-[#5c6370] dark:text-[#98a2b3] tabular-nums">
                          {inspectorTab === 'scf'
                            ? `${calculation.iterations} SCF cyc`
                            : inspectorTab === 'dos'
                              ? `${calculation.mo_energies_ev.length} MOs · σ 0.8 eV`
                              : inspectorTab === 'charges'
                                ? `${calculation.atoms.length} atoms · μ ${calculation.dipole_debye.toFixed(3)} D`
                                : `${calculation.n_basis} AOs`}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setBottomPanelOpen((v) => !v)}
                        aria-label={bottomPanelOpen ? 'Minimize analysis window' : 'Restore analysis window'}
                        aria-expanded={bottomPanelOpen}
                        title={bottomPanelOpen ? 'Minimize analysis window' : 'Restore analysis window'}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-mono text-[#5c6370] dark:text-[#cbd5e1] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer transition-colors"
                      >
                        {bottomPanelOpen ? (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">Minimize</span>
                          </>
                        ) : (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">Restore</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {bottomPanelOpen && (
                    <div
                      data-lenis-prevent
                      className={`flex-1 min-h-0 flex flex-col ${
                        inspectorTab === 'wavefunction' ? 'ide-scroll-pane px-4 py-3' : 'overflow-hidden px-4 py-2.5'
                      }`}
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.div
                          key={inspectorTab}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                          className={inspectorTab === 'wavefunction' ? '' : 'h-full min-h-0 flex flex-col'}
                        >
                    {inspectorTab === 'orbitals' && (
                      <OrbitalAndScfCharts calculation={calculation} mode="orbitals" fillHeight />
                    )}

                    {inspectorTab === 'scf' && (
                      <OrbitalAndScfCharts calculation={calculation} mode="scf" fillHeight />
                    )}

                    {inspectorTab === 'dos' && (
                      <OrbitalAndScfCharts calculation={calculation} mode="dos" fillHeight />
                    )}

                    {inspectorTab === 'charges' && (
                      <OrbitalAndScfCharts calculation={calculation} mode="charges" fillHeight />
                    )}

                    {inspectorTab === 'wavefunction' && (
                      <div className="space-y-4">
                        {!calculation ? (
                          <p className="text-xs font-mono text-[#616670] dark:text-[#858585]">
                            Run a calculation to inspect wavefunction validation and Molden output.
                          </p>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#0f172a] dark:text-[#ffffff]">
                                  Wavefunction &amp; Symmetry Verification
                                </h3>
                                <p className="text-xs text-[#616670] dark:text-[#858585] font-mono mt-0.5">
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
                                className="ide-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono cursor-pointer"
                              >
                                <FileCode2 className="w-3.5 h-3.5 text-[#005fb8] dark:text-[#3794ff]" aria-hidden="true" />
                                {showMolden ? 'Hide Molden' : 'Inspect Molden'}
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-2.5 border-y border-[#e5e5e5] dark:border-[#2b2b2b] text-xs font-mono">
                              <div>
                                <span className="text-[#616670] dark:text-[#858585] block text-[10px] uppercase">
                                  SCF Converged
                                </span>
                                <span
                                  className={
                                    calculation.validation.checks.scf_converged
                                      ? 'text-emerald-700 dark:text-[#4ec9b0] font-semibold'
                                      : 'text-rose-700 dark:text-[#f14c4c] font-semibold'
                                  }
                                >
                                  {calculation.validation.checks.scf_converged ? 'Nominal (True)' : 'Failed'}
                                </span>
                              </div>

                              <div>
                                <span className="text-[#616670] dark:text-[#858585] block text-[10px] uppercase">
                                  Molden Round-Trip
                                </span>
                                <span
                                  className={
                                    (calculation.validation.checks.molden_roundtrip ??
                                    calculation.validation.checks.iodata_roundtrip)
                                      ? 'text-emerald-700 dark:text-[#4ec9b0] font-semibold'
                                      : 'text-rose-700 dark:text-[#f14c4c] font-semibold'
                                  }
                                >
                                  {(calculation.validation.checks.molden_roundtrip ??
                                  calculation.validation.checks.iodata_roundtrip)
                                    ? calculation.iodata_auditor
                                      ? `Verified (${calculation.iodata_auditor})`
                                      : 'Verified'
                                    : 'Mismatch'}
                                </span>
                              </div>

                              <div>
                                <span className="text-[#616670] dark:text-[#858585] block text-[10px] uppercase">
                                  Symmetry Dipole
                                </span>
                                <span className="text-[#0f172a] dark:text-[#ffffff] font-semibold">
                                  {calculation.validation.checks.symmetry_zero_dipole !== undefined
                                    ? calculation.validation.checks.symmetry_zero_dipole
                                      ? 'Zero (<0.01 D)'
                                      : 'Non-zero'
                                    : `Polar (${calculation.point_group})`}
                                </span>
                              </div>
                            </div>

                            {calculation.receipt && (
                              <ReceiptBadgeCard
                                receipt={calculation.receipt}
                                cacheHit={calculation.cache_hit}
                              />
                            )}

                            {(calculation.fallback_used || calculation.atoms.some((a) => a.atomicNumber > 86)) && (
                              <div className="rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] font-mono text-amber-900 dark:text-amber-200 flex items-start gap-2">
                                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                                <span>
                                  {calculation.fallback_reason ||
                                    'Non-relativistic scalar valence ECP active for Z > 86 — treat superheavy energetics qualitatively.'}
                                </span>
                              </div>
                            )}

                            {calculation.validation.notes.length > 0 && (
                              <ul className="text-xs font-mono text-[#616670] dark:text-[#858585] space-y-1">
                                {calculation.validation.notes.map((note, idx) => (
                                  <li key={idx}>• {note}</li>
                                ))}
                              </ul>
                            )}

                            <p className="text-[11px] font-mono text-[#5c6370] dark:text-[#98a2b3] border-t border-black/[0.06] dark:border-white/[0.07] pt-2">
                              Tip: Click <strong className="text-[#0f172a] dark:text-[#e2e8f0]">Report PDF</strong> in the workbench toolbar to export{' '}
                              {calculation.engine_mode === 'pyscf'
                                ? 'Matplotlib figures and real 2D HOMO/LUMO orbital contour slices (auto-falls back to vector backup if offline).'
                                : 'the vector PDF report with embedded MO, SCF, DOS, and Mulliken charge plots.'}
                            </p>

                            {showMolden && (
                              <pre
                                data-lenis-prevent
                                className="p-3 bg-[#f3f3f3] dark:bg-[#181818] border border-[#e5e5e5] dark:border-[#2b2b2b] text-[#1f2328] dark:text-[#d4d4d4] rounded text-[11px] font-mono overflow-x-auto max-h-56"
                              >
                                {calculation.molden_preview}
                              </pre>
                            )}
                          </>
                        )}
                      </div>
                    )}
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Benchmarks | Pipeline | Protocol Views (Workbench only) */}
            {isWorkbench && workspaceTab === 'benchmarks' && (
              <motion.div
                key="tab-benchmarks"
                data-lenis-prevent
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="flex-1 min-h-0 ide-scroll-pane p-5 space-y-6"
              >
                <Suspense fallback={<ChunkFallback label="Benchmarks" />}>
                  <LazyBenchmarkTable
                    benchmark={benchmark}
                    running={benchLoading}
                    onRunBenchmark={runFullBenchmark}
                    onSelectRow={handleSelectRow}
                  />
                </Suspense>
                <BenchmarkCharts results={benchmark?.results ?? []} />
              </motion.div>
            )}

            {isWorkbench && workspaceTab === 'pipeline' && (
              <motion.div
                key="tab-pipeline"
                data-lenis-prevent
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="flex-1 min-h-0 ide-scroll-pane p-5"
              >
                <Suspense fallback={<ChunkFallback label="Pipeline" />}>
                  <LazyPipelineShowcase calculation={calculation} />
                </Suspense>
              </motion.div>
            )}

            {isWorkbench && workspaceTab === 'protocol' && (
              <motion.div
                key="tab-protocol"
                data-lenis-prevent
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="flex-1 min-h-0 ide-scroll-pane p-5"
              >
                <Suspense fallback={<ChunkFallback label="Protocol" />}>
                  <LazySpecConformancePanel />
                </Suspense>
              </motion.div>
            )}
          </main>

          {/* Resizable Splitter: Middle Workspace <-> Right Copilot (Workbench only) */}
          {isWorkbench && rightSidebarOpen && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize right copilot panel"
              aria-valuenow={rightPanelWidth}
              aria-valuemin={290}
              aria-valuemax={560}
              data-testid="splitter-right"
              data-dragging={activeSplitter === 'right'}
              tabIndex={0}
              title="Drag to resize Copilot (double-click to reset)"
              onPointerDown={(e) => beginResize('right', e)}
              onDoubleClick={() => setRightPanelWidth(380)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') setRightPanelWidth((w) => Math.min(560, w + 16));
                if (e.key === 'ArrowRight') setRightPanelWidth((w) => Math.max(290, w - 16));
              }}
              className="ide-splitter-v hidden lg:block"
            />
          )}

          {/* Right Secondary Side Bar (Shared Agentic Copilot on / and /workbench) */}
          <aside
            data-tour="sutra"
            data-kana-target="sutra-panel"
            aria-label="Secondary agent sidebar"
            style={isWorkbench ? ({ '--pane-w': `${rightPanelWidth}px` } as React.CSSProperties) : undefined}
            className={
              isLanding
                ? 'ide-glass-pane w-full lg:w-[400px] xl:w-[430px] h-auto lg:h-full shrink-0 border-t lg:border-t-0 lg:border-l border-black/[0.08] dark:border-white/[0.09] flex flex-col min-h-0'
                : rightSidebarOpen
                  ? 'ide-glass-pane ide-resizable-col w-full shrink-0 border-t lg:border-t-0 border-black/[0.08] dark:border-white/[0.09] flex flex-col min-h-0'
                  : 'hidden'
            }
          >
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
              viewEngine={viewerEngine}
              pdfLoading={pdfLoading}
              forceBlush={sutraIntroActive}
              onDownloadReportPdf={triggerReportPdf}
              onSwitchToSvg={() => setViewerEngine('svg')}
              onControlUiView={handleControlUiView}
              onCalculationResult={(res) => {
                applyCalculationToWorkbench(res);
              }}
              onBenchmarkResult={(bench) => {
                setBenchmark(bench);
                navigateTo('workbench', 'benchmarks');
              }}
            />
          </aside>
        </motion.div>

          {isLanding && (
            <div className="mt-4 space-y-2.5">
              <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/50 dark:bg-white/[0.03] backdrop-blur-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs sm:text-[13px] text-[#334155] dark:text-[#cbd5e1]">
                  Want <strong className="text-[#0f172a] dark:text-white">custom XYZ editing</strong>, the <strong className="text-[#0f172a] dark:text-white">118-element periodic table</strong>, resizable <strong className="text-[#0f172a] dark:text-white">MO / SCF / DOS / Charges</strong> charts, multi-molecule benchmarks, and Protocol inspection?
                </p>
                <button
                  type="button"
                  onClick={() => navigateTo('workbench', 'workbench')}
                  className="qb-interactive rainbow-cta-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  <span>Launch Full IDE</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/60 dark:bg-white/[0.03] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#475569] dark:text-[#cbd5e1] font-semibold">
                  Quick Examples
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => triggerJudgeDemo('glycine')}
                    className="qb-interactive px-2.5 py-1 rounded-md border border-emerald-500/35 bg-white/70 dark:bg-white/[0.05] text-[11px] font-mono text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 cursor-pointer"
                  >
                    1. Verify Glycine (PySCF)
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerJudgeDemo('fail-closed')}
                    className="qb-interactive px-2.5 py-1 rounded-md border border-amber-500/35 bg-white/70 dark:bg-white/[0.05] text-[11px] font-mono text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 cursor-pointer"
                  >
                    2. Fail-Closed CCSD(T)
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerJudgeDemo('citeguard')}
                    className="qb-interactive px-2.5 py-1 rounded-md border border-violet-500/35 bg-white/70 dark:bg-white/[0.05] text-[11px] font-mono text-violet-700 dark:text-violet-300 hover:bg-violet-500/10 cursor-pointer"
                  >
                    3. CiteGuard Peer Flow
                  </button>
                  <button
                    type="button"
                    data-testid="open-claim-verifier-btn"
                    onClick={() => setClaimVerifierOpen(true)}
                    className="qb-interactive px-2.5 py-1 rounded-md border border-rose-500/35 bg-white/70 dark:bg-white/[0.05] text-[11px] font-mono text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                  >
                    Check AI Answer
                  </button>
                  <a
                    href="https://quantum-factcheck-tau.vercel.app/"
                    target="_blank"
                    rel="noreferrer"
                    className="qb-interactive inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-sky-500/35 bg-white/70 dark:bg-white/[0.05] text-[11px] font-mono text-[#005fb8] dark:text-[#7dd3fc] hover:bg-sky-500/10"
                  >
                    Peer Verifier
                    <ArrowUpRight className="w-3 h-3 opacity-80" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          )}
        </section>

        {isLanding && (
          <LandingStoryBelow
            onOpenWorkbench={(tab) => navigateTo('workbench', tab ?? 'workbench')}
            onScrollToPlayground={() => scrollToLandingSection('playground')}
          />
        )}

        {/* Frosted Prismatic Bottom Status Bar (Workbench only) */}
        {isWorkbench && (
        <footer className="relative h-6 border-t border-black/[0.08] dark:border-white/[0.09] ide-glass-pane text-[#1f2328] dark:text-[#d4d7e0] flex items-center justify-between text-[11px] font-mono shrink-0">
          <div className="flex items-center h-full min-w-0">
            <span className="h-full px-2.5 rainbow-cta-btn rounded-none text-white inline-flex items-center gap-1.5 font-medium shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" aria-hidden="true" />
              सूक्ष्म · {calculation?.engine_mode === 'pyscf' ? 'PySCF' : 'Builtin-TS'}
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle mobile theme"
              className="lg:hidden h-full px-2 inline-flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
            >
              {darkMode ? (
                <Sun className="w-3.5 h-3.5 text-[#FBBC05]" aria-hidden="true" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-[#4285F4]" aria-hidden="true" />
              )}
            </button>
            <div className="hidden sm:flex items-center gap-3 px-3 truncate">
              <span>{calculation ? `${calculation.formula} (${calculation.point_group})` : activeMoleculeForViewer}</span>
              <span className="opacity-50">|</span>
              <span>{method}/{basis}</span>
              {calculation && (
                <>
                  <span className="opacity-50">|</span>
                  <span>
                    {calculation.iterations} cyc · {calculation.time_seconds.toFixed(3)}s
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 px-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setPeriodicOpen(true)}
              className="hover:underline cursor-pointer"
            >
              Z=1..118
            </button>
            <button
              type="button"
              onClick={() => switchWorkspaceTab('protocol')}
              className="hidden sm:inline hover:underline cursor-pointer"
            >
              CSP+TT · OAW v1
            </button>
            <a
              href="/agent-manifest.json"
              target="_blank"
              rel="noreferrer"
              className="hidden md:inline hover:underline"
            >
              manifest.json
            </a>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="hidden md:inline hover:underline"
            >
              GitHub ↗
            </a>
          </div>
        </footer>
        )}

        <AnimatePresence>
          {pdfNotice && (
            <motion.div
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="fixed bottom-9 right-4 z-50 max-w-sm flex items-center gap-2.5 rounded-lg border border-emerald-500/30 bg-white/95 dark:bg-[#1e222b]/95 backdrop-blur-md shadow-lg px-3.5 py-2.5 text-xs font-mono text-[#0f172a] dark:text-[#f1f5f9]"
            >
              <FileText className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
              <span className="leading-snug">{pdfNotice}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setPdfNotice(null)}
                className="ml-1 text-[#64748b] hover:text-[#0f172a] dark:hover:text-[#ffffff] cursor-pointer text-sm leading-none"
              >
                ×
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <WorkbenchTour
          active={isWorkbench}
          replayTick={tourReplayTick}
          hasHomo={Boolean(calculation?.frontier_orbitals?.homo)}
          onPrepareStep={handlePrepareTourStep}
          onPreviewHomo={() => {
            setWorkspaceTab('workbench');
            setViewerRenderMode('homo');
          }}
          onActiveChange={(visible) => {
            setTourVisible(visible);
            if (!visible) setSutraIntroActive(false);
          }}
        />

        <KanaChatDrawer
          active={isWorkbench}
          open={kanaChatOpen}
          hiddenForTour={tourVisible}
          shiftRightPx={
            kanaHighlight &&
            (kanaHighlight.target === 'run-calculation' ||
              kanaHighlight.target === 'run-benchmark' ||
              kanaHighlight.target === 'systems-panel') &&
            leftSidebarOpen &&
            workspaceTab === 'workbench'
              ? leftPanelWidth + 62
              : undefined
          }
          latestCalculation={calculation}
          onClose={() => setKanaChatOpen(false)}
          onEnsureSutraOpen={() => setRightSidebarOpen(true)}
          onUiGuide={handleKanaUiGuide}
          onCalculationResult={(res) => applyCalculationToWorkbench(res)}
        />

        <KanaHighlightOverlay
          highlight={isWorkbench && !tourVisible ? kanaHighlight : null}
          onClear={handleClearKanaHighlight}
        />

        <AiClaimVerifierModal
          open={claimVerifierOpen}
          onClose={() => setClaimVerifierOpen(false)}
        />

        {periodicOpen && (
          <Suspense fallback={null}>
            <LazyPeriodicTableModal
              open={periodicOpen}
              selectedSymbol={systemMode === 'elements' ? elementQuery : undefined}
              onClose={() => setPeriodicOpen(false)}
              onSelectTarget={handleSelectFromPeriodicTable}
            />
          </Suspense>
        )}
      </div>
    </MotionConfig>
  );
}
