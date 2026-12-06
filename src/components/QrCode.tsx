import React, { useMemo } from 'react';

/**
 * Lightweight, self-contained SVG QR-style visual invite matrix for room links.
 * Renders crisp finder patterns + deterministic data modules on a clean light module surface.
 */
export const QrCodeCard: React.FC<{ value: string; size?: number }> = ({ value, size = 108 }) => {
  const grid = useMemo(() => {
    const dim = 21;
    const cells: boolean[][] = Array.from({ length: dim }, () => Array(dim).fill(false));

    const drawFinder = (ox: number, oy: number) => {
      for (let y = 0; y < 7; y++) {
        for (let x = 0; x < 7; x++) {
          const border = x === 0 || x === 6 || y === 0 || y === 6;
          const center = x >= 2 && x <= 4 && y >= 2 && y <= 4;
          cells[oy + y][ox + x] = border || center;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(dim - 7, 0);
    drawFinder(0, dim - 7);

    // Timing patterns
    for (let i = 8; i < dim - 8; i++) {
      cells[6][i] = i % 2 === 0;
      cells[i][6] = i % 2 === 0;
    }

    // Deterministic data hash from invite URL
    let h = 2166136261;
    for (let i = 0; i < value.length; i++) {
      h ^= value.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }

    for (let y = 0; y < dim; y++) {
      for (let x = 0; x < dim; x++) {
        const inTopLeft = x < 8 && y < 8;
        const inTopRight = x >= dim - 8 && y < 8;
        const inBottomLeft = x < 8 && y >= dim - 8;
        if (inTopLeft || inTopRight || inBottomLeft || x === 6 || y === 6) continue;
        h ^= (x * 73856093) ^ (y * 19349663);
        h = Math.imul(h, 16777619);
        cells[y][x] = (Math.abs(h) % 100) < 52;
      }
    }
    return cells;
  }, [value]);

  return (
    <div className="inline-flex flex-col items-center p-2 rounded-xl bg-[#F5F7FF] border border-white/40 shadow-[0_8px_24px_rgba(0,0,0,0.4)] shrink-0">
      <svg width={size} height={size} viewBox="0 0 21 21" shapeRendering="crispEdges" aria-label={`QR Code for ${value}`}>
        <rect width="21" height="21" fill="#F5F7FF" />
        {grid.map((row, y) =>
          row.map((on, x) =>
            on ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#050711" /> : null
          )
        )}
      </svg>
    </div>
  );
};
