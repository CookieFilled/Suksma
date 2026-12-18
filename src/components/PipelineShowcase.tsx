import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { MaskedText } from './MaskedText';
import type { CalculationOutput } from '../types/quantum';

interface PipelineShowcaseProps {
  calculation: CalculationOutput | null;
}

interface StageDescriptor {
  id: string;
  shortLabel: string;
  title: string;
  summary: string;
  metrics: Array<{ label: string; value: string }>;
  artifactTitle: string;
  artifactLines: string[];
}

export const PipelineShowcase: React.FC<PipelineShowcaseProps> = ({ calculation }) => {
  const [activeStage, setActiveStage] = useState(0);

  const stages = useMemo<StageDescriptor[]>(() => {
    const label = calculation
      ? `${calculation.name || calculation.molecule} (${calculation.formula})`
      : 'Water (H2O)';
    const nBasis = calculation?.n_basis ?? 7;
    const nElec = calculation?.n_electrons ?? 10;
    const nAlpha = calculation?.n_alpha ?? 5;
    const nBeta = calculation?.n_beta ?? 5;
    const oneElecPairs = (nBasis * (nBasis + 1)) / 2;
    const twoElecQuartets = (oneElecPairs * (oneElecPairs + 1)) / 2;
    const spinLabel = calculation?.spin_treatment || calculation?.method || 'RHF';
    const basisName = calculation?.basis || 'sto-3g';
    const basisModel = calculation?.basis_model || 'All-Electron EMSL Gaussian';
    const pointGroup = calculation?.point_group || 'C2v';
    const charge = calculation?.charge ?? 0;
    const multiplicity = calculation?.multiplicity ?? 1;
    const vnn = calculation ? `${calculation.nuclear_repulsion_hartree.toFixed(6)} Ha` : '9.189534 Ha';

    const coordLines = calculation?.atoms?.length
      ? calculation.atoms.slice(0, 5).map(
          (a, idx) =>
            `${String(idx + 1).padStart(2, ' ')}  ${a.element.padEnd(2, ' ')}  Z=${String(
              a.atomicNumber
            ).padStart(3, ' ')}   (${a.coordsAng[0].toFixed(4)}, ${a.coordsAng[1].toFixed(
              4
            )}, ${a.coordsAng[2].toFixed(4)}) A`
        )
      : [
          ' 1  O   Z=  8   (0.0000, 0.0000, 0.0000) A',
          ' 2  H   Z=  1   (0.7570, 0.5860, 0.0000) A',
          ' 3  H   Z=  1   (-0.7570, 0.5860, 0.0000) A',
        ];
    if (calculation && calculation.atoms.length > 5) {
      coordLines.push(`... +${calculation.atoms.length - 5} additional nuclear centers`);
    }

    const integralLines = [
      `basis_set      : ${basisName} (${basisModel})`,
      `ao_functions   : ${nBasis} contracted Cartesian Gaussians`,
      `one_electron   : ${oneElecPairs.toLocaleString()} unique S, T, and V_ne matrix entries`,
      `two_electron   : ${twoElecQuartets.toLocaleString()} unique (mu nu | lambda sigma) quartets`,
      `nuclear_energy : ${vnn}`,
    ];

    const historyTail = calculation?.scf_history?.length
      ? calculation.scf_history.slice(-5).map(
          (step) =>
            `iter ${String(step.iteration).padStart(2, '0')}   E = ${step.energy_hartree.toFixed(
              8
            )} Ha   |dE| = ${Math.abs(step.delta_e).toExponential(2)}   rmsD = ${step.rms_density.toExponential(
              2
            )}`
        )
      : [
          'iter 01   awaiting active SCF history trace',
          'solver    Pulay DIIS commutator extrapolation',
        ];
    const lastStep = calculation?.scf_history?.[calculation.scf_history.length - 1];

    const moldenLines = calculation?.molden_preview
      ? calculation.molden_preview
          .split('\n')
          .filter((line) => line.trim().length > 0)
          .slice(0, 5)
      : ['[Molden Format]', '[Title]', 'सूक्ष्म · Sūkṣma Wavefunction Output', '[Atoms] Angs'];
    const dipoleVec = calculation
      ? `(${calculation.dipole_vector_debye.map((v) => v.toFixed(3)).join(', ')}) D`
      : '(0.000, 0.000, 0.000) D';

    return [
      {
        id: 'resolve',
        shortLabel: 'System',
        title: 'Geometry Resolution and Spin Assignment',
        summary: `Inputs for ${label} are validated strictly against supported element bounds (Z=1 to 118), converted into centered Bohr frames, and checked for electron-count parity before integrals are allocated.`,
        metrics: [
          { label: 'Active System', value: label },
          { label: 'Point Group', value: pointGroup },
          { label: 'Charge / Mult.', value: `${charge > 0 ? `+${charge}` : charge} / ${multiplicity}` },
          { label: 'Electrons (a, b)', value: `${nElec} (${nAlpha}, ${nBeta})` },
        ],
        artifactTitle: 'Resolved Nuclear Frame (Angstrom)',
        artifactLines: coordLines,
      },
      {
        id: 'integrals',
        shortLabel: 'Integrals',
        title: 'Gaussian Basis and Integral Tensor Assembly',
        summary:
          'Contracted shells build the overlap (S), kinetic (T), and nuclear attraction (V_ne) operators alongside two-electron repulsion integrals. Heavy atoms past krypton switch automatically to scalar valence ECP cores.',
        metrics: [
          { label: 'Basis Set', value: basisName },
          { label: 'Cartesian AOs', value: `${nBasis}` },
          { label: '1e Matrix Pairs', value: oneElecPairs.toLocaleString() },
          { label: 'V_nn Repulsion', value: vnn },
        ],
        artifactTitle: 'Operator Dimensions',
        artifactLines: integralLines,
      },
      {
        id: 'scf',
        shortLabel: 'SCF / DFT',
        title: 'Iterative DIIS Self-Consistent Field Solver',
        summary:
          'Starting from a core-Hamiltonian guess, symmetric orthogonalization and Pulay DIIS extrapolate the Fock or Kohn-Sham matrix until both total energy change and RMS density norm converge within threshold.',
        metrics: [
          { label: 'Treatment', value: `${spinLabel}/${basisName}` },
          {
            label: 'Total Energy',
            value: calculation ? `${calculation.energy_hartree.toFixed(6)} Ha` : '--',
          },
          {
            label: 'HOMO-LUMO Gap',
            value: calculation ? `${calculation.gap_ev.toFixed(3)} eV` : '--',
          },
          {
            label: 'Final |dE|',
            value: lastStep ? `${Math.abs(lastStep.delta_e).toExponential(2)} Ha` : '--',
          },
        ],
        artifactTitle: `Recent DIIS Trace (${calculation?.iterations ?? 0} cycles · ${
          calculation ? calculation.time_seconds.toFixed(3) : '0.000'
        }s)`,
        artifactLines: historyTail,
      },
      {
        id: 'audit',
        shortLabel: 'Audit',
        title: 'Molden Round-Trip Audit and Dispatch',
        summary:
          'Converged molecular orbitals are serialized into Molden format and parsed back to verify normalization and symmetry dipole expectations before returning telemetry to the browser agent and CSV/PDF exporter.',
        metrics: [
          {
            label: 'Audit Status',
            value: calculation ? calculation.validation.status.toUpperCase() : 'READY',
          },
          {
            label: 'Molden Check',
            value: calculation
              ? (calculation.validation.checks.molden_roundtrip ??
                calculation.validation.checks.iodata_roundtrip)
                ? 'Verified'
                : 'Mismatch'
              : '--',
          },
          {
            label: 'Dipole Vector',
            value: dipoleVec,
          },
          {
            label: 'Export Formats',
            value: 'Molden, CSV, PDF',
          },
        ],
        artifactTitle: 'Serialized Molden Header Preview',
        artifactLines: moldenLines,
      },
    ];
  }, [calculation]);

  const stage = stages[activeStage] ?? stages[0];

  return (
    <section
      id="pipeline"
      data-testid="pipeline-showcase"
      data-active-stage={activeStage}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <MaskedText
            as="h2"
            immediate
            text="Deterministic Solver Pipeline"
            className="text-xl font-display font-semibold tracking-tight text-[#1d1d1f] dark:text-[#f5f5f7]"
          />
          <p className="text-sm text-[#6e6e73] dark:text-[#98989d] mt-1">
            Inspect each execution phase populated directly from the active molecule calculation.
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-[#6e6e73] dark:text-[#98989d] whitespace-nowrap shrink-0">
          Stage {activeStage + 1} of {stages.length}
        </span>
      </div>

      {/* Rainbow Liquid Glass Stage Switcher + Spectrum Progress Line */}
      <div className="space-y-3">
        <div
          role="tablist"
          aria-label="Quantum solver pipeline stages"
          className="inline-flex flex-wrap items-center p-1 rounded-full rainbow-glass-track"
        >
          {stages.map((item, index) => {
            const selected = index === activeStage;
            const stageColors = ['#4285F4', '#EA4335', '#FBBC05', '#34A853'];
            const dotColor = stageColors[index % stageColors.length];
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`pipeline-panel-${item.id}`}
                id={`pipeline-tab-${item.id}`}
                onClick={() => setActiveStage(index)}
                className={`relative px-4 py-1.5 rounded-full text-xs font-medium transition-colors z-10 whitespace-nowrap inline-flex items-center gap-1.5 ${
                  selected
                    ? 'text-[#1d1d1f] dark:text-[#f5f5f7]'
                    : 'text-[#5f6368] dark:text-[#98989d] hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7]'
                }`}
              >
                {selected && (
                  <motion.span
                    layoutId="pipeline-stage-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-full rainbow-glass-pill -z-10"
                  />
                )}
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: dotColor, opacity: selected ? 1 : 0.45 }}
                  className="w-1.5 h-1.5 rounded-full transition-opacity"
                />
                {item.shortLabel}
              </button>
            );
          })}
        </div>

        <div
          className="h-1 w-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden rounded-full"
          aria-hidden="true"
        >
          <div
            className="h-full w-full origin-left bg-gradient-to-r from-[#4285F4] via-[#EA4335] via-[#FBBC05] to-[#34A853] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{ transform: `scaleX(${(activeStage + 1) / stages.length})` }}
          />
        </div>
      </div>

      {/* Selective Glass Stage Card */}
      <motion.div
        key={stage.id}
        id={`pipeline-panel-${stage.id}`}
        role="tabpanel"
        aria-labelledby={`pipeline-tab-${stage.id}`}
        initial={{ opacity: 0.92, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
        className="glass-card p-6 space-y-6"
      >
        <div>
          <h3 className="text-lg font-display font-semibold tracking-tight text-[#1d1d1f] dark:text-[#f5f5f7]">
            {stage.title}
          </h3>
          <p className="text-sm text-[#6e6e73] dark:text-[#98989d] mt-1.5 leading-relaxed max-w-3xl">
            {stage.summary}
          </p>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-4 border-y border-black/[0.06] dark:border-white/[0.08]">
          {stage.metrics.map((metric) => (
            <div key={metric.label} className="min-w-0">
              <dt className="text-xs text-[#6e6e73] dark:text-[#98989d] truncate">
                {metric.label}
              </dt>
              <dd
                className="text-sm sm:text-base font-mono font-semibold tabular-nums text-[#1d1d1f] dark:text-[#f5f5f7] mt-1 truncate"
                title={metric.value}
              >
                {metric.value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="min-w-0 space-y-2">
          <div className="text-xs font-medium text-[#6e6e73] dark:text-[#98989d]">
            {stage.artifactTitle}
          </div>
          <pre
            data-lenis-prevent
            className="max-w-full p-4 bg-[#1d1d1f] dark:bg-[#141416] text-[#f5f5f7] rounded-2xl text-xs font-mono leading-relaxed overflow-x-auto"
          >
            {stage.artifactLines.join('\n')}
          </pre>
        </div>
      </motion.div>
    </section>
  );
};
