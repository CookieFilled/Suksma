import React, { useEffect, useRef } from 'react';

/**
 * Renders a genuine mathematical 2D pi-orbital wavefunction contour slice:
 * psi(x, y) = 2p_x(x - d/2, y) - 2p_x(x + d/2, y) on a high-DPI Canvas
 * using smooth diverging cobalt/crimson fills and sharp marching-isoline bands.
 */
export const QuantumContourCanvas: React.FC<{ className?: string }> = ({ className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 440;
    const h = 250;
    canvas.width = w;
    canvas.height = h;

    const img = ctx.createImageData(w, h);
    const data = img.data;

    // Evaluate real antibonding pi* planar orbital slice (4 lobes with crisp nodal axes)
    const evalPsi = (nx: number, ny: number): number => {
      const a = 1.65;
      const dx1 = nx + 0.72;
      const dx2 = nx - 0.72;
      const lobeL = ny * Math.exp(-a * (dx1 * dx1 + ny * ny));
      const lobeR = -ny * Math.exp(-a * (dx2 * dx2 + ny * ny));
      return (lobeL + lobeR) * 2.55;
    };

    const levels = [0.08, 0.22, 0.4, 0.62, 0.84];

    for (let py = 0; py < h; py++) {
      const ny = ((py / (h - 1)) * 2 - 1) * 1.48;
      for (let px = 0; px < w; px++) {
        const nx = ((px / (w - 1)) * 2 - 1) * 2.38;
        const v = evalPsi(nx, ny);
        const absV = Math.abs(v);
        const idx = (py * w + px) * 4;

        // Deep obsidian slate base
        let r = 10;
        let g = 15;
        let b = 28;

        // Subtle coordinate grid hairlines
        const gx = Math.abs(((nx + 4) % 0.6) - 0.3);
        const gy = Math.abs(((ny + 4) % 0.6) - 0.3);
        if (gx < 0.008 || gy < 0.008) {
          r += 14;
          g += 19;
          b += 30;
        }

        // Smooth volumetric phase field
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

        // Sharp contour isolines
        for (const lv of levels) {
          const dist = Math.abs(absV - lv);
          if (dist < 0.016) {
            const lineAlpha = 1 - dist / 0.016;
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

    // Draw subtle vertical/horizontal nodal planes and nuclei markers
    ctx.save();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(w / 2, 12);
    ctx.lineTo(w / 2, h - 12);
    ctx.moveTo(14, h / 2);
    ctx.lineTo(w - 14, h / 2);
    ctx.stroke();

    // Two glossy nuclei points representing C=C / O=O bond axis
    const drawNucleus = (x: number, y: number) => {
      const grad = ctx.createRadialGradient(x - 1.5, y - 1.5, 1, x, y, 7);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.6, '#cbd5e1');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0.85)');
      ctx.fillStyle = grad;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    const leftX = ((w - 1) * ((-0.72 / 2.38 + 1) / 2));
    const rightX = ((w - 1) * ((0.72 / 2.38 + 1) / 2));
    drawNucleus(leftX, h / 2);
    drawNucleus(rightX, h / 2);
    ctx.restore();
  }, []);

  return (
    <div className={`rounded-xl border border-black/[0.1] dark:border-white/[0.14] bg-[#0a0f1c] overflow-hidden shadow-lg ${className}`}>
      <canvas
        ref={canvasRef}
        aria-label="Evaluated 2D pi-star molecular orbital contour slice showing positive sapphire and negative crimson phases"
        className="w-full h-auto block"
      />
      <div className="px-3 py-2 flex items-center justify-between text-[10px] font-mono text-[#94a3b8] border-t border-white/[0.08]">
        <span className="inline-flex items-center gap-2">
          <span className="text-sky-400">● +ψ</span>
          <span className="text-rose-400">● −ψ</span>
        </span>
        <span className="text-emerald-400">π* slice · z = 0.00 Å</span>
      </div>
    </div>
  );
};
