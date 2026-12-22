import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';

interface PdfPageItem {
  id: string;
  src: string;
  badge: string;
  title: string;
  caption: string;
  alt: string;
  aspect: string;
}

const REPORT_PAGES: PdfPageItem[] = [
  {
    id: 'page-1',
    src: '/images/report-page-1.webp',
    badge: 'Tier 1 · PySCF p.1',
    title: 'Water (H₂O) Summary & Charges',
    caption: 'Real PySCF RHF/sto-3g report header, KPI grid, validation notes, and Mulliken partial charges table.',
    alt: 'Real PySCF scientific PDF page 1 for Water showing energy KPIs, validation notes, and Mulliken partial charges table',
    aspect: 'aspect-[3/4]',
  },
  {
    id: 'page-2',
    src: '/images/report-page-2.webp',
    badge: 'Tier 1 · PySCF p.2',
    title: 'Water 2×2 Matplotlib Plots',
    caption: 'Frontier MO ladder, dual-axis SCF convergence curve, electronic DOS, and Mulliken charge bar chart.',
    alt: 'Real Matplotlib scientific PDF page 2 showing 2x2 grid of Frontier Orbitals, SCF Convergence, Density of States, and Mulliken Charges',
    aspect: 'aspect-[4/3]',
  },
  {
    id: 'page-3',
    src: '/images/report-page-3.webp',
    badge: 'Tier 2 · Offline PDF',
    title: 'Benzene (D₆ₕ) Vector Backup',
    caption: 'Pure client-side PDF 1.4 backup with projected aromatic ring diagram, energies, and MO eigenvalues.',
    alt: 'Real offline vector backup PDF page for Benzene showing projected aromatic ring diagram, energy summary, and Mulliken table',
    aspect: 'aspect-[3/4]',
  },
];

/**
 * Displays actual exported Sūkṣma PDF pages fanned in clean subtle perspective.
 * Click any page to inspect full-size inside a keyboard-accessible lightbox.
 */
export const RealPdfSpread: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') setLightboxIdx((i) => (i === null ? 0 : (i + 1) % REPORT_PAGES.length));
      if (e.key === 'ArrowLeft')
        setLightboxIdx((i) => (i === null ? 0 : (i - 1 + REPORT_PAGES.length) % REPORT_PAGES.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx]);

  const activePage = lightboxIdx !== null ? REPORT_PAGES[lightboxIdx] : null;

  return (
    <div className={className}>
      <div
        className="relative h-[270px] sm:h-[310px] w-full flex items-center justify-center select-none"
        onMouseLeave={() => setHoveredIdx(null)}
        role="group"
        aria-label="Real exported Sūkṣma scientific PDF pages"
      >
        {REPORT_PAGES.map((page, idx) => {
          const isHovered = hoveredIdx === idx;
          const anyHovered = hoveredIdx !== null;
          const spreadFactor = anyHovered ? 1.24 : 1;
          const baseX = (idx - 1) * 96 * spreadFactor;
          const baseRot = (idx - 1) * 8.5 * (anyHovered ? 1.12 : 1);
          const baseY = idx === 1 ? -10 : 8;
          const targetX = isHovered ? (idx - 1) * 108 : baseX;
          const targetY = isHovered ? -18 : baseY;
          const targetRot = isHovered ? 0 : baseRot;
          const targetScale = isHovered ? 1.07 : idx === 1 ? 1.02 : 0.94;
          const zIndex = isHovered ? 30 : idx === 1 ? 20 : 10 + idx;

          return (
            <motion.button
              key={page.id}
              type="button"
              data-testid={`pdf-spread-card-${idx + 1}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onFocus={() => setHoveredIdx(idx)}
              onBlur={() => setHoveredIdx(null)}
              onClick={() => setLightboxIdx(idx)}
              initial={false}
              animate={{
                x: targetX,
                y: targetY,
                rotate: targetRot,
                scale: targetScale,
              }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              style={{ zIndex }}
              className="group absolute w-[156px] sm:w-[184px] rounded-lg overflow-hidden bg-white border border-black/15 shadow-[0_18px_40px_-14px_rgba(15,23,42,0.55)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4285F4]"
              aria-label={`Open full preview of ${page.title}`}
            >
              <img
                src={page.src}
                alt={page.alt}
                loading="lazy"
                className="w-full h-[186px] sm:h-[214px] block object-cover object-top"
              />
              <div className="px-2 py-1.5 bg-slate-900/92 text-white flex items-center justify-between gap-1 text-[9.5px] font-mono">
                <span className="truncate">{page.badge}</span>
                <Maximize2 className="w-2.5 h-2.5 shrink-0 opacity-75 group-hover:opacity-100" aria-hidden="true" />
              </div>
            </motion.button>
          );
        })}
      </div>
      <p className="mt-2 text-center text-[10.5px] font-mono text-[#5c6370] dark:text-[#94a3b8]">
        Actual exported PDFs (hover to fan · click any page to inspect full size)
      </p>

      <AnimatePresence>
        {activePage && lightboxIdx !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setLightboxIdx(null)}
            role="dialog"
            aria-modal="true"
            aria-label={activePage.title}
            data-testid="pdf-lightbox-modal"
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.22 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl w-full max-h-[92vh] rounded-2xl border border-white/15 bg-[#0f172a] overflow-hidden shadow-2xl flex flex-col"
            >
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10.5px] font-mono text-sky-400">{activePage.badge}</div>
                  <div className="text-sm font-display font-semibold text-white truncate">
                    {activePage.title}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label="Previous PDF page"
                    onClick={() =>
                      setLightboxIdx((lightboxIdx - 1 + REPORT_PAGES.length) % REPORT_PAGES.length)
                    }
                    className="p-1.5 rounded-md border border-white/15 text-white hover:bg-white/10 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <span className="text-[11px] font-mono text-slate-300 px-1 tabular-nums">
                    {lightboxIdx + 1}/{REPORT_PAGES.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Next PDF page"
                    onClick={() => setLightboxIdx((lightboxIdx + 1) % REPORT_PAGES.length)}
                    className="p-1.5 rounded-md border border-white/15 text-white hover:bg-white/10 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Close PDF preview"
                    onClick={() => setLightboxIdx(null)}
                    className="p-1.5 rounded-md border border-white/15 text-white hover:bg-white/10 cursor-pointer ml-1"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto bg-[#0b101d] p-4 flex items-center justify-center">
                <img
                  src={activePage.src}
                  alt={activePage.alt}
                  className="max-h-[74vh] w-auto rounded-md bg-white shadow-xl"
                />
              </div>
              <div className="px-4 py-2.5 border-t border-white/10 text-[11px] font-mono text-slate-300">
                {activePage.caption}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
