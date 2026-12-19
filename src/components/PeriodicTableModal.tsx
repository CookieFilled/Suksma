import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Search, X } from 'lucide-react';
import { ELEMENTS, type ElementCategory, type ElementRecord } from '../quantum/elements';
import { useMotionEngine } from '../motion/SmoothScrollProvider';

interface PeriodicTableModalProps {
  open: boolean;
  selectedSymbol?: string;
  onClose: () => void;
  onSelectTarget: (targetId: string, spin?: number) => void;
}

const CATEGORY_LABELS: Array<{ id: 'all' | ElementCategory; label: string }> = [
  { id: 'all', label: 'All 118' },
  { id: 'reactive-nonmetal', label: 'Nonmetals' },
  { id: 'halogen', label: 'Halogens' },
  { id: 'noble-gas', label: 'Noble Gases' },
  { id: 'metalloid', label: 'Metalloids' },
  { id: 'alkali-metal', label: 'Alkali' },
  { id: 'alkaline-earth', label: 'Alkaline Earth' },
  { id: 'post-transition', label: 'Post-Transition' },
  { id: 'transition-metal', label: 'Transition Metals' },
  { id: 'lanthanide', label: 'Lanthanides' },
  { id: 'actinide', label: 'Actinides' },
];

const CATEGORY_BADGE: Record<ElementCategory, string> = {
  'reactive-nonmetal':
    'border-sky-300/80 bg-sky-50 text-sky-900 dark:border-cyan-800/70 dark:bg-cyan-950/50 dark:text-cyan-100',
  'noble-gas':
    'border-teal-300/80 bg-teal-50 text-teal-900 dark:border-teal-800/70 dark:bg-teal-950/50 dark:text-teal-100',
  'alkali-metal':
    'border-rose-300/80 bg-rose-50 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-100',
  'alkaline-earth':
    'border-emerald-300/80 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-100',
  metalloid:
    'border-cyan-300/80 bg-cyan-50 text-cyan-900 dark:border-cyan-800/70 dark:bg-cyan-950/40 dark:text-cyan-100',
  halogen:
    'border-lime-300/80 bg-lime-50 text-lime-900 dark:border-lime-800/70 dark:bg-lime-950/40 dark:text-lime-100',
  'transition-metal':
    'border-amber-300/80 bg-amber-50 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-100',
  'post-transition':
    'border-slate-300 bg-slate-100 text-slate-900 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100',
  lanthanide:
    'border-pink-300/80 bg-pink-50 text-pink-900 dark:border-pink-800/70 dark:bg-pink-950/40 dark:text-pink-100',
  actinide:
    'border-orange-300/80 bg-orange-50 text-orange-900 dark:border-orange-800/70 dark:bg-orange-950/40 dark:text-orange-100',
};

export const PeriodicTableModal: React.FC<PeriodicTableModalProps> = ({
  open,
  selectedSymbol,
  onClose,
  onSelectTarget,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | ElementCategory>('all');
  const [mode, setMode] = useState<'atom' | 'dimer' | 'hydride'>('atom');
  const [hovered, setHovered] = useState<ElementRecord | null>(null);
  const { setScrollLocked } = useMotionEngine();

  useEffect(() => {
    setScrollLocked(open);
    if (!open) return () => setScrollLocked(false);
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      setScrollLocked(false);
      prevFocus?.focus?.();
    };
  }, [open, onClose, setScrollLocked]);

  const normalizedQuery = query.trim().toLowerCase();

  const matches = useMemo(() => {
    const set = new Set<number>();
    for (const el of ELEMENTS) {
      const catMatch = category === 'all' || el.category === category;
      const qMatch =
        !normalizedQuery ||
        el.symbol.toLowerCase().includes(normalizedQuery) ||
        el.name.toLowerCase().includes(normalizedQuery) ||
        String(el.z) === normalizedQuery;
      if (catMatch && qMatch) set.add(el.z);
    }
    return set;
  }, [category, normalizedQuery]);

  const activeInspect =
    hovered ||
    ELEMENTS.find((e) => e.symbol.toLowerCase() === (selectedSymbol || '').toLowerCase()) ||
    ELEMENTS[25]; // Fe default preview

  const handleElementClick = (el: ElementRecord) => {
    if (mode === 'dimer') {
      onSelectTarget(`${el.symbol}2`, undefined);
    } else if (mode === 'hydride') {
      onSelectTarget(`${el.symbol}H`, undefined);
    } else {
      onSelectTarget(el.symbol, el.twoS);
    }
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Periodic Table of Elements (Z=1 to Z=118)"
            data-lenis-prevent
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-6xl max-h-[90vh] overflow-y-auto bg-[#ffffff] dark:bg-[#1e1e1e] border border-[#cecece] dark:border-[#3c3c3c] rounded-md p-5 text-[#1f2328] dark:text-[#cccccc] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header row */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-[#e5e5e5] dark:border-[#2b2b2b]">
              <div>
                <h2 className="text-base font-display font-semibold tracking-tight text-[#0f172a] dark:text-[#ffffff]">
                  Periodic Table Element Selector (Z = 1 to 118)
                </h2>
                <p className="text-xs font-mono text-[#616670] dark:text-[#858585] mt-0.5">
                  All-electron STO-3G / 6-31G* (Z=1..36); Valence ECP / def2-SVP+TZVP (Z=37..118).
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close periodic table"
                className="p-1.5 rounded bg-[#f8f8f8] dark:bg-[#252526] border border-[#cecece] dark:border-[#3c3c3c] text-[#616670] hover:text-[#0f172a] dark:text-[#cccccc] dark:hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter & Builder Mode Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-[#e5e5e5] dark:border-[#2b2b2b]">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-[#858585] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search symbol, name, or Z..."
                  aria-label="Search elements"
                  className="ide-input w-full pl-8 pr-3 py-1 text-xs font-mono"
                />
              </div>

              <div className="inline-flex flex-wrap items-center rounded-[4px] border border-[#cecece] dark:border-[#3c3c3c] bg-[#f8f8f8] dark:bg-[#252526] p-0.5">
                {(['atom', 'dimer', 'hydride'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`px-2.5 py-1 text-xs font-mono rounded-[3px] transition-colors cursor-pointer ${
                      mode === m
                        ? 'bg-[#005fb8] dark:bg-[#0078d4] text-white'
                        : 'text-[#616670] dark:text-[#cccccc] hover:bg-[#e8e8e8] dark:hover:bg-[#2a2d2e]'
                    }`}
                  >
                    {m === 'atom' ? 'Single Atom (X)' : m === 'dimer' ? 'Dimer (X2)' : 'Hydride (XH)'}
                  </button>
                ))}
              </div>
            </div>

            {/* Category Filters */}
            <div className="flex flex-wrap items-center gap-1 py-2.5">
              {CATEGORY_LABELS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`px-2.5 py-1 text-[11px] font-mono rounded-[3px] border transition-colors cursor-pointer ${
                    category === cat.id
                      ? 'bg-[#005fb8] dark:bg-[#0078d4] border-transparent text-white'
                      : 'bg-[#f8f8f8] dark:bg-[#252526] border-[#cecece] dark:border-[#3c3c3c] text-[#616670] dark:text-[#cccccc] hover:bg-[#e8e8e8] dark:hover:bg-[#2a2d2e]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Live Hovered / Selected Element Inspector */}
            <div className="mb-4 py-3 border-y border-black/[0.06] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-md border flex flex-col items-center justify-center font-mono ${CATEGORY_BADGE[activeInspect.category]}`}
                >
                  <span className="text-[9px] leading-none opacity-80">{activeInspect.z}</span>
                  <span className="text-sm font-bold leading-tight">{activeInspect.symbol}</span>
                </div>
                <div>
                  <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                    {activeInspect.name} ({activeInspect.symbol})
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Mass {activeInspect.mass.toFixed(3)} u · Config {activeInspect.valenceConfig}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                <span>Ground 2S+1: {activeInspect.twoS + 1}</span>
                <span>r_cov: {activeInspect.covalentRadiusAng.toFixed(2)} A</span>
                <span>
                  {activeInspect.ecpCoreElectrons > 0
                    ? `Valence ECP (${activeInspect.z - activeInspect.ecpCoreElectrons} active e-)`
                    : `All-Electron (${activeInspect.z} e-)`}
                </span>
              </div>
            </div>

            {/* 18-Column IUPAC Grid */}
            <div className="overflow-x-auto pb-2">
              <div
                className="grid gap-1 min-w-[820px]"
                style={{
                  gridTemplateColumns: 'repeat(18, minmax(0, 1fr))',
                  gridTemplateRows: 'repeat(10, minmax(46px, auto))',
                }}
              >
                {ELEMENTS.map((el) => {
                  const isMatch = matches.has(el.z);
                  const isSelected =
                    (selectedSymbol || '').toLowerCase() === el.symbol.toLowerCase();
                  return (
                    <button
                      key={el.z}
                      type="button"
                      onClick={() => handleElementClick(el)}
                      onMouseEnter={() => setHovered(el)}
                      onFocus={() => setHovered(el)}
                      style={{
                        gridRow: el.gridRow,
                        gridColumn: el.gridCol,
                      }}
                      title={`${el.z} ${el.name} (${el.symbol}) - ${el.valenceConfig}`}
                      className={`p-1 rounded border text-left transition-all duration-150 ${
                        CATEGORY_BADGE[el.category]
                      } ${
                        isSelected
                          ? 'ring-2 ring-sky-600 dark:ring-cyan-400 scale-[1.03] z-10'
                          : 'hover:scale-105 hover:z-10'
                      } ${isMatch ? 'opacity-100' : 'opacity-20'}`}
                    >
                      <div className="text-[9px] font-mono leading-none opacity-80">{el.z}</div>
                      <div className="text-xs font-mono font-bold leading-tight mt-0.5">
                        {el.symbol}
                      </div>
                      <div className="text-[8px] truncate opacity-75">{el.name}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
