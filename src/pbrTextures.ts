import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeSmooth(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export interface RoadPbrMaps {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

/**
 * Convert a grayscale height canvas into a tangent-space normal map via Sobel gradient.
 * Gives brick mortar, limestone sills, and Missouri road cracks real 3D lighting relief!
 */
function heightToNormalCanvas(src: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const srcCtx = src.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;
  const [dst, dstCtx] = makeCanvas(w, h);
  const out = dstCtx.createImageData(w, h);

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      out.data[i] = Math.max(0, Math.min(255, Math.round((-dx * inv * 0.5 + 0.5) * 255)));
      out.data[i + 1] = Math.max(0, Math.min(255, Math.round((-dy * inv * 0.5 + 0.5) * 255)));
      out.data[i + 2] = Math.max(0, Math.min(255, Math.round((inv * 0.5 + 0.5) * 255)));
      out.data[i + 3] = 255;
    }
  }
  dstCtx.putImageData(out, 0, 0);
  return dst;
}

export function createMissouriSkyTexture(era: '2010' | '2026'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (era === '2026') {
    // Crisp, clear Missouri daylight blue sky — zero blinding white horizon glare!
    grad.addColorStop(0.0, '#1e5294');
    grad.addColorStop(0.24, '#3674b8');
    grad.addColorStop(0.45, '#689fd1');
    grad.addColorStop(0.55, '#a8cbe6'); // clean pale atmospheric horizon
    grad.addColorStop(0.62, '#9fb6c9');
    grad.addColorStop(1.0, '#6a746c');
  } else {
    // Moody, humid 2010 pre-storm Missouri late afternoon
    grad.addColorStop(0.0, '#3a4a5e');
    grad.addColorStop(0.28, '#58697a');
    grad.addColorStop(0.48, '#828e96');
    grad.addColorStop(0.57, '#a8aa9e');
    grad.addColorStop(0.68, '#8f8c7d');
    grad.addColorStop(1.0, '#5a584f');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2 - 4);
  g.addColorStop(0, 'rgba(6, 8, 10, 0.78)');
  g.addColorStop(0.55, 'rgba(6, 8, 10, 0.42)');
  g.addColorStop(1, 'rgba(6, 8, 10, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Weathered, cracked grey-charcoal Missouri asphalt with mineral aggregate,
 * tar-sealed cracks, subtle patches, worn tire tracks, and faded lane paint.
 */
export function createWetRoadPbrMaps(): RoadPbrMaps {
  const size = 256;
  const [ac, actx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);

  // Sun-bleached weathered grey-charcoal asphalt (no slick black cartoon ribbon)
  actx.fillStyle = '#484c52';
  actx.fillRect(0, 0, size, size);
  // Roughness: mostly dry gritty matte (~0.88 -> 224)
  rctx.fillStyle = 'rgb(224,224,224)';
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, size, size);

  // Coarse limestone aggregate speckle
  for (let i = 0; i < 6200; i++) {
    const x = Math.floor(hash(i * 1.7) * size);
    const y = Math.floor(hash(i * 3.1) * size);
    const v = 54 + Math.floor(hash(i * 5.9) * 38);
    const warm = Math.floor(hash(i * 2.3) * 5);
    actx.fillStyle = `rgb(${v + warm},${v + warm - 1},${v - 2})`;
    actx.fillRect(x, y, 2, 2);

    const bv = 88 + Math.floor(hash(i * 7.3) * 80);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  // Asphalt patch repairs (darker sealed rectangles)
  for (let i = 0; i < 3; i++) {
    const px = 26 + hash(i * 13.7) * 160;
    const py = hash(i * 23.1) * 180;
    const pw = 24 + hash(i * 4.3) * 44;
    const ph = 32 + hash(i * 8.9) * 56;
    actx.fillStyle = 'rgba(42,45,49,0.58)';
    actx.fillRect(px, py, pw, ph);
    actx.strokeStyle = 'rgba(20,21,24,0.65)';
    actx.lineWidth = 2;
    actx.strokeRect(px, py, pw, ph);
    rctx.fillStyle = 'rgb(176,176,176)';
    rctx.fillRect(px, py, pw, ph);
  }

  // Subtle longitudinal tire-wear tracks (slightly smoother & darker)
  for (const laneX of [58, 92, 164, 198]) {
    const tg = actx.createLinearGradient(laneX - 14, 0, laneX + 14, 0);
    tg.addColorStop(0, 'rgba(30,32,35,0)');
    tg.addColorStop(0.5, 'rgba(30,32,35,0.28)');
    tg.addColorStop(1, 'rgba(30,32,35,0)');
    actx.fillStyle = tg;
    actx.fillRect(laneX - 14, 0, 28, size);

    rctx.fillStyle = 'rgba(182,182,182,0.45)';
    rctx.fillRect(laneX - 10, 0, 20, size);
  }

  // Subtle oil/damp stains near road edges & occasional faint sheen
  for (let i = 0; i < 10; i++) {
    const px = hash(i * 5.7) * size;
    const py = hash(i * 11.3) * size;
    const rx = 18 + hash(i * 2.9) * 34;
    const ry = 26 + hash(i * 7.1) * 52;
    const rg = rctx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    rg.addColorStop(0, 'rgba(128,128,128,0.42)');
    rg.addColorStop(1, 'rgba(224,224,224,0)');
    rctx.save();
    rctx.translate(px, py);
    rctx.scale(1, ry / rx);
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.arc(0, 0, rx, 0, Math.PI * 2);
    rctx.fill();
    rctx.restore();
  }

  // Tar-sealed Missouri road cracks
  actx.strokeStyle = 'rgba(20,21,24,0.72)';
  bctx.strokeStyle = 'rgb(42,42,42)';
  rctx.strokeStyle = 'rgb(140,140,140)';
  for (let c = 0; c < 11; c++) {
    let cx = hash(c * 17.3) * size;
    let cy = hash(c * 31.1) * size;
    const steps = 4 + Math.floor(hash(c * 5.2) * 5);
    actx.lineWidth = 1.4;
    bctx.lineWidth = 1.8;
    rctx.lineWidth = 2.0;
    actx.beginPath(); bctx.beginPath(); rctx.beginPath();
    actx.moveTo(cx, cy); bctx.moveTo(cx, cy); rctx.moveTo(cx, cy);
    for (let s = 1; s <= steps; s++) {
      cx += (hash(c * 9 + s * 7.1) - 0.5) * 28;
      cy += (hash(c * 4 + s * 11.7) - 0.35) * 24;
      actx.lineTo(cx, cy); bctx.lineTo(cx, cy); rctx.lineTo(cx, cy);
    }
    actx.stroke(); bctx.stroke(); rctx.stroke();
  }

  // Dirt & grit darkening along outer curb gutters
  const gutterL = actx.createLinearGradient(0, 0, 22, 0);
  gutterL.addColorStop(0, 'rgba(34,30,24,0.52)');
  gutterL.addColorStop(1, 'rgba(34,30,24,0)');
  actx.fillStyle = gutterL; actx.fillRect(0, 0, 22, size);
  const gutterR = actx.createLinearGradient(size, 0, size - 22, 0);
  gutterR.addColorStop(0, 'rgba(34,30,24,0.52)');
  gutterR.addColorStop(1, 'rgba(34,30,24,0)');
  actx.fillStyle = gutterR; actx.fillRect(size - 22, 0, 22, size);

  // Faded outer white shoulder lines (chipped paint)
  for (let y = 0; y < size; y += 6) {
    if (hash(y * 1.9 + 5) > 0.16) {
      actx.fillStyle = 'rgba(202,205,204,0.68)';
      actx.fillRect(11, y, 4, 5);
    }
    if (hash(y * 2.3 + 9) > 0.16) {
      actx.fillStyle = 'rgba(202,205,204,0.68)';
      actx.fillRect(size - 15, y, 4, 5);
    }
  }

  // Faded double-yellow Midwest center lines
  for (let y = 0; y < size; y += 6) {
    if (hash(y * 1.3 + 2) > 0.12) {
      actx.fillStyle = 'rgba(196,162,72,0.78)';
      actx.fillRect(size / 2 - 6, y, 4, 5);
    }
    if (hash(y * 1.7 + 7) > 0.12) {
      actx.fillStyle = 'rgba(196,162,72,0.78)';
      actx.fillRect(size / 2 + 2, y, 4, 5);
    }
  }

  const nc = heightToNormalCanvas(bc, 3.2);
  return {
    map: finalizeSmooth(ac, 1, 1, true),
    roughnessMap: finalizeSmooth(rc, 1, 1, false),
    bumpMap: finalizeSmooth(bc, 1, 1, false),
    normalMap: finalizeSmooth(nc, 1, 1, false),
  };
}

/**
 * Gritty weathered Midwest ground grass/dirt/dry-weed texture so open lots
 * and horizon ground never read as a flat solid polygon.
 */
export function createGroundTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#4e543f';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 40; i++) {
    const x = hash(i * 3.7) * size;
    const y = hash(i * 9.1) * size;
    const rad = 18 + hash(i * 5.3) * 42;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
    const tone = i % 3 === 0 ? 'rgba(92,86,62,0.28)' : i % 3 === 1 ? 'rgba(58,68,46,0.32)' : 'rgba(104,96,72,0.2)';
    g.addColorStop(0, tone);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 3800; i++) {
    const x = Math.floor(hash(i * 2.1) * size);
    const y = Math.floor(hash(i * 4.9) * size);
    const shade = hash(i * 6.7);
    ctx.fillStyle = shade > 0.65 ? 'rgba(116,112,82,0.35)' : shade > 0.3 ? 'rgba(54,64,42,0.32)' : 'rgba(42,38,28,0.28)';
    ctx.fillRect(x, y, 2, 2);
  }
  return finalizeSmooth(c, 160, 160, true);
}

export interface FacadePbrMaps {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
}

/**
 * Desaturated, weathered Midwest brick/limestone/concrete PBR facades with
 * realistic ground-level grime/water staining and dark reflective glass windows.
 */
export function createFacadePbrMaps(
  baseHex: string,
  altHex: string,
  trimHex: string,
  cols: number,
  rows: number,
  seed: number,
  modernGlass = false,
): FacadePbrMaps {
  const size = 256;
  const [ac, actx] = makeCanvas(size, size);
  const [ec, ectx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const [mc, mctx] = makeCanvas(size, size);

  actx.fillStyle = baseHex;
  actx.fillRect(0, 0, size, size);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(145,145,145)';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(232,232,232)';
  rctx.fillRect(0, 0, size, size);
  mctx.fillStyle = 'rgb(10,10,10)'; // brick/limestone is matte non-metal
  mctx.fillRect(0, 0, size, size);

  // Brick/stone running-bond courses
  if (!modernGlass) {
    const rowH = 12;
    const brickW = 28;
    for (let y = 0; y < size; y += rowH) {
      const off = (y / rowH) % 2 === 0 ? 0 : brickW / 2;
      for (let x = -brickW; x < size + brickW; x += brickW) {
        const r = hash(x * 0.4 + y * 1.1 + seed);
        if (r > 0.46) {
          actx.fillStyle = altHex;
          actx.fillRect(x + off + 1, y + 1, brickW - 2, rowH - 2);
        } else if (r < 0.12) {
          actx.fillStyle = 'rgba(26,22,20,0.22)';
          actx.fillRect(x + off + 1, y + 1, brickW - 2, rowH - 2);
        }
        bctx.fillStyle = 'rgb(168,168,168)';
        bctx.fillRect(x + off + 1, y + 1, brickW - 2, rowH - 2);
      }
      actx.fillStyle = 'rgba(28,24,20,0.26)';
      actx.fillRect(0, y, size, 1.5);
      bctx.fillStyle = 'rgb(90,90,90)';
      bctx.fillRect(0, y, size, 1.5);
    }
  } else {
    actx.strokeStyle = 'rgba(18,22,26,0.32)';
    actx.lineWidth = 2;
    for (let y = 0; y < size; y += 64) {
      actx.beginPath();
      actx.moveTo(0, y);
      actx.lineTo(size, y);
      actx.stroke();
    }
  }

  // Heavy grit, soot speckles, and subtle rainwater streaks
  for (let i = 0; i < 1200; i++) {
    const x = Math.floor(hash(i * 2.1 + seed) * size);
    const y = Math.floor(hash(i * 4.7 + seed) * size);
    actx.fillStyle = i % 3 === 0 ? 'rgba(20,18,16,0.09)' : i % 3 === 1 ? 'rgba(62,56,48,0.06)' : 'rgba(210,205,195,0.04)';
    actx.fillRect(x, y, 3, 3);
  }
  for (let s = 0; s < 14; s++) {
    const sx = Math.floor(hash(s * 17.7 + seed) * size);
    const sw = 4 + Math.floor(hash(s * 3.9 + seed) * 10);
    const sg = actx.createLinearGradient(0, 0, 0, 90);
    sg.addColorStop(0, 'rgba(24,22,19,0.2)');
    sg.addColorStop(1, 'rgba(24,22,19,0)');
    actx.fillStyle = sg;
    actx.fillRect(sx, 0, sw, 90);
  }

  // Ground-level grime & moisture splash darkening along bottom 28%
  const baseGrime = actx.createLinearGradient(0, size * 0.72, 0, size);
  baseGrime.addColorStop(0, 'rgba(24,22,18,0)');
  baseGrime.addColorStop(0.7, 'rgba(28,25,20,0.34)');
  baseGrime.addColorStop(1, 'rgba(20,18,15,0.58)');
  actx.fillStyle = baseGrime;
  actx.fillRect(0, size * 0.72, size, size * 0.28);

  const cellW = size / cols;
  const cellH = size / rows;

  for (let r = 0; r < rows; r++) {
    const by = r * cellH;
    // Weathered stone cornice / floor belt
    actx.fillStyle = trimHex;
    actx.fillRect(0, by, size, 6);
    actx.fillStyle = 'rgba(18,16,14,0.32)';
    actx.fillRect(0, by + 6, size, 3);
    bctx.fillStyle = 'rgb(210,210,210)';
    bctx.fillRect(0, by, size, 6);

    for (let c = 0; c < cols; c++) {
      const cx = c * cellW;
      const padX = modernGlass ? 4 : Math.round(cellW * 0.2);
      const wx = Math.round(cx + padX);
      const wy = Math.round(by + 14);
      const ww = Math.round(cellW - padX * 2);
      const wh = Math.round(cellH - 24);

      // Stone sill & lintel
      actx.fillStyle = trimHex;
      actx.fillRect(wx - 3, wy - 5, ww + 6, 5);
      actx.fillRect(wx - 3, wy + wh, ww + 6, 4);

      // Dark glossy sky-reflective glass (roughness ~0.08, metalness ~0.85!)
      rctx.fillStyle = 'rgb(20,20,20)';
      rctx.fillRect(wx, wy, ww, wh);
      mctx.fillStyle = 'rgb(218,218,218)';
      mctx.fillRect(wx, wy, ww, wh);
      bctx.fillStyle = 'rgb(30,30,30)';
      bctx.fillRect(wx, wy, ww, wh);

      const litRoll = hash(r * 19.7 + c * 9.3 + seed * 3.1);
      // Realistic daytime: most windows are dark reflective glass; only ~18% show faint warm indoor lighting
      const isDimLit = litRoll > 0.82;

      if (isDimLit) {
        const wg = actx.createLinearGradient(0, wy, 0, wy + wh);
        wg.addColorStop(0, '#5a503e');
        wg.addColorStop(0.55, '#3b3326');
        wg.addColorStop(1, '#1d2128');
        actx.fillStyle = wg;
        actx.fillRect(wx, wy, ww, wh);

        const eg = ectx.createLinearGradient(0, wy, 0, wy + wh);
        eg.addColorStop(0, '#856b43');
        eg.addColorStop(0.7, '#292014');
        eg.addColorStop(1, '#080a0c');
        ectx.fillStyle = eg;
        ectx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      } else {
        const dg = actx.createLinearGradient(0, wy, 0, wy + wh);
        dg.addColorStop(0, '#4f6275');
        dg.addColorStop(0.45, '#25323e');
        dg.addColorStop(1, '#14191f');
        actx.fillStyle = dg;
        actx.fillRect(wx, wy, ww, wh);

        // Subtle diagonal daylight glass reflection streak
        actx.fillStyle = 'rgba(180,198,214,0.12)';
        actx.beginPath();
        actx.moveTo(wx, wy + wh * 0.65);
        actx.lineTo(wx + ww * 0.55, wy);
        actx.lineTo(wx + ww * 0.85, wy);
        actx.lineTo(wx + ww * 0.25, wy + wh * 0.65);
        actx.closePath();
        actx.fill();
      }

      // Cross mullions
      actx.fillStyle = '#1b1e22';
      actx.fillRect(wx, wy + Math.floor(wh * 0.5), ww, 3);
      actx.fillRect(wx + Math.floor(ww * 0.5), wy, 2.5, wh);
      actx.strokeStyle = '#17191c';
      actx.lineWidth = 3;
      actx.strokeRect(wx, wy, ww, wh);
      ectx.fillStyle = '#000000';
      ectx.fillRect(wx, wy + Math.floor(wh * 0.5), ww, 3);
      ectx.fillRect(wx + Math.floor(ww * 0.5), wy, 2.5, wh);
    }
  }

  const nc = heightToNormalCanvas(bc, 3.6);
  return {
    map: finalizeSmooth(ac, 1, 1, true),
    emissiveMap: finalizeSmooth(ec, 1, 1, true),
    bumpMap: finalizeSmooth(bc, 1, 1, false),
    normalMap: finalizeSmooth(nc, 1, 1, false),
    roughnessMap: finalizeSmooth(rc, 1, 1, false),
    metalnessMap: finalizeSmooth(mc, 1, 1, false),
  };
}

/**
 * Weathered Midwest painted metal storefront/marquees (muted realistic colors,
 * chipped paint, subtle dirt—no glowing synthwave neon halos).
 */
export function createNeonSignTexture(text: string, colorHex: string, bgHex = '#23272c'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 108);

  // Subtle grime overlay so signs look aged in the Missouri sun
  const sg = ctx.createLinearGradient(0, 0, 0, 128);
  sg.addColorStop(0, 'rgba(0,0,0,0.22)');
  sg.addColorStop(0.5, 'rgba(0,0,0,0)');
  sg.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, 512, 128);

  ctx.fillStyle = '#e5e2d8';
  ctx.font = text.length > 18 ? '900 44px "Impact", "Arial Black", sans-serif' : '900 56px "Impact", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);

  // Paint specks / weathering
  for (let i = 0; i < 160; i++) {
    const x = Math.floor(hash(i * 4.3 + text.length) * 512);
    const y = Math.floor(hash(i * 8.1 + text.length) * 128);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(30,28,24,0.16)' : 'rgba(200,196,184,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }
  return finalizeSmooth(c, 1, 1, true);
}

/**
 * Weathered, dusty, sun-faded 1970s psychedelic hippy van paint job
 * with road grime & slight rust along lower rocker panels!
 */
export function createTieDyeClearcoatTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const colors = ['#9c4352', '#b08f3d', '#49827b', '#5e4970', '#a35f39', '#4a6580'];
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const dx = x - size / 2;
      const dy = y - size / 2;
      const angle = Math.atan2(dy, dx);
      const dist = Math.hypot(dx, dy);
      const wave = Math.sin(angle * 3 + dist * 0.055) * 0.5 + 0.5;
      const idx = Math.floor(wave * colors.length + dist * 0.025) % colors.length;
      ctx.fillStyle = colors[idx];
      ctx.fillRect(x, y, 2, 2);
    }
  }
  // Vintage slightly worn peace emblem
  ctx.strokeStyle = 'rgba(28,28,30,0.88)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(size / 2, size / 2 - 56);
  ctx.lineTo(size / 2, size / 2 + 56);
  ctx.moveTo(size / 2, size / 2);
  ctx.lineTo(size / 2 - 39, size / 2 + 39);
  ctx.moveTo(size / 2, size / 2);
  ctx.lineTo(size / 2 + 39, size / 2 + 39);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(226,216,192,0.86)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 56, 0, Math.PI * 2);
  ctx.stroke();

  // Dusty Midwest oxidation & lower road grime / rust flecks
  const dust = ctx.createLinearGradient(0, size * 0.55, 0, size);
  dust.addColorStop(0, 'rgba(84,72,56,0)');
  dust.addColorStop(0.65, 'rgba(72,58,42,0.34)');
  dust.addColorStop(1, 'rgba(66,42,28,0.58)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, size * 0.55, size, size * 0.45);

  for (let i = 0; i < 650; i++) {
    const x = Math.floor(hash(i * 3.3) * size);
    const y = Math.floor(hash(i * 6.7) * size);
    ctx.fillStyle = i % 5 === 0 ? 'rgba(104,48,24,0.22)' : 'rgba(218,210,192,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }
  return finalizeSmooth(c, 1, 1, true);
}

export function createTireTreadTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 64);
  ctx.fillStyle = '#1b1d20';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#0e0f11';
  for (let y = 0; y < 64; y += 10) {
    ctx.fillRect(0, y, 128, 3);
  }
  ctx.fillStyle = 'rgba(110,104,92,0.22)';
  ctx.fillRect(0, 0, 128, 64);
  for (let x = 8; x < 128; x += 22) {
    ctx.fillStyle = '#0b0c0e';
    ctx.fillRect(x, 0, 3, 64);
  }
  return finalizeSmooth(c, 4, 1, true);
}

export function createPlateTexture(text = 'JPLN MO'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 96);
  ctx.fillStyle = '#cfc3a2';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = '#253852';
  ctx.font = '900 44px "Impact", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 50);
  // Subtle road dust
  ctx.fillStyle = 'rgba(72,62,48,0.16)';
  ctx.fillRect(0, 56, 256, 40);
  return finalizeSmooth(c, 1, 1, true);
}

/**
 * Weathered concrete sidewalk slabs with expansion joints, grit, and faint curb moss.
 */
export function createSidewalkTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#8b8d88';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#555752';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, size - 4, size / 2 - 2);
  ctx.strokeRect(2, size / 2, size - 4, size / 2 - 2);
  for (let i = 0; i < 900; i++) {
    const x = Math.floor(hash(i * 1.9) * size);
    const y = Math.floor(hash(i * 3.7) * size);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(220,218,208,0.1)' : i % 3 === 1 ? 'rgba(42,40,34,0.12)' : 'rgba(62,68,46,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }
  return finalizeSmooth(c, 1, 1, true);
}

/**
 * Soft cloud sprite texture for natural drifting Missouri clouds.
 */
export function createCloudTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  const puffs = [
    [68, 72, 46],
    [118, 56, 56],
    [168, 66, 48],
    [198, 80, 34],
    [42, 82, 30],
  ];
  for (const [px, py, r] of puffs) {
    const g = ctx.createRadialGradient(px, py - r * 0.15, r * 0.1, px, py, r);
    g.addColorStop(0, 'rgba(248,248,245,0.68)');
    g.addColorStop(0.55, 'rgba(224,228,232,0.34)');
    g.addColorStop(1, 'rgba(224,228,232,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Volumetric-style multi-lobe smoke puff sprite for realistic tire smoke & rocket plumes.
 */
export function createSmokeSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  const lobes = [
    [64, 62, 46, 0.72],
    [48, 54, 34, 0.48],
    [82, 58, 32, 0.44],
    [62, 76, 36, 0.36],
  ];
  for (const [lx, ly, r, a] of lobes) {
    const g = ctx.createRadialGradient(lx - 4, ly - 6, 4, lx, ly, r);
    g.addColorStop(0, `rgba(242,240,236,${a})`);
    g.addColorStop(0.45, `rgba(182,180,176,${a * 0.6})`);
    g.addColorStop(1, 'rgba(130,128,124,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Route 66 Mural Park painted brick wall — slightly weathered Midwest mural tones.
 */
export function createRoute66MuralTexture(variant: 'cruisin' | 'shield'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#365878');
  g.addColorStop(0.48, '#b57b48');
  g.addColorStop(0.76, '#cfa462');
  g.addColorStop(1, '#7a4538');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#33363b';
  ctx.beginPath();
  ctx.moveTo(150, 256);
  ctx.lineTo(362, 256);
  ctx.lineTo(286, 130);
  ctx.lineTo(226, 130);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c4a24d';
  ctx.fillRect(253, 145, 6, 26);
  ctx.fillRect(253, 190, 6, 36);

  ctx.fillStyle = '#e8e4da';
  ctx.strokeStyle = '#1b1e22';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(variant === 'shield' ? 190 : 34, 42, 132, 138, 16);
  ctx.fill();
  ctx.stroke();

  const sx = variant === 'shield' ? 256 : 100;
  ctx.fillStyle = '#1b1e22';
  ctx.font = '900 28px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('US', sx, 84);
  ctx.fillStyle = '#9e322e';
  ctx.font = '900 68px "Impact", "Arial Black", sans-serif';
  ctx.fillText('66', sx, 152);

  if (variant === 'cruisin') {
    ctx.fillStyle = '#ece9e2';
    ctx.font = '900 40px "Impact", "Arial Black", sans-serif';
    ctx.fillText("CRUISIN' INTO", 340, 92);
    ctx.fillStyle = '#d4a644';
    ctx.font = '900 58px "Impact", "Arial Black", sans-serif';
    ctx.fillText('JOPLIN, MO', 340, 150);
  }
  return finalizeSmooth(c, 1, 1, true);
}

/**
 * Authentic muted MUTCD highway-green overhead street sign blade texture.
 */
export function createOverheadStreetSignTexture(text: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 112);
  ctx.fillStyle = '#1b5a3c';
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = '#e4e6e2';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 96);

  ctx.fillStyle = '#eeefe9';
  ctx.font = text.length > 16 ? '900 40px "Arial Black", sans-serif' : '900 48px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.toUpperCase(), 256, 58);
  return finalizeSmooth(c, 1, 1, true);
}

export function createClockFaceTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#ebe6d6';
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#255237';
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = '#181a1d';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46, i % 3 === 0 ? 5 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#181a1d';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64, 30);
  ctx.moveTo(64, 64);
  ctx.lineTo(92, 74);
  ctx.stroke();
  return finalizeSmooth(c, 1, 1, true);
}

export function createClayTileRoofTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#7e3f30';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 12) {
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fillRect(0, y, 128, 2);
    for (let x = 0; x < 128; x += 16) {
      ctx.fillStyle = (x + y) % 32 === 0 ? '#8e4836' : '#6e3426';
      ctx.fillRect(x + 1, y + 2, 14, 9);
    }
  }
  return finalizeSmooth(c, 3, 2, true);
}

export function createWaterfallTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#3b6c7a';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 36; i++) {
    const x = Math.floor(hash(i * 3.1) * 124);
    const y = Math.floor(hash(i * 7.7) * 128);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(218,226,230,0.62)' : 'rgba(116,158,172,0.52)';
    ctx.fillRect(x, y, 4 + (i % 5), 24 + (i % 28));
  }
  return finalizeSmooth(c, 4, 1, true);
}

/**
 * Horizontal vinyl/clapboard residential siding with realistic windows & subtle weathering
 * plus Sobel normal map so extruded OSM houses NEVER look like flat grey boxes!
 */
export function createSidingPbrMaps(baseHex: string, trimHex: string, seed = 1): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [ac, actx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);

  actx.fillStyle = baseHex;
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(140,140,140)';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(218,218,218)';
  rctx.fillRect(0, 0, size, size);

  // Horizontal clapboard courses
  for (let y = 0; y < size; y += 12) {
    actx.fillStyle = 'rgba(0,0,0,0.14)';
    actx.fillRect(0, y, size, 2);
    actx.fillStyle = 'rgba(255,255,255,0.08)';
    actx.fillRect(0, y + 2, size, 2);
    bctx.fillStyle = 'rgb(88,88,88)';
    bctx.fillRect(0, y, size, 2);
    bctx.fillStyle = 'rgb(185,185,185)';
    bctx.fillRect(0, y + 2, size, 4);
  }

  // Ground-level moisture/dirt splash
  const grime = actx.createLinearGradient(0, size * 0.78, 0, size);
  grime.addColorStop(0, 'rgba(30,26,20,0)');
  grime.addColorStop(1, 'rgba(30,26,20,0.34)');
  actx.fillStyle = grime;
  actx.fillRect(0, size * 0.78, size, size * 0.22);

  // Real framed house windows across wall texture
  const winSlots = [36, 114, 192];
  for (let i = 0; i < winSlots.length; i++) {
    const wx = winSlots[i];
    const wy = 92;
    const ww = 34;
    const wh = 48;
    // Skip middle slot for slight variation / door
    if (i === 1 && seed % 2 === 0) {
      actx.fillStyle = trimHex;
      actx.fillRect(wx - 4, 134, 42, 122);
      actx.fillStyle = '#402c22';
      actx.fillRect(wx, 140, 34, 116);
      continue;
    }
    actx.fillStyle = trimHex;
    actx.fillRect(wx - 4, wy - 5, ww + 8, wh + 10);
    const wg = actx.createLinearGradient(0, wy, 0, wy + wh);
    wg.addColorStop(0, '#445d75');
    wg.addColorStop(1, '#1a2430');
    actx.fillStyle = wg;
    actx.fillRect(wx, wy, ww, wh);
    actx.fillStyle = trimHex;
    actx.fillRect(wx, wy + wh * 0.5 - 1.5, ww, 3);
    actx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
    rctx.fillStyle = 'rgb(28,28,28)';
    rctx.fillRect(wx, wy, ww, wh);
    bctx.fillStyle = 'rgb(42,42,42)';
    bctx.fillRect(wx, wy, ww, wh);
  }

  return {
    map: finalizeSmooth(ac, 1, 1, true),
    normalMap: finalizeSmooth(heightToNormalCanvas(bc, 2.5), 1, 1, false),
    roughnessMap: finalizeSmooth(rc, 1, 1, false),
  };
}

/**
 * Green/white MUTCD street-name blade texture for real intersecting OSM roads.
 */
export function createStreetBladeTexture(streetName: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 56);
  ctx.fillStyle = '#15603c';
  ctx.fillRect(0, 0, 256, 56);
  ctx.strokeStyle = '#eceee8';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 250, 50);
  ctx.fillStyle = '#f4f6f2';
  const label = streetName.toUpperCase().slice(0, 20);
  ctx.font = label.length > 14 ? '800 20px "Arial Black", sans-serif' : '800 24px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 29);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
