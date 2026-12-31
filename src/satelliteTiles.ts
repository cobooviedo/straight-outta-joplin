import * as THREE from 'three';
import { worldToLatLng } from './geo';

const ESRI_TILE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile';
const TILE_ZOOM = 17; // Crisp ~1.1m/px imagery; only 2x2 tiles per 160m chunk for fast 60 FPS loading!
const TILE_PX = 256;

const tileImageCache = new Map<string, Promise<HTMLImageElement | null>>();

function lngToTileXFloat(lng: number, z: number): number {
  return ((lng + 180) / 360) * Math.pow(2, z);
}

function latToTileYFloat(lat: number, z: number): number {
  const rad = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, z);
}

function loadTileImage(z: number, x: number, y: number): Promise<HTMLImageElement | null> {
  const key = `${z}/${y}/${x}`;
  const cached = tileImageCache.get(key);
  if (cached) return cached;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `${ESRI_TILE_URL}/${z}/${y}/${x}`;
  });

  if (tileImageCache.size > 400) {
    const oldest = tileImageCache.keys().next().value;
    if (oldest) tileImageCache.delete(oldest);
  }
  tileImageCache.set(key, promise);
  return promise;
}

/**
 * Fetches Esri World Imagery satellite tiles covering a world-space chunk (`[minX..maxX, minZ..maxZ]`),
 * crops/projects them accurately onto a crisp 512x512 canvas with subtle desaturation so
 * real Joplin driveways, yards, parking lots, and Shoal Creek blend naturally under 3D shadows.
 */
export async function loadChunkSatelliteTexture(
  baseX: number,
  baseZ: number,
  chunkSize: number,
): Promise<THREE.CanvasTexture | null> {
  const nw = worldToLatLng(baseX, baseZ);
  const se = worldToLatLng(baseX + chunkSize, baseZ + chunkSize);

  const tx0 = lngToTileXFloat(nw.lng, TILE_ZOOM);
  const ty0 = latToTileYFloat(nw.lat, TILE_ZOOM);
  const tx1 = lngToTileXFloat(se.lng, TILE_ZOOM);
  const ty1 = latToTileYFloat(se.lat, TILE_ZOOM);

  const minTileX = Math.floor(tx0);
  const maxTileX = Math.floor(tx1);
  const minTileY = Math.floor(ty0);
  const maxTileY = Math.floor(ty1);

  const jobs: Array<{ tx: number; ty: number; p: Promise<HTMLImageElement | null> }> = [];
  for (let ty = minTileY; ty <= maxTileY; ty++) {
    for (let tx = minTileX; tx <= maxTileX; tx++) {
      jobs.push({ tx, ty, p: loadTileImage(TILE_ZOOM, tx, ty) });
    }
  }

  const results = await Promise.all(jobs.map(async (j) => ({ tx: j.tx, ty: j.ty, img: await j.p })));
  if (results.every((r) => !r.img)) return null;

  const canvas = document.createElement('canvas');
  const outSize = 512;
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#4e5548';
  ctx.fillRect(0, 0, outSize, outSize);

  // Crisp satellite grading so real Joplin parking lots, driveways, yards & pools read clearly under shadows
  ctx.filter = 'saturate(0.94) contrast(1.1) brightness(1.04)';
  const spanX = tx1 - tx0;
  const spanY = ty1 - ty0;

  for (const r of results) {
    if (!r.img || r.img.naturalWidth === 0) continue;
    const dx = ((r.tx - tx0) / spanX) * outSize;
    const dy = ((r.ty - ty0) / spanY) * outSize;
    const dw = (1 / spanX) * outSize;
    const dh = (1 / spanY) * outSize;
    ctx.drawImage(r.img, 0, 0, TILE_PX, TILE_PX, dx, dy, dw + 0.6, dh + 0.6);
  }
  ctx.filter = 'none';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
