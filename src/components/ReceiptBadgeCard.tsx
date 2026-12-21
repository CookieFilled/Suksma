import React, { useEffect, useState } from 'react';
import { Download, ShieldAlert, ShieldCheck, ShieldQuestion, Zap } from 'lucide-react';
import {
  ORACLE_KEY_URL,
  downloadReceiptJson,
  verifyReceiptInBrowser,
  type OraclePublicKeyDocument,
  type ReceiptVerifyResult,
  type SignedOracleReceipt,
} from '../utils/oracleReceipt';

let cachedKeyDocPromise: Promise<OraclePublicKeyDocument | null> | null = null;

function fetchOracleKeyDoc(): Promise<OraclePublicKeyDocument | null> {
  if (!cachedKeyDocPromise) {
    cachedKeyDocPromise = fetch(ORACLE_KEY_URL)
      .then((r) => (r.ok ? (r.json() as Promise<OraclePublicKeyDocument>) : null))
      .catch(() => null);
  }
  return cachedKeyDocPromise;
}

interface ReceiptBadgeCardProps {
  receipt: SignedOracleReceipt;
  cacheHit?: boolean;
}

export const ReceiptBadgeCard: React.FC<ReceiptBadgeCardProps> = ({ receipt, cacheHit }) => {
  const [verifyState, setVerifyState] = useState<ReceiptVerifyResult | null>(null);

  useEffect(() => {
    let alive = true;
    setVerifyState(null);
    if (!receipt.signed) {
      setVerifyState({
        valid: false,
        signed: false,
        receipt_id: receipt.receipt_id,
        key_id: receipt.key_id,
        reason: receipt.unsigned_reason || 'Canonical SHA-256 digests only (signing key not set).',
      });
      return;
    }
    void fetchOracleKeyDoc().then(async (doc) => {
      const res = await verifyReceiptInBrowser(receipt, doc?.public_key_jwk);
      if (alive) setVerifyState(res);
    });
    return () => {
      alive = false;
    };
  }, [receipt]);

  const isVerified = Boolean(verifyState?.signed && verifyState.valid);
  const isTampered = Boolean(verifyState?.signed && !verifyState.valid);

  return (
    <div
      data-testid="oracle-receipt-card"
      className={`rounded-md border px-3 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-[11px] font-mono ${
        isVerified
          ? 'border-emerald-500/35 bg-emerald-500/[0.07] dark:bg-emerald-500/[0.1]'
          : isTampered
            ? 'border-rose-500/40 bg-rose-500/[0.08] dark:bg-rose-500/[0.12]'
            : 'border-black/[0.08] dark:border-white/[0.12] bg-black/[0.025] dark:bg-white/[0.03]'
      }`}
    >
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {isVerified ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Ed25519 Verified
            </span>
          ) : isTampered ? (
            <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-300">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Signature Invalid
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold text-[#334155] dark:text-[#cbd5e1]">
              <ShieldQuestion className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
              {verifyState ? 'Digests Only (Unsigned)' : 'Checking Receipt…'}
            </span>
          )}
          <span className="text-[10px] text-[#64748b] dark:text-[#94a3b8]">
            {receipt.receipt_id}
          </span>
          {cacheHit && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[9.5px]">
              <Zap className="w-2.5 h-2.5" aria-hidden="true" />
              Cache Hit
            </span>
          )}
        </div>
        <div className="text-[10px] text-[#64748b] dark:text-[#94a3b8] truncate">
          Molden SHA-256: <span className="text-[#334155] dark:text-[#e2e8f0]">{receipt.molden_sha256.slice(0, 16)}…</span>
          {verifyState?.reason ? ` · ${verifyState.reason}` : ''}
        </div>
      </div>

      <button
        type="button"
        onClick={() => downloadReceiptJson(receipt)}
        title="Download canonical calculation receipt (.suksma-receipt.json)"
        className="ide-btn-secondary shrink-0 inline-flex items-center gap-1 px-2.5 py-1 text-[10.5px] font-mono cursor-pointer"
      >
        <Download className="w-3 h-3 text-[#4285F4]" aria-hidden="true" />
        Receipt JSON
      </button>
    </div>
  );
};
