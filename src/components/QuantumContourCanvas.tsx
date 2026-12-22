import React, { useEffect, useRef, useState } from 'react';

/**
 * Renders a high-DPI 2D cross-section of a real antibonding pi*(2p_y) orbital slice:
 * psi(x, y, z) = y * exp(-a * ((x + d/2)^2 + y^2 + z^2)) - y * exp(-a * ((x - d/2)^2 + y^2 + z^2))
 * evaluated at user-selected out-of-plane distance z (in Angstroms).
 */
export const QuantumContourCanvas: React.FC<{ className?: string }> = ({ className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zSlice, setZSlice] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cssW = 360;
    const cssH = 204;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const img = ctx.createImageData(w, h);
    const data = img.data;

    const a = 1.65;
    const zTerm = zSlice * zSlice;
    const zAtten = Math.exp(-a * zTerm);
    const evalPsi = (nx: number, ny: number): number => {
      const dx1 = nx + 0.72;
      const dx2 = nx - 0.72;
      const lobeL = ny * Math.exp(-a * (dx1 * dx1 + ny * ny));
      const lobeR = -ny * Math.exp(-a * (dx2 * dx2 + ny * ny));
      return (lobeL + lobeR) * 2.55 * zAtten;
    };

    const levels = [0.08, 0.22, 0.4, 0.62, 0.84];

    for (let py = 0; py < h; py++) {
      const ny = ((py / (h - 1)) * 2 - 1) * 1.48;
      for (let px = 0; px < w; px++) {
        const nx = ((px / (w - 1)) * 2 - 1) * 2.38;
        const v = evalPsi(nx, ny);
        const absV = Math.abs(v);
        const idx = (py * w + px) * 4;

        let r = 10;
        let g = 15;
        let b = 28;

        const gx = Math.abs(((nx + 4) % 0.6) - 0.3);
        const gy = Math.abs(((ny + 4) % 0.6) - 0.3);
        if (gx < 0.008 || gy < 0.008) {
          r += 14;
          g += 19;
          b += 30;
        }

        const glow = Math.min(1, absV * 0.92);
        if (v > 0) {
          r += glow * 26;
          g += glow * 116;
          b += glow * 224;
        } else {
          r += glow * 222;
          g += glow * 64;
          b += glow * 88;
        }

        for (const lv of levels) {
          const dist = Math.abs(absV - lv);
          if (dist < 0.015) {
            const lineAlpha = 1 - dist / 0.015;
            if (v > 0) {
              r += lineAlpha * 115;
              g += lineAlpha * 165;
              b += lineAlpha * 235;
            } else {
              r += lineAlpha * 235;
              g += lineAlpha * 125;
              b += lineAlpha * 135;
            }
          }
        }

        data[idx] = Math.min(255, Math.round(r));
        data[idx + 1] = Math.min(255, Math.round(g));
        data[idx + 2] = Math.min(255, Math.round(b));
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);

    // Nodal planes & nuclei projections scaled cleanly by DPR
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cssW / 2, 10);
    ctx.lineTo(cssW / 2, cssH - 10);
    ctx.moveTo(12, cssH / 2);
    ctx.lineTo(cssW - 12, cssH / 2);
    ctx.stroke();

    const drawNucleus = (x: number, y: number) => {
      const grad = ctx.createRadialGradient(x - 1.5, y - 1.5, 1, x, y, 6);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.6, '#cbd5e1');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0.85)');
      ctx.fillStyle = grad;
      ctx.setLineDash([]);
      ctx.globalAlpha = Math.max(0.28, 1 - zSlice * 0.55);
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    };
    const leftX = (cssW - 1) * ((-0.72 / 2.38 + 1) / 2);
    const rightX = (cssW - 1) * ((0.72 / 2.38 + 1) / 2);
    drawNucleus(leftX, cssH / 2);
    drawNucleus(rightX, cssH / 2);
    ctx.restore();
  }, [zSlice]);

  return (
    <div
      className={`rounded-xl border border-black/[0.1] dark:border-white/[0.14] bg-[#0a0f1c] overflow-hidden shadow-lg ${className}`}
    >
      <canvas
        ref={canvasRef}
        aria-label={`Evaluated 2D antibonding pi-star 2py orbital slice at z = ${zSlice.toFixed(2)} Angstroms`}
        className="w-full h-auto block aspect-[360/204]"
      />
      <div className="px-3 py-2 flex flex-col gap-1.5 text-[10px] font-mono text-[#94a3b8] border-t border-white/[0.08]">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <span className="text-sky-400">● +ψ</span>
            <span className="text-rose-400">● −ψ</span>
          </span>
          <span className="text-emerald-400">π*(2pᵧ) · z = {zSlice.toFixed(2)} Å</span>
        </div>
        <label className="flex items-center gap-2 text-[9.5px] text-slate-400">
          <span className="shrink-0">Slice</span>
          <input
            type="range"
            min={0}
            max={1.0}
            step={0.05}
            value={zSlice}
            onChange={(e) => setZSlice(parseFloat(e.target.value))}
            aria-label="Orbital slice z distance in Angstroms"
            className="w-full h-1 accent-sky-400 cursor-pointer"
          />
          <span className="shrink-0 tabular-nums">{(Math.exp(-1.65 * zSlice * zSlice) * 100).toFixed(0)}%</span>
        </label>
      </div>
    </div>
  );
};
