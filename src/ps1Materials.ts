import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Adds authentic subtle PS1 vertex snapping in clip space to a MeshLambertMaterial
 * while keeping lighting bright, clean, and never inverted.
 */
export function applyPs1VertexSnap(mat: THREE.MeshLambertMaterial | THREE.MeshBasicMaterial, jitterAmount = 110): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPs1Res = { value: jitterAmount };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uPs1Res;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        if (gl_Position.w > 0.001) {
          vec2 grid = vec2(uPs1Res, uPs1Res * 0.75);
          vec2 snapped = floor(gl_Position.xy / gl_Position.w * grid + 0.5) / grid;
          gl_Position.xy = snapped * gl_Position.w;
        }`,
      );
  };
}

export function createRoadTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  ctx.fillStyle = '#363b45';
  ctx.fillRect(0, 0, 64, 64);
  // Subtle PS1 asphalt grain
  for (let i = 0; i < 240; i++) {
    const x = (i * 29) % 64;
    const y = (i * 47) % 64;
    ctx.fillStyle = i % 2 === 0 ? '#2c313a' : '#434a57';
    ctx.fillRect(x, y, 2, 2);
  }
  // Crisp white edge shoulders
  ctx.fillStyle = '#d4dae3';
  ctx.fillRect(3, 0, 2, 64);
  ctx.fillRect(59, 0, 2, 64);
  // Yellow painted center dashes
  ctx.fillStyle = '#ffbe0b';
  ctx.fillRect(30, 4, 4, 24);
  ctx.fillRect(30, 38, 4, 22);
  return finalizeTexture(c, 1, 1);
}

export function createSidewalkTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(32, 32);
  ctx.fillStyle = '#9aa3b2';
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = '#7e8796';
  ctx.fillRect(0, 0, 32, 2);
  ctx.fillRect(0, 16, 32, 2);
  ctx.fillRect(0, 0, 2, 32);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#aeb7c4' : '#8b94a3';
    ctx.fillRect((i * 11) % 32, (i * 17) % 32, 2, 2);
  }
  return finalizeTexture(c, 1, 1);
}

export function createGrassTexture(era: '2010' | '2026'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  ctx.fillStyle = era === '2010' ? '#5e8c3f' : '#4f9a45';
  ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 220; i++) {
    const x = (i * 19) % 64;
    const y = (i * 37) % 64;
    if (era === '2010') {
      ctx.fillStyle = i % 3 === 0 ? '#6f9b49' : i % 3 === 1 ? '#4d7732' : '#7ea14e';
    } else {
      ctx.fillStyle = i % 3 === 0 ? '#5faf50' : i % 3 === 1 ? '#3e8538' : '#73bf5a';
    }
    ctx.fillRect(x, y, 2, 2);
  }
  return finalizeTexture(c, 1, 1);
}

export function createGroundTexture(era: '2010' | '2026'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  ctx.fillStyle = era === '2010' ? '#6b8e4e' : '#588f4d';
  ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 160; i++) {
    const x = (i * 23) % 64;
    const y = (i * 41) % 64;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 3, 3);
  }
  return finalizeTexture(c, 90, 90);
}

export function createWaterTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  ctx.fillStyle = '#0ea5c6';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? '#22d3ee' : '#0284c7';
    ctx.fillRect((y * 3) % 64, y, 22, 3);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(((y * 5) + 18) % 64, y + 2, 8, 2);
  }
  return finalizeTexture(c, 1, 1);
}

export function createBrickFacadeTexture(baseHex: string, trimHex: string, windowLitHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 64, 64);

  // Chunky pixel brick lines
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  for (let y = 0; y < 64; y += 8) {
    ctx.fillRect(0, y, 64, 1);
    const offset = (y / 8) % 2 === 0 ? 0 : 8;
    for (let x = offset; x < 64; x += 16) {
      ctx.fillRect(x, y, 1, 8);
    }
  }

  // Roof cornice trim
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 0, 64, 5);

  // Crisp pixel windows (2 rows x 3 cols)
  const rows = [14, 34];
  const cols = [8, 26, 44];
  for (const ry of rows) {
    for (const cx of cols) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx - 1, ry - 1, 14, 15);
      const lit = (cx + ry) % 3 !== 0;
      ctx.fillStyle = lit ? windowLitHex : '#334155';
      ctx.fillRect(cx, ry, 12, 13);
      // Window cross muntin
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx + 5, ry, 2, 13);
      ctx.fillRect(cx, ry + 6, 12, 2);
    }
  }

  // Storefront awning / base band
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 52, 64, 4);
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(0, 56, 64, 8);
  return finalizeTexture(c, 1, 1);
}

export function createCommercialTexture(accentHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, 64, 64);
  // Bright strip-mall fascia sign band
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 6, 64, 10);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(10, 9, 44, 4);
  // Big glass storefront windows
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(4, 24, 56, 32);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(6, 26, 24, 28);
  ctx.fillRect(34, 26, 24, 28);
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(8, 28, 8, 12);
  ctx.fillRect(36, 28, 8, 12);
  // Base concrete curb
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 58, 64, 6);
  return finalizeTexture(c, 1, 1);
}

export function createMuralTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 64);
  // Bold sunset Route 66 pop-art mural
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#00bbf9');
  grad.addColorStop(0.5, '#ffbe0b');
  grad.addColorStop(1, '#ff006e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 64);

  // Retro highway vanishing stripes
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(44, 64);
  ctx.lineTo(84, 64);
  ctx.lineTo(68, 30);
  ctx.lineTo(60, 30);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffbe0b';
  ctx.fillRect(63, 36, 2, 10);
  ctx.fillRect(63, 50, 2, 12);

  // Route 66 shield badge
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(10, 10, 30, 32);
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, 30, 32);
  ctx.fillStyle = '#ff006e';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('66', 16, 33);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('JOPLIN', 72, 26);
  ctx.fillStyle = '#0a0c14';
  ctx.fillRect(72, 30, 46, 3);
  return finalizeTexture(c, 1, 1);
}

export function createTieDyeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const colors = ['#ff006e', '#ffbe0b', '#00f5d4', '#8338ec', '#fb5607', '#3a86ff'];
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 2) {
      const dx = x - 32;
      const dy = y - 32;
      const angle = Math.atan2(dy, dx);
      const dist = Math.hypot(dx, dy);
      const idx = Math.abs(Math.floor((angle + dist * 0.14) * 2.2)) % colors.length;
      ctx.fillStyle = colors[idx];
      ctx.fillRect(x, y, 2, 2);
    }
  }
  // White peace sign medallion
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(32, 32, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(32, 16);
  ctx.lineTo(32, 48);
  ctx.moveTo(32, 32);
  ctx.lineTo(20, 43);
  ctx.moveTo(32, 32);
  ctx.lineTo(44, 43);
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(32, 32, 16, 0, Math.PI * 2);
  ctx.stroke();
  return finalizeTexture(c, 1, 1);
}

export function createSkyTexture(era: '2010' | '2026'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(16, 128);
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  if (era === '2010') {
    // Warm golden-afternoon PS1 sky
    grad.addColorStop(0.0, '#2a62b5');
    grad.addColorStop(0.36, '#65a2e3');
    grad.addColorStop(0.62, '#ffd08a');
    grad.addColorStop(0.78, '#ffb35c');
    grad.addColorStop(1.0, '#f3c382');
  } else {
    // Crisp bright daylight Joplin blue sky
    grad.addColorStop(0.0, '#1e6fd9');
    grad.addColorStop(0.38, '#4ba8ff');
    grad.addColorStop(0.68, '#a6ddff');
    grad.addColorStop(0.84, '#d9f2ff');
    grad.addColorStop(1.0, '#b9e3fa');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Crunchy retro green/white MUTCD street-name blade texture for 3D intersection poles.
 */
export function createStreetSignTexture(roadName: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(192, 48);
  ctx.fillStyle = '#0f6b3a';
  ctx.fillRect(0, 0, 192, 48);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 184, 40);

  const label = roadName.toUpperCase().slice(0, 18);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 96, 25);

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Pixelated storefront fascia sign texture displaying real Joplin OSM business names.
 */
export function createStorefrontSignTexture(name: string, bgHex: string, textHex = '#ffffff'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 56);
  ctx.fillStyle = '#0a0c14';
  ctx.fillRect(0, 0, 256, 56);
  ctx.fillStyle = bgHex;
  ctx.fillRect(4, 4, 248, 48);
  ctx.strokeStyle = '#ffbe0b';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, 244, 44);

  const label = name.toUpperCase().slice(0, 22);
  ctx.fillStyle = textHex;
  ctx.font = label.length > 15 ? 'bold 18px "Arial Black", sans-serif' : 'bold 23px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 29);

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Painted US Route 66 asphalt shield stencil for 7th St & Main St.
 */
export function createRoute66RoadDecalTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);

  // Subtle faded highway stencil background
  ctx.fillStyle = 'rgba(248, 250, 252, 0.86)';
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(22, 16);
  ctx.lineTo(106, 16);
  ctx.lineTo(106, 78);
  ctx.quadraticCurveTo(106, 102, 64, 114);
  ctx.quadraticCurveTo(22, 102, 22, 78);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 22px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('US', 64, 40);

  ctx.fillStyle = '#ff006e';
  ctx.font = 'bold 46px "Impact", "Arial Black", sans-serif';
  ctx.fillText('66', 64, 78);

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Quantizes an Esri World Imagery satellite tile onto a crunchy 128x128 PS1 canvas
 * with subtle contrast & saturation boost (never inverted!).
 */
export function crunchSatelliteImageToTexture(img: HTMLImageElement): THREE.Texture {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  try {
    ctx.drawImage(img, 0, 0, size, size);
    const id = ctx.getImageData(0, 0, size, size);
    const data = id.data;
    for (let i = 0; i < data.length; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      // Slight sunny contrast + saturation boost for authentic PS1 arcade vibrancy
      const avg = (r + g + b) / 3;
      r = avg + (r - avg) * 1.18;
      g = avg + (g - avg) * 1.18;
      b = avg + (b - avg) * 1.16;

      r = (r - 128) * 1.12 + 132;
      g = (g - 128) * 1.12 + 132;
      b = (b - 128) * 1.12 + 130;

      // Clean 24-level gentle PS1 quantization (zero muddy banding)
      data[i] = Math.max(0, Math.min(255, Math.round(r / 11) * 11));
      data[i + 1] = Math.max(0, Math.min(255, Math.round(g / 11) * 11));
      data[i + 2] = Math.max(0, Math.min(255, Math.round(b / 11) * 11));
    }
    ctx.putImageData(id, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  } catch {
    // CORS fallback: still apply NearestFilter for crisp retro pixels
    const tex = new THREE.Texture(img);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
}

export interface Ps1MaterialPalette {
  road: THREE.MeshLambertMaterial;
  sidewalk: THREE.MeshLambertMaterial;
  ground: THREE.MeshLambertMaterial;
  grass: THREE.MeshLambertMaterial;
  water: THREE.MeshLambertMaterial;
  waterTex: THREE.CanvasTexture;
  skyTex2010: THREE.CanvasTexture;
  skyTex2026: THREE.CanvasTexture;
  downtownBricks: THREE.MeshLambertMaterial[];
  houses: THREE.MeshLambertMaterial[];
  commercial: THREE.MeshLambertMaterial[];
  mural: THREE.MeshBasicMaterial;
  trunk: THREE.MeshLambertMaterial;
  foliage: THREE.MeshLambertMaterial;
  foliageAlt: THREE.MeshLambertMaterial;
  roofDark: THREE.MeshLambertMaterial;
  roofRed: THREE.MeshLambertMaterial;
  pole: THREE.MeshLambertMaterial;
  lampGlow: THREE.MeshBasicMaterial;
  rock: THREE.MeshLambertMaterial;
  updateEra: (era: '2010' | '2026') => void;
}
