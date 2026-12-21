import type { SolverBasisId, SolverMethodId } from '../types/quantum';
import type { MoleculeRenderMode } from './molecule3d';

export type PermalinkWorkspaceTab = 'workbench' | 'benchmarks' | 'pipeline' | 'protocol';
export type PermalinkInspectorTab = 'orbitals' | 'scf' | 'dos' | 'charges' | 'wavefunction';
export type PermalinkViewEngine = '3d' | 'svg';

export interface WorkbenchPermalinkState {
  molecule?: string;
  method?: SolverMethodId;
  basis?: SolverBasisId;
  workspaceTab?: PermalinkWorkspaceTab;
  inspectorTab?: PermalinkInspectorTab;
  renderMode?: MoleculeRenderMode;
  viewEngine?: PermalinkViewEngine;
}

const VALID_METHODS = new Set<SolverMethodId>(['HF', 'B3LYP', 'PBE', 'PBE0']);
const VALID_BASES = new Set<SolverBasisId>([
  'sto-3g',
  '3-21g',
  '6-31g*',
  'def2-svp',
  'def2-tzvp',
  'cc-pvdz',
]);
const VALID_WORKSPACES = new Set<PermalinkWorkspaceTab>([
  'workbench',
  'benchmarks',
  'pipeline',
  'protocol',
]);
const VALID_INSPECTORS = new Set<PermalinkInspectorTab>([
  'orbitals',
  'scf',
  'dos',
  'charges',
  'wavefunction',
]);
const VALID_RENDER_MODES = new Set<MoleculeRenderMode>([
  'ball-stick',
  'space-fill',
  'homo',
  'lumo',
]);
const VALID_VIEW_ENGINES = new Set<PermalinkViewEngine>(['3d', 'svg']);
const SAFE_TARGET_RE = /^[a-zA-Z0-9 _()-]{1,48}$/;

/**
 * Parses strictly allowlisted shareable workbench parameters from a URL query string.
 * Never reads API keys, routers, or raw XYZ strings from URLs.
 */
export function parsePermalinkParams(search: string): WorkbenchPermalinkState {
  const params = new URLSearchParams(search);
  const out: WorkbenchPermalinkState = {};

  const rawMol = (params.get('m') || '').trim();
  if (rawMol && SAFE_TARGET_RE.test(rawMol)) {
    out.molecule = rawMol;
  }

  const rawMethod = (params.get('method') || '').trim().toUpperCase() as SolverMethodId;
  if (VALID_METHODS.has(rawMethod)) {
    out.method = rawMethod;
  }

  const rawBasis = (params.get('basis') || '').trim().toLowerCase() as SolverBasisId;
  if (VALID_BASES.has(rawBasis)) {
    out.basis = rawBasis;
  }

  const rawWs = (params.get('workspace') || '').trim().toLowerCase() as PermalinkWorkspaceTab;
  if (VALID_WORKSPACES.has(rawWs)) {
    out.workspaceTab = rawWs;
  }

  const rawTab = (params.get('tab') || '').trim().toLowerCase() as PermalinkInspectorTab;
  if (VALID_INSPECTORS.has(rawTab)) {
    out.inspectorTab = rawTab;
  }

  const rawRender = (params.get('render') || '').trim().toLowerCase() as MoleculeRenderMode;
  if (VALID_RENDER_MODES.has(rawRender)) {
    out.renderMode = rawRender;
  }

  const rawView = (params.get('view') || '').trim().toLowerCase() as PermalinkViewEngine;
  if (VALID_VIEW_ENGINES.has(rawView)) {
    out.viewEngine = rawView;
  }

  return out;
}

/**
 * Serializes active workbench state into a clean canonical query string.
 */
export function buildPermalinkSearch(state: Required<Omit<WorkbenchPermalinkState, 'molecule'>> & { molecule: string }): string {
  const params = new URLSearchParams();
  const mol = state.molecule.trim();
  if (mol && SAFE_TARGET_RE.test(mol)) {
    params.set('m', mol);
  }
  params.set('method', state.method);
  params.set('basis', state.basis);
  if (state.workspaceTab !== 'workbench') {
    params.set('workspace', state.workspaceTab);
  }
  if (state.inspectorTab !== 'orbitals') {
    params.set('tab', state.inspectorTab);
  }
  if (state.renderMode !== 'ball-stick') {
    params.set('render', state.renderMode);
  }
  if (state.viewEngine !== '3d') {
    params.set('view', state.viewEngine);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}
