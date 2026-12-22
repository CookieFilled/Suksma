import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Loader2,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  evaluateClaimComparisons,
  parseChemistryClaim,
  type ClaimComparisonItem,
} from '../utils/claimParser';
import {
  downloadReceiptJson,
  verifyReceiptInBrowser,
  type OraclePublicKeyDocument,
  type ReceiptVerifyResult,
  type SignedOracleReceipt,
} from '../utils/oracleReceipt';

const SAMPLE_CLAIMS = [
  {
    id: 'water-wrong',
    label: 'Water (hallucinated)',
    text: 'At HF/STO-3G, water has a total energy of -76.42 Ha and a dipole moment of 2.95 D.',
  },
  {
    id: 'methane-wrong',
    label: 'Methane (fake dipole)',
    text: 'Methane (HF/STO-3G) has a polar dipole moment of 0.85 D and total energy -40.51 Ha.',
  },
  {
    id: 'water-right',
    label: 'Water (accurate)',
    text: 'Water at HF/STO-3G yields total energy -74.963 Ha, dipole 1.726 D, and HOMO-LUMO gap 27.125 eV.',
  },
];

interface AiClaimVerifierModalProps {
  open: boolean;
  onClose: () => void;
}

interface VerificationState {
  overall: 'verified' | 'close' | 'refuted' | 'no-numeric-claim';
  items: ClaimComparisonItem[];
  molecule: string;
  method: string;
  basis: string;
  engine: string;
  energyHa: number;
  dipoleD: number;
  gapEv: number;
  validationStatus: string;
  receipt?: SignedOracleReceipt;
  receiptCheck?: ReceiptVerifyResult;
}

export const AiClaimVerifierModal: React.FC<AiClaimVerifierModalProps> = ({ open, onClose }) => {
  const [text, setText] = useState(SAMPLE_CLAIMS[0].text);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VerificationState | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleVerify = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const parsed = parseChemistryClaim(text);
      const qs = new URLSearchParams({
        molecule: parsed.molecule,
        method: parsed.method,
        basis: parsed.basis,
      });
      const [calcResp, keyResp] = await Promise.all([
        fetch(`/api/calculate?${qs.toString()}`),
        fetch('/.well-known/suksma-oracle-key.json').catch(() => null),
      ]);
      const data = await calcResp.json().catch(() => ({}));
      if (!calcResp.ok) {
        throw new Error(data.detail || data.error || `HTTP ${calcResp.status}`);
      }
      const evaluation = evaluateClaimComparisons(parsed, {
        energy_hartree: Number(data.energy_hartree ?? 0),
        dipole_debye: Number(data.dipole_debye ?? 0),
        gap_ev: Number(data.gap_ev ?? 0),
      });
      let receiptCheck: ReceiptVerifyResult | undefined;
      const receipt = data.receipt as SignedOracleReceipt | undefined;
      if (receipt && keyResp && keyResp.ok) {
        const keyDoc = (await keyResp.json().catch(() => null)) as OraclePublicKeyDocument | null;
        if (keyDoc) {
          receiptCheck = await verifyReceiptInBrowser(receipt, keyDoc.public_key_jwk);
        }
      }
      setResult({
        overall: evaluation.overall,
        items: evaluation.items,
        molecule: String(data.molecule ?? parsed.molecule),
        method: String(data.method ?? parsed.method),
        basis: String(data.basis ?? parsed.basis),
        engine: String(data.engine ?? data.engine_mode ?? 'solver'),
        energyHa: Number(data.energy_hartree ?? 0),
        dipoleD: Number(data.dipole_debye ?? 0),
        gapEv: Number(data.gap_ev ?? 0),
        validationStatus: String(data.validation?.status ?? 'unknown'),
        receipt,
        receiptCheck,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const verdictStyle =
    result?.overall === 'verified'
      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
      : result?.overall === 'refuted'
        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35'
        : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Check AI Chemistry Answer"
          data-testid="claim-verifier-modal"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-black/[0.12] dark:border-white/[0.14] bg-white dark:bg-[#0d1424] shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-black/[0.08] dark:border-white/[0.1] flex items-center justify-between gap-3">
              <div>
                <div className="text-[10.5px] font-mono uppercase tracking-wider text-[#005fb8] dark:text-[#7dd3fc] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Deterministic Fact-Check
                </div>
                <h2 className="text-lg font-display font-bold text-[#0f172a] dark:text-white">
                  Check an AI Chemistry Answer
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close claim verifier"
                onClick={onClose}
                className="p-1.5 rounded-md border border-black/[0.1] dark:border-white/[0.14] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer"
              >
                <X className="w-4 h-4 text-[#0f172a] dark:text-white" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed">
                Paste a claim from any chatbot (mentioning molecule, method/basis, and values in <code className="font-mono">Ha</code>, <code className="font-mono">D</code>, or <code className="font-mono">eV</code>). Sūkṣma parses the numbers deterministically, runs the solver, and verifies the oracle receipt via Web Crypto.
              </p>

              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_CLAIMS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => setText(sample.text)}
                    className="px-2.5 py-1 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.04] text-[11px] font-mono text-[#334155] dark:text-slate-200 hover:border-[#2563eb]/60 cursor-pointer"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>

              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={3}
                aria-label="AI chemistry answer text to verify"
                className="w-full rounded-xl border border-black/[0.12] dark:border-white/[0.14] bg-slate-50/70 dark:bg-[#080d19] p-3 text-xs font-mono text-[#0f172a] dark:text-slate-100 focus:outline-none focus:border-[#2563eb]"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-[#64748b] dark:text-slate-400">
                  Tolerances: ±0.01 Ha · ±0.10 D · ±0.25 eV
                </span>
                <button
                  type="button"
                  onClick={handleVerify}
                  disabled={loading || !text.trim()}
                  className="qb-interactive rainbow-cta-btn inline-flex items-center gap-2 px-4 py-2 text-xs font-medium cursor-pointer disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                  <span>{loading ? 'Running Solver...' : 'Verify Against Physics'}</span>
                </button>
              </div>

              {error && (
                <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-mono text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              {result && (
                <div
                  data-testid="claim-verifier-result"
                  className="rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-slate-50/80 dark:bg-[#080d19]/90 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-mono text-[#334155] dark:text-slate-200">
                      <strong className="text-[#0f172a] dark:text-white">{result.molecule}</strong>{' '}
                      · {result.method}/{result.basis} · {result.engine}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono font-bold uppercase ${verdictStyle}`}
                    >
                      {result.overall === 'verified' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : result.overall === 'refuted' ? (
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {result.overall}
                    </span>
                  </div>

                  {result.items.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs font-mono border-collapse">
                        <thead>
                          <tr className="text-left text-[#64748b] dark:text-slate-400 border-b border-black/[0.08] dark:border-white/[0.09]">
                            <th className="py-1.5 pr-3 font-medium">Observable</th>
                            <th className="py-1.5 pr-3 font-medium">Claimed</th>
                            <th className="py-1.5 pr-3 font-medium">Computed</th>
                            <th className="py-1.5 pr-3 font-medium">Delta</th>
                            <th className="py-1.5 font-medium text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07] tabular-nums">
                          {result.items.map((item) => (
                            <tr key={item.label}>
                              <td className="py-2 pr-3 text-[#0f172a] dark:text-slate-100">{item.label}</td>
                              <td className="py-2 pr-3 text-[#475569] dark:text-slate-300">
                                {item.claimed.toFixed(4)} {item.unit}
                              </td>
                              <td className="py-2 pr-3 font-semibold text-[#0f172a] dark:text-white">
                                {item.computed.toFixed(4)} {item.unit}
                              </td>
                              <td className="py-2 pr-3 text-[#475569] dark:text-slate-300">
                                {item.delta >= 0 ? '+' : ''}
                                {item.delta.toFixed(4)} {item.unit}
                              </td>
                              <td className="py-2 text-right uppercase font-semibold">
                                <span
                                  className={
                                    item.verdict === 'verified'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : item.verdict === 'refuted'
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : 'text-amber-600 dark:text-amber-400'
                                  }
                                >
                                  {item.verdict}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="text-xs font-mono text-[#475569] dark:text-slate-300">
                      No numeric Ha/D/eV claims detected. Computed reference: E ={' '}
                      {result.energyHa.toFixed(6)} Ha · Gap = {result.gapEv.toFixed(3)} eV · μ ={' '}
                      {result.dipoleD.toFixed(3)} D.
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/[0.08] dark:border-white/[0.08] text-[10.5px] font-mono">
                    <span className="text-[#475569] dark:text-slate-400">
                      Receipt:{' '}
                      {result.receipt?.signed
                        ? result.receiptCheck?.valid
                          ? 'Ed25519 verified (Web Crypto)'
                          : 'Signature invalid'
                        : 'SHA-256 digest only (key unset)'}
                    </span>
                    <div className="flex items-center gap-2">
                      {result.receipt && (
                        <button
                          type="button"
                          onClick={() => downloadReceiptJson(result.receipt!)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-black/[0.1] dark:border-white/[0.14] text-[#0f172a] dark:text-slate-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                        >
                          <Download className="w-3 h-3" aria-hidden="true" />
                          Receipt
                        </button>
                      )}
                      <a
                        href={`/workbench?m=${encodeURIComponent(result.molecule)}&method=${encodeURIComponent(result.method)}&basis=${encodeURIComponent(result.basis)}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#2563eb]/35 text-[#005fb8] dark:text-[#7dd3fc] hover:bg-[#2563eb]/10"
                      >
                        Open in Workbench
                        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
