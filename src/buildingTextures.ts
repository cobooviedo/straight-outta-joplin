export interface FacadeSpec {
  id: string;
  baseHex: string;
  altHex: string;
  mortarHex: string;
  trimHex: string;
  cols: number;
  rows: number;
  arched?: boolean;
  modernRibbon?: boolean;
}

export const FACADE_SPECS: FacadeSpec[] = [
  {
    id: 'facade-brick-red',
    baseHex: '#9a4636',
    altHex: '#84382a',
    mortarHex: '#b8aa99',
    trimHex: '#cfc3b0',
    cols: 4,
    rows: 4,
  },
  {
    id: 'facade-limestone',
    baseHex: '#cbb89b',
    altHex: '#bca789',
    mortarHex: '#9d8c73',
    trimHex: '#dfd3bf',
    cols: 3,
    rows: 4,
    arched: true,
  },
  {
    id: 'facade-concrete',
    baseHex: '#8e959c',
    altHex: '#7d858e',
    mortarHex: '#636a73',
    trimHex: '#b8bec4',
    cols: 2,
    rows: 4,
    modernRibbon: true,
  },
  {
    id: 'facade-sandstone',
    baseHex: '#b68a63',
    altHex: '#a37750',
    mortarHex: '#c7b59e',
    trimHex: '#d9ccb8',
    cols: 4,
    rows: 4,
  },
  {
    id: 'facade-dark-brick',
    baseHex: '#5e4b47',
    altHex: '#4f3e3b',
    mortarHex: '#7c706b',
    trimHex: '#968b85',
    cols: 4,
    rows: 4,
  },
  {
    id: 'facade-stucco',
    baseHex: '#d2c6b3',
    altHex: '#c5b8a4',
    mortarHex: '#b5a792',
    trimHex: '#ebe4d8',
    cols: 3,
    rows: 4,
  },
];

function seededRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Generates a realistic seamless 128x128 architectural wall facade ImageData
 * with brick/block courses, weathering grain, stone floor ledges, and sunlit
 * multi-pane recessed windows.
 */
export function buildFacadeImageData(spec: FacadeSpec): ImageData {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base wall color
  ctx.fillStyle = spec.baseHex;
  ctx.fillRect(0, 0, size, size);

  // Masonry / panel courses
  if (spec.modernRibbon) {
    // Clean architectural concrete panels with fine joints
    ctx.strokeStyle = spec.mortarHex;
    ctx.lineWidth = 1;
    for (let y = 0; y < size; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(size, y + 0.5);
      ctx.stroke();
    }
    for (let x = 0; x < size; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, size);
      ctx.stroke();
    }
  } else {
    // Brick / ashlar stone running bond
    const rowH = spec.id === 'facade-limestone' ? 12 : 8;
    const brickW = spec.id === 'facade-limestone' ? 24 : 16;
    for (let y = 0; y < size; y += rowH) {
      const rowIdx = Math.floor(y / rowH);
      const offset = rowIdx % 2 === 0 ? 0 : brickW / 2;
      for (let x = -brickW; x < size + brickW; x += brickW) {
        const r = seededRand(x * 0.37 + y * 1.13 + spec.cols * 7);
        if (r > 0.55) {
          ctx.fillStyle = spec.altHex;
          ctx.fillRect(x + offset + 1, y + 1, brickW - 2, rowH - 2);
        }
      }
      ctx.fillStyle = spec.mortarHex;
      ctx.globalAlpha = 0.32;
      ctx.fillRect(0, y, size, 1);
      ctx.globalAlpha = 1;
    }
  }

  // Subtle surface weathering & grit so walls don't look plastic
  for (let i = 0; i < 360; i++) {
    const gx = Math.floor(seededRand(i * 3.1 + spec.rows) * size);
    const gy = Math.floor(seededRand(i * 7.7 + spec.cols) * size);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Story bands & windows
  const cellW = size / spec.cols;
  const cellH = size / spec.rows;

  for (let r = 0; r < spec.rows; r++) {
    const bandY = r * cellH;

    // Horizontal stone cornice / belt course between floors
    ctx.fillStyle = spec.trimHex;
    ctx.fillRect(0, bandY, size, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, bandY + 3, size, 1.5);

    if (spec.modernRibbon) {
      // Wide commercial glass ribbon window with vertical mullions & sky gradient
      const wy = bandY + 9;
      const wh = cellH - 15;
      const g = ctx.createLinearGradient(0, wy, 0, wy + wh);
      g.addColorStop(0, '#5d86a8');
      g.addColorStop(0.55, '#2b4257');
      g.addColorStop(1, '#1b2836');
      ctx.fillStyle = g;
      ctx.fillRect(4, wy, size - 8, wh);

      // Subtle diagonal daylight reflections
      ctx.fillStyle = 'rgba(220,240,255,0.16)';
      for (let rx = 10; rx < size; rx += 30) {
        ctx.beginPath();
        ctx.moveTo(rx, wy);
        ctx.lineTo(rx + 9, wy);
        ctx.lineTo(rx - 1, wy + wh);
        ctx.lineTo(rx - 10, wy + wh);
        ctx.closePath();
        ctx.fill();
      }

      // Dark aluminum mullions
      ctx.fillStyle = '#252b33';
      ctx.fillRect(4, wy, size - 8, 2);
      ctx.fillRect(4, wy + wh - 2, size - 8, 2);
      for (let mx = 4; mx < size - 4; mx += 16) {
        ctx.fillRect(mx, wy, 2, wh);
      }
      continue;
    }

    for (let c = 0; c < spec.cols; c++) {
      const cx = c * cellW;
      const padX = Math.max(5, Math.round(cellW * 0.22));
      const winW = Math.round(cellW - padX * 2);
      const winH = Math.round(cellH - 12);
      const wx = Math.round(cx + padX);
      const wy = Math.round(bandY + 7);

      // Recessed outer shadow frame
      ctx.fillStyle = 'rgba(15,18,24,0.45)';
      ctx.fillRect(wx - 1, wy - 1, winW + 2, winH + 2);

      // Stone lintel & sill
      ctx.fillStyle = spec.trimHex;
      ctx.fillRect(wx - 2, wy - 3, winW + 4, 3);
      ctx.fillRect(wx - 2, wy + winH, winW + 4, 2.5);

      // Glass gradient (mix of cool daylight sky reflection & warm cozy lit interior)
      const litSeed = seededRand(r * 19.3 + c * 7.1 + spec.cols);
      const g = ctx.createLinearGradient(0, wy, 0, wy + winH);
      if (litSeed > 0.78) {
        g.addColorStop(0, '#c8b48e');
        g.addColorStop(0.55, '#6e5e46');
        g.addColorStop(1, '#2f2920');
      } else {
        g.addColorStop(0, '#6a90b0');
        g.addColorStop(0.45, '#2b3e50');
        g.addColorStop(1, '#18222c');
      }
      ctx.fillStyle = g;
      if (spec.arched) {
        ctx.beginPath();
        ctx.roundRect(wx, wy, winW, winH, [winW * 0.45, winW * 0.45, 0, 0]);
        ctx.fill();
      } else {
        ctx.fillRect(wx, wy, winW, winH);
      }

      // Diagonal glass glare highlight
      ctx.fillStyle = 'rgba(230,244,255,0.22)';
      ctx.beginPath();
      ctx.moveTo(wx + 2, wy + 2);
      ctx.lineTo(wx + winW * 0.55, wy + 2);
      ctx.lineTo(wx + 2, wy + winH * 0.65);
      ctx.closePath();
      ctx.fill();

      // Sash window frame & cross mullions
      ctx.strokeStyle = '#1f252d';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(wx, wy, winW, winH);
      ctx.fillStyle = '#252b34';
      ctx.fillRect(wx, wy + Math.floor(winH * 0.5), winW, 1.5);
      ctx.fillRect(wx + Math.floor(winW * 0.5), wy, 1, winH);
    }
  }

  return ctx.getImageData(0, 0, size, size);
}

/**
 * Generates a weathered dark tar/gravel flat rooftop texture (zero windows on roofs!).
 */
export function buildRoofImageData(): ImageData {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5c5f63';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 420; i++) {
    const x = Math.floor(seededRand(i * 4.3) * size);
    const y = Math.floor(seededRand(i * 9.1) * size);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }
  // Subtle tar seam
  ctx.fillStyle = 'rgba(25,28,32,0.35)';
  ctx.fillRect(0, 31, size, 2);
  return ctx.getImageData(0, 0, size, size);
}
