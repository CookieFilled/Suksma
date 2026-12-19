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
      : [
          '[Molden Format]',
          '[Title] Water (H2O) Wavefunction Preview',
          '[Atoms] Angs',
          'O   1   8   0.000000   0.000000   0.000000',
          'H   2   1   0.757000   0.586000   0.000000',
        ];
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
      className="space-y-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <MaskedText
            as="h2"
            immediate
            text="Deterministic Solver Pipeline"
            className="text-base font-display font-semibold tracking-tight text-[#0f172a] dark:text-[#ffffff]"
          />
          <p className="text-xs font-mono text-[#5c6370] dark:text-[#8b93a6] mt-0.5">
            Inspect each execution phase populated directly from the active molecule calculation.
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-[#5c6370] dark:text-[#8b93a6] whitespace-nowrap shrink-0">
          Stage {activeStage + 1} / {stages.length}
        </span>
      </div>

      {/* Frosted Rainbow Stage Tab Strip + Spectrum Progress Line */}
      <div className="space-y-2">
        <div
          role="tablist"
          aria-label="Quantum solver pipeline stages"
          className="inline-flex flex-wrap items-center rounded-md rainbow-glass-track p-0.5"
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
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveStage(index)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    const next = (index + 1) % stages.length;
                    setActiveStage(next);
                    document.getElementById(`pipeline-tab-${stages[next].id}`)?.focus();
                  } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    const prev = (index - 1 + stages.length) % stages.length;
                    setActiveStage(prev);
                    document.getElementById(`pipeline-tab-${stages[prev].id}`)?.focus();
                  } else if (e.key === 'Home') {
                    e.preventDefault();
                    setActiveStage(0);
                    document.getElementById(`pipeline-tab-${stages[0].id}`)?.focus();
                  } else if (e.key === 'End') {
                    e.preventDefault();
                    const last = stages.length - 1;
                    setActiveStage(last);
                    document.getElementById(`pipeline-tab-${stages[last].id}`)?.focus();
                  }
                }}
                className={`relative px-3 py-1 rounded-[5px] text-xs font-mono transition-colors z-10 whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                  selected
                    ? 'text-[#0f172a] dark:text-[#ffffff] font-medium'
                    : 'text-[#5c6370] dark:text-[#8b93a6] hover:text-[#0f172a] dark:hover:text-[#ffffff]'
                }`}
              >
                {selected && (
                  <motion.span
                    layoutId="pipeline-stage-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-[5px] rainbow-glass-pill -z-10"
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
          className="h-[2.5px] w-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden rounded-full"
          aria-hidden="true"
        >
          <div
            className="h-full w-full origin-left transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{
              background: 'linear-gradient(90deg, #4285F4 0%, #EA4335 33%, #FBBC05 66%, #34A853 100%)',
              transform: `scaleX(${(activeStage + 1) / stages.length})`,
            }}
          />
        </div>
      </div>

      {/* Stage Details Panel */}
      <div
        id={`pipeline-panel-${stage.id}`}
        role="tabpanel"
        aria-labelledby={`pipeline-tab-${stage.id}`}
        className="ide-panel p-5 space-y-5"
      >
        <div>
          <h3 className="text-sm font-display font-semibold tracking-tight text-[#0f172a] dark:text-[#ffffff]">
            {stage.title}
          </h3>
          <p className="text-xs text-[#616670] dark:text-[#cccccc] mt-1 leading-relaxed max-w-3xl">
            {stage.summary}
          </p>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-5 py-3.5 border-y border-[#e5e5e5] dark:border-[#2b2b2b]">
          {stage.metrics.map((metric) => (
            <div key={metric.label} className="min-w-0">
              <dt className="text-[11px] font-mono text-[#616670] dark:text-[#858585] truncate">
                {metric.label}
              </dt>
              <dd
                className="text-sm font-mono font-semibold tabular-nums text-[#0f172a] dark:text-[#ffffff] mt-1 truncate"
                title={metric.value}
              >
                {metric.value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="min-w-0 space-y-1.5">
          <div className="text-[11px] font-mono text-[#616670] dark:text-[#858585]">
            {stage.artifactTitle}
          </div>
          <pre
            data-lenis-prevent
            className="max-w-full p-3.5 bg-[#f3f3f3] dark:bg-[#181818] border border-[#e5e5e5] dark:border-[#2b2b2b] text-[#1f2328] dark:text-[#d4d4d4] rounded text-xs font-mono leading-relaxed overflow-x-auto"
          >
            {stage.artifactLines.join('\n')}
          </pre>
        </div>
      </div>
    </section>
  );
};
