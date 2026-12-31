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
}

/**
 * Full-res wet-asphalt PBR textures with glossy rain-puddle patches that reflect
 * the golden-hour sunset, streetlights, headlights, and neon storefront signs!
 */
export function createWetRoadPbrMaps(): RoadPbrMaps {
  const size = 256;
  const [ac, actx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);

  // Albedo base asphalt
  actx.fillStyle = '#24272f';
  actx.fillRect(0, 0, size, size);
  // Roughness base (mostly matte dry ~0.78 -> 200)
  rctx.fillStyle = 'rgb(202,202,202)';
  rctx.fillRect(0, 0, size, size);
  // Bump base mid-gray
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, size, size);

  // Fine asphalt mineral grain
  for (let i = 0; i < 4200; i++) {
    const x = Math.floor(hash(i * 1.7) * size);
    const y = Math.floor(hash(i * 3.1) * size);
    const v = 26 + Math.floor(hash(i * 5.9) * 26);
    actx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    actx.fillRect(x, y, 2, 2);

    const bv = 95 + Math.floor(hash(i * 7.3) * 65);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  // Organic rain-slicked wet patches (irregular layered strokes so roads never look polka-dotted!)
  for (let i = 0; i < 18; i++) {
    const px = hash(i * 5.7) * size;
    const py = hash(i * 11.3) * size;
    const rx = 22 + hash(i * 2.9) * 54;
    const ry = 36 + hash(i * 7.1) * 72;
    const rot = (hash(i * 3.3) - 0.5) * 0.9;
    const rg = rctx.createRadialGradient(px, py, 6, px, py, Math.max(rx, ry));
    rg.addColorStop(0, 'rgba(62,62,62,0.58)');
    rg.addColorStop(0.55, 'rgba(92,92,92,0.34)');
    rg.addColorStop(1, 'rgba(202,202,202,0)');
    rctx.save();
    rctx.translate(px, py);
    rctx.rotate(rot);
    rctx.scale(1, ry / rx);
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.arc(0, 0, rx, 0, Math.PI * 2);
    rctx.fill();
    rctx.restore();

    const ag = actx.createRadialGradient(px, py, 6, px, py, Math.max(rx, ry));
    ag.addColorStop(0, 'rgba(10,12,18,0.22)');
    ag.addColorStop(1, 'rgba(10,12,18,0)');
    actx.save();
    actx.translate(px, py);
    actx.rotate(rot);
    actx.scale(1, ry / rx);
    actx.fillStyle = ag;
    actx.beginPath();
    actx.arc(0, 0, rx, 0, Math.PI * 2);
    actx.fill();
    actx.restore();
  }

  // Crisp outer white shoulder lines
  actx.fillStyle = '#dde3ec';
  actx.fillRect(10, 0, 5, size);
  actx.fillRect(size - 15, 0, 5, size);

  // Double amber-yellow center lines (iconic Midwest Route 66 highway feel)
  actx.fillStyle = '#f5b82e';
  actx.fillRect(size / 2 - 6, 0, 4, size);
  actx.fillRect(size / 2 + 2, 0, 4, size);

  return {
    map: finalizeSmooth(ac, 1, 1, true),
    roughnessMap: finalizeSmooth(rc, 1, 1, false),
    bumpMap: finalizeSmooth(bc, 1, 1, false),
  };
}

export interface FacadePbrMaps {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Full-res multi-story PBR facade textures (albedo, bump, roughness, and warm glowing
 * dusk window emissive map that triggers soft UnrealBloom!).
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

  actx.fillStyle = baseHex;
  actx.fillRect(0, 0, size, size);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(145,145,145)';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(218,218,218)';
  rctx.fillRect(0, 0, size, size);

  // Brick/stone running-bond courses
  if (!modernGlass) {
    const rowH = 12;
    const brickW = 28;
    for (let y = 0; y < size; y += rowH) {
      const off = (y / rowH) % 2 === 0 ? 0 : brickW / 2;
      for (let x = -brickW; x < size + brickW; x += brickW) {
        if (hash(x * 0.4 + y * 1.1 + seed) > 0.5) {
          actx.fillStyle = altHex;
          actx.fillRect(x + off + 1, y + 1, brickW - 2, rowH - 2);
        }
        bctx.fillStyle = 'rgb(168,168,168)';
        bctx.fillRect(x + off + 1, y + 1, brickW - 2, rowH - 2);
      }
      actx.fillStyle = 'rgba(0,0,0,0.18)';
      actx.fillRect(0, y, size, 1.5);
      bctx.fillStyle = 'rgb(96,96,96)';
      bctx.fillRect(0, y, size, 1.5);
    }
  } else {
    actx.strokeStyle = 'rgba(0,0,0,0.22)';
    actx.lineWidth = 2;
    for (let y = 0; y < size; y += 64) {
      actx.beginPath();
      actx.moveTo(0, y);
      actx.lineTo(size, y);
      actx.stroke();
    }
  }

  // Subtle realistic grime & weathering
  for (let i = 0; i < 600; i++) {
    const x = Math.floor(hash(i * 2.1 + seed) * size);
    const y = Math.floor(hash(i * 4.7 + seed) * size);
    actx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.04)';
    actx.fillRect(x, y, 3, 3);
  }

  const cellW = size / cols;
  const cellH = size / rows;
  const glowColors = ['#ffd28a', '#ffe3a8', '#ffbd69', '#a5f3fc', '#ff99cc'];

  for (let r = 0; r < rows; r++) {
    const by = r * cellH;
    // Projecting stone cornice / floor belt
    actx.fillStyle = trimHex;
    actx.fillRect(0, by, size, 6);
    actx.fillStyle = 'rgba(0,0,0,0.25)';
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

      // Recessed dark window glass (low roughness = glossy sky reflection!)
      rctx.fillStyle = 'rgb(30,30,30)';
      rctx.fillRect(wx, wy, ww, wh);
      bctx.fillStyle = 'rgb(40,40,40)';
      bctx.fillRect(wx, wy, ww, wh);

      const litRoll = hash(r * 19.7 + c * 9.3 + seed * 3.1);
      const isLit = litRoll > 0.42;

      if (isLit) {
        const glow = glowColors[Math.floor(hash(r * 7 + c * 11 + seed) * glowColors.length)];
        const wg = actx.createLinearGradient(0, wy, 0, wy + wh);
        wg.addColorStop(0, glow);
        wg.addColorStop(0.55, '#59422c');
        wg.addColorStop(1, '#1f2633');
        actx.fillStyle = wg;
        actx.fillRect(wx, wy, ww, wh);

        // Emissive intensity keeps bloom subtle & warm (not nuclear white)
        const eg = ectx.createLinearGradient(0, wy, 0, wy + wh);
        eg.addColorStop(0, glow);
        eg.addColorStop(0.65, '#422c12');
        eg.addColorStop(1, '#080a0e');
        ectx.fillStyle = eg;
        ectx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      } else {
        const dg = actx.createLinearGradient(0, wy, 0, wy + wh);
        dg.addColorStop(0, '#5579a0');
        dg.addColorStop(0.5, '#1e2c3d');
        dg.addColorStop(1, '#0e131b');
        actx.fillStyle = dg;
        actx.fillRect(wx, wy, ww, wh);
      }

      // Cross mullions
      actx.fillStyle = '#181d25';
      actx.fillRect(wx, wy + Math.floor(wh * 0.5), ww, 3);
      actx.fillRect(wx + Math.floor(ww * 0.5), wy, 2.5, wh);
      actx.strokeStyle = '#13171e';
      actx.lineWidth = 3;
      actx.strokeRect(wx, wy, ww, wh);
      ectx.fillStyle = '#000000';
      ectx.fillRect(wx, wy + Math.floor(wh * 0.5), ww, 3);
      ectx.fillRect(wx + Math.floor(ww * 0.5), wy, 2.5, wh);
    }
  }

  return {
    map: finalizeSmooth(ac, 1, 1, true),
    emissiveMap: finalizeSmooth(ec, 1, 1, true),
    bumpMap: finalizeSmooth(bc, 1, 1, false),
    roughnessMap: finalizeSmooth(rc, 1, 1, false),
  };
}

export function createNeonSignTexture(text: string, colorHex: string, bgHex = '#101421'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 108);

  ctx.shadowColor = colorHex;
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 62px "Impact", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);
  return finalizeSmooth(c, 1, 1, true);
}

export function createTieDyeClearcoatTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const colors = ['#ff006e', '#ffbe0b', '#00f5d4', '#8338ec', '#fb5607', '#3a86ff'];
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
  // Bold peace emblem
  ctx.strokeStyle = '#0f172a';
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
  ctx.strokeStyle = '#fff8dc';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 56, 0, Math.PI * 2);
  ctx.stroke();
  return finalizeSmooth(c, 1, 1, true);
}

export function createPlateTexture(text = 'JPLN MO'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 96);
  ctx.fillStyle = '#ffbe0b';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#0a0c14';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = '#0a0c14';
  ctx.font = '900 44px "Impact", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 50);
  return finalizeSmooth(c, 1, 1, true);
}

export function createSidewalkTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#6f7580';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#4e535c';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, size - 4, size / 2 - 2);
  ctx.strokeRect(2, size / 2, size - 4, size / 2 - 2);
  for (let i = 0; i < 400; i++) {
    const x = Math.floor(hash(i * 1.9) * size);
    const y = Math.floor(hash(i * 3.7) * size);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }
  return finalizeSmooth(c, 1, 1, true);
}

export function createSunsetSkyTexture(era: '2010' | '2026'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (era === '2026') {
    // Dramatic Golden-Hour Sunset (indigo zenith -> magenta/amber -> glowing gold horizon!)
    grad.addColorStop(0.0, '#0f1b4c');
    grad.addColorStop(0.24, '#243a73');
    grad.addColorStop(0.42, '#6b3fa0');
    grad.addColorStop(0.55, '#c84b6a');
    grad.addColorStop(0.66, '#f97316');
    grad.addColorStop(0.75, '#fbbf24');
    grad.addColorStop(0.84, '#fde68a');
    grad.addColorStop(1.0, '#7c3f2c');
  } else {
    // Warm nostalgic 2010 late-afternoon sky
    grad.addColorStop(0.0, '#1e4280');
    grad.addColorStop(0.32, '#4f7bb5');
    grad.addColorStop(0.56, '#d9a773');
    grad.addColorStop(0.74, '#f5cb8c');
    grad.addColorStop(0.88, '#fde4b8');
    grad.addColorStop(1.0, '#9e7c58');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSmokeSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const [c, ctx] = makeCanvas(size, size);
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.45, 'rgba(235,235,245,0.45)');
  g.addColorStop(1, 'rgba(235,235,245,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Hand-crafted Route 66 Mural Park pop-art wall ("CRUISIN' INTO JOPLIN"!).
 */
export function createRoute66MuralTexture(variant: 'cruisin' | 'shield'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#0c4a6e');
  g.addColorStop(0.45, '#f97316');
  g.addColorStop(0.75, '#fbbf24');
  g.addColorStop(1, '#be123c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Retro perspective highway
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(150, 256);
  ctx.lineTo(362, 256);
  ctx.lineTo(286, 130);
  ctx.lineTo(226, 130);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(253, 145, 6, 26);
  ctx.fillRect(253, 190, 6, 36);

  // Classic Route 66 shield
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#0a0c14';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(variant === 'shield' ? 190 : 34, 42, 132, 138, 16);
  ctx.fill();
  ctx.stroke();

  const sx = variant === 'shield' ? 256 : 100;
  ctx.fillStyle = '#0a0c14';
  ctx.font = '900 28px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('US', sx, 84);
  ctx.fillStyle = '#ff006e';
  ctx.font = '900 68px "Impact", "Arial Black", sans-serif';
  ctx.fillText('66', sx, 152);

  if (variant === 'cruisin') {
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#0a0c14';
    ctx.shadowBlur = 10;
    ctx.font = '900 40px "Impact", "Arial Black", sans-serif';
    ctx.fillText("CRUISIN' INTO", 340, 92);
    ctx.fillStyle = '#ffbe0b';
    ctx.font = '900 58px "Impact", "Arial Black", sans-serif';
    ctx.fillText('JOPLIN, MO', 340, 150);
  }
  return finalizeSmooth(c, 1, 1, true);
}

/**
 * Green overhead MUTCD highway/street sign blade texture.
 */
export function createOverheadStreetSignTexture(text: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 112);
  ctx.fillStyle = '#0f6a3b';
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 96);

  ctx.fillStyle = '#ffffff';
  ctx.font = text.length > 16 ? '900 40px "Arial Black", sans-serif' : '900 48px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.toUpperCase(), 256, 58);
  return finalizeSmooth(c, 1, 1, true);
}

/**
 * Illuminated MSSU clocktower dial face texture.
 */
export function createClockFaceTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#15803d';
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = '#0a0c14';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46, i % 3 === 0 ? 5 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#0a0c14';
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

/**
 * Terracotta clay-tile roof texture for Historic Joplin Union Depot.
 */
export function createClayTileRoofTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#9c3d28';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 12) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y, 128, 2);
    for (let x = 0; x < 128; x += 16) {
      ctx.fillStyle = (x + y) % 32 === 0 ? '#b64a32' : '#85311e';
      ctx.fillRect(x + 1, y + 2, 14, 9);
    }
  }
  return finalizeSmooth(c, 3, 2, true);
}

/**
 * Animated cascading water texture for Grand Falls (Shoal Creek).
 */
export function createWaterfallTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#0ea5c6';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 36; i++) {
    const x = Math.floor(hash(i * 3.1) * 124);
    const y = Math.floor(hash(i * 7.7) * 128);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(224,242,254,0.68)' : 'rgba(56,189,248,0.55)';
    ctx.fillRect(x, y, 4 + (i % 5), 24 + (i % 28));
  }
  return finalizeSmooth(c, 4, 1, true);
}
