/* =========================================================================
   LOVE UNIVERSE - SAKIB'S CREATION
   Mosaic & Typography Canvas Processing Engine
   - 32-Language & Custom Text Atlas Generator
   - Multi-Photo Mosaic Atlas (Max 32 Photos, 256x256 HD = 1024x2048 Atlas)
   - 3 Studio Portrait Canvas Renderers:
     * Mode 1: 3D Embossed Typography Portrait
     * Mode 2: Vintage Parchment Lithograph & Espresso-Ink Letter
     * Mode 3: Edge-Preserving Seamless Micro-Photo Mosaic
   - Ultra-HD 400x400 Natural Rose Sampler & 3D Contour Face Sampler
   ========================================================================= */

/* ---- Global State & Canvas References ---- */
let currentMode = 'text'; // 'text' | 'custom' | 'mosaic'
window.currentMode = currentMode;
let targetMosaic = 0;
let targetCustomMode = 0;
let modeWavePhase = 0;
let activePhrases = DEFAULT_PH.slice();
let customPhraseCount = 0;
let tileImages = [];

/* ---- Ultra-Sharp HD Portrait Engine Buffers & Canvas References ---- */
let photoCDF = null;
let photoRGB = null;
let photoLum = null;
let photoEdge = null;
let lastPortraitSource = null;
let faceMinLum = 0.15, faceMaxLum = 0.85;
let faceExposureBoost = 1.0;
let photoAspect = 0.85;
let hasCustomPhoto = false;
let portraitFromTile = false;
let mode2Dirty = true;
let mode3Dirty = true;
let _mode1OutData = null;
const _scratchCanvases = Object.create(null);

/**
 * Reuse an offscreen 2D canvas of exact dimensions to avoid per-render GC allocations.
 * @param {string} key
 * @param {number} w
 * @param {number} h
 * @returns {{ cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D }}
 */
function getScratchCanvas(key, w, h) {
  let entry = _scratchCanvases[key];
  if (!entry) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    entry = { cv, ctx: cv.getContext('2d') };
    _scratchCanvases[key] = entry;
  } else {
    if (entry.cv.width !== w) entry.cv.width = w;
    if (entry.cv.height !== h) entry.cv.height = h;
  }
  return entry;
}

/* 3 Canvas Textures for Portrait Rendering */
const mode1Canvas = document.createElement('canvas');
mode1Canvas.width = PHOTO_W;
mode1Canvas.height = PHOTO_H;
const mode1Tex = new THREE.CanvasTexture(mode1Canvas);
mode1Tex.generateMipmaps = false;
mode1Tex.minFilter = THREE.LinearFilter;
mode1Tex.magFilter = THREE.LinearFilter;
window.mode1Canvas = mode1Canvas;
window.mode1Tex = mode1Tex;

const mode2Canvas = document.createElement('canvas');
mode2Canvas.width = PHOTO_W;
mode2Canvas.height = PHOTO_H;
const mode2Tex = new THREE.CanvasTexture(mode2Canvas);
mode2Tex.generateMipmaps = false;
mode2Tex.minFilter = THREE.LinearFilter;
mode2Tex.magFilter = THREE.LinearFilter;
window.mode2Canvas = mode2Canvas;
window.mode2Tex = mode2Tex;

const mode3Canvas = document.createElement('canvas');
mode3Canvas.width = PHOTO_W * 2;
mode3Canvas.height = PHOTO_H * 2;
const mode3Tex = new THREE.CanvasTexture(mode3Canvas);
mode3Tex.anisotropy = 4;
mode3Tex.generateMipmaps = false;
mode3Tex.minFilter = THREE.LinearFilter;
mode3Tex.magFilter = THREE.LinearFilter;
window.mode3Canvas = mode3Canvas;
window.mode3Tex = mode3Tex;

/* 1. Text Phrase Atlas (4 cols x 8 rows = 32 phrase slots, 512x128 each = 2048x1024 Atlas, Aspect Ratio 4:1) */
const at = document.createElement('canvas');
at.width = 2048;
at.height = 1024;
const ac = at.getContext('2d');
const tex = new THREE.CanvasTexture(at);
tex.anisotropy = 4;
tex.minFilter = THREE.LinearFilter;
tex.generateMipmaps = true;
tex.magFilter = THREE.LinearFilter;

function splitBalancedTwoLines(text) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 2 || text.length <= 12) return [text];
  let bestIdx = 1, bestDiff = Infinity;
  for (let w = 1; w < words.length; w++) {
    const l1 = words.slice(0, w).join(' ');
    const l2 = words.slice(w).join(' ');
    const diff = Math.abs(l1.length - l2.length);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = w;
    }
  }
  return [words.slice(0, bestIdx).join(' '), words.slice(bestIdx).join(' ')];
}

function renderTextAtlas(phrasesArray) {
  const list = (phrasesArray && phrasesArray.length) ? phrasesArray : DEFAULT_PH;
  const SLOT_W = 512, SLOT_H = 128;
  const SAFE_W = SLOT_W * 0.92, SAFE_H = SLOT_H * 0.88;
  ac.clearRect(0, 0, at.width, at.height);
  ac.fillStyle = '#ffffff';
  ac.textBaseline = 'middle';
  ac.textAlign = 'center';
  const fam = '"Cinzel", "Montserrat", "Plus Jakarta Sans", "Hind Siliguri", "Segoe UI", sans-serif';
  for (let i = 0; i < 32; i++) {
    const raw = String(list[i % list.length] || 'I love you').trim();
    const lines = splitBalancedTwoLines(raw);
    const col = i % 4, row = Math.floor(i / 4);
    const cx = col * SLOT_W + SLOT_W * 0.5;
    const cy = row * SLOT_H + SLOT_H * 0.5;

    let f = lines.length > 1 ? 56 : 84;
    ac.font = `700 ${f}px ${fam}`;
    let maxW = 0;
    for (let li = 0; li < lines.length; li++) {
      const lw = ac.measureText(lines[li]).width;
      if (lw > maxW) maxW = lw;
    }
    if (maxW > SAFE_W) {
      f = Math.max(15, Math.floor(f * (SAFE_W / maxW)));
    }
    const maxLineH = (SAFE_H / lines.length) * 0.88;
    if (f > maxLineH) f = Math.max(15, Math.floor(maxLineH));
    ac.font = `700 ${f}px ${fam}`;

    ac.save();
    ac.beginPath();
    ac.rect(col * SLOT_W + 4, row * SLOT_H + 4, SLOT_W - 8, SLOT_H - 8);
    ac.clip();
    if (lines.length === 1) {
      ac.fillText(lines[0], cx, cy);
    } else {
      const gap = f * 1.06;
      ac.fillText(lines[0], cx, cy - gap * 0.5);
      ac.fillText(lines[1], cx, cy + gap * 0.5);
    }
    ac.restore();
  }
  tex.needsUpdate = true;
}
renderTextAtlas(DEFAULT_PH);

/* Smart Parser: Splits love letters, poems, traits, or names into up to 32 balanced phrases */
function parseCustomTextToPhrases(rawText) {
  const cleaned = (rawText || '').replace(/\r/g, '\n').trim();
  if (!cleaned) return ["I love you"];
  const segments = cleaned.split(/[\n|,;।.!?—•]+/).map(s => s.trim()).filter(Boolean);
  const chunks = [];
  const maxChunkChars = 26;
  for (const seg of segments) {
    if (seg.length <= maxChunkChars) {
      chunks.push(seg);
    } else {
      const words = seg.split(/\s+/).filter(Boolean);
      let curLine = '';
      for (const w of words) {
        if (!curLine) {
          curLine = w.length > maxChunkChars ? w.slice(0, maxChunkChars) : w;
        } else if ((curLine + ' ' + w).length <= maxChunkChars) {
          curLine += ' ' + w;
        } else {
          chunks.push(curLine);
          curLine = w.length > maxChunkChars ? w.slice(0, maxChunkChars) : w;
        }
      }
      if (curLine) chunks.push(curLine);
    }
  }
  return chunks.length ? chunks.slice(0, 32) : ["I love you"];
}

/* 2. Multi-Photo Mosaic Tile Atlas: 4 cols x 8 rows (Max 32 Photos, 256x256 HD each = 1024x2048 Atlas) */
const TILE_SZ = 256;
const mosCanvas = document.createElement('canvas');
mosCanvas.width = TILE_SZ * 4;
mosCanvas.height = TILE_SZ * 8;
const mosCtx = mosCanvas.getContext('2d', { willReadFrequently: true });
const mosTex = new THREE.CanvasTexture(mosCanvas);
mosTex.generateMipmaps = true;
mosTex.minFilter = THREE.LinearFilter;
mosTex.magFilter = THREE.LinearFilter;

let tileStats = new Array(32);

function buildMosaicAtlas() {
  mosCtx.clearRect(0, 0, mosCanvas.width, mosCanvas.height);
  mosCtx.imageSmoothingEnabled = true;
  mosCtx.imageSmoothingQuality = 'high';
  const count = tileImages.length;

  // Gentle studio grades keep uploaded personal photos vivid & true-to-life on zoom
  const toneGrades = [
    { mul: 1.00, r: 0,   g: 0,   b: 0,   a: 0.00 }, // Natural
    { mul: 1.00, r: 255, g: 245, b: 225, a: 0.05 }, // Soft Warm Highlight
    { mul: 1.00, r: 10,  g: 8,   b: 18,  a: 0.06 }, // Subtle Shadow Depth
    { mul: 1.00, r: 255, g: 255, b: 255, a: 0.07 }, // Clean Lift
    { mul: 1.00, r: 18,  g: 12,  b: 24,  a: 0.09 }, // Crisp Low-Key Contrast
    { mul: 1.00, r: 255, g: 238, b: 214, a: 0.04 }, // Gentle Golden Glow
    { mul: 1.00, r: 8,   g: 4,   b: 14,  a: 0.11 }, // Deeper Tone Variant
    { mul: 1.00, r: 255, g: 250, b: 245, a: 0.03 }  // Bright Daylight
  ];

  for (let i = 0; i < MAX_TILES; i++) {
    const col = i % 4, row = (i / 4) | 0;
    const x0 = col * TILE_SZ, y0 = row * TILE_SZ;
    const pad = 2, s = TILE_SZ - pad * 2;
    mosCtx.save();
    mosCtx.beginPath();
    mosCtx.rect(x0 + pad, y0 + pad, s, s);
    mosCtx.clip();

    if (count > 0) {
      // User uploaded personal photos!
      const img = tileImages[i % count];
      const iw = img.naturalWidth || img.width || s;
      const ih = img.naturalHeight || img.height || s;
      const variant = (i / Math.max(1, count)) | 0;
      const zoomVar = count <= 4 ? (1.0 + (variant % 4) * 0.09) : 1.0;
      const panX = count <= 4 ? (((i % 5) - 2) * 0.06) : 0.0;
      const panY = count <= 4 ? ((((i / 5) | 0) % 5 - 2) * 0.05) : -0.05;
      const sc = Math.max(s / iw, s / ih) * zoomVar;
      const dw = iw * sc, dh = ih * sc;
      mosCtx.drawImage(img, x0 + pad + (s - dw) * (0.5 + panX), y0 + pad + (s - dh) * (0.35 + panY), dw, dh);

      const grade = toneGrades[variant % toneGrades.length];
      if (grade.a > 0) {
        mosCtx.fillStyle = `rgba(${grade.r}, ${grade.g}, ${grade.b}, ${grade.a})`;
        mosCtx.fillRect(x0 + pad, y0 + pad, s, s);
      }
    } else {
      // 0 Uploaded photos: Refined romantic palette across rose, crimson, amber, gold & twilight plum
      const romanticHues = [342, 355, 16, 28, 38, 326, 295, 22];
      const hue = romanticHues[i % romanticHues.length] + ((i * 7) % 14) - 7;
      const light = 16 + (i % 8) * 8.2; // Balanced dark-to-bright tonal ladder (16%..73%)
      const g = mosCtx.createRadialGradient(
        x0 + TILE_SZ * 0.5, y0 + TILE_SZ * 0.42, 10,
        x0 + TILE_SZ * 0.5, y0 + TILE_SZ * 0.5, TILE_SZ * 0.70
      );
      g.addColorStop(0, `hsl(${hue}, 82%, ${Math.min(88, light + 22)}%)`);
      g.addColorStop(0.75, `hsl(${(hue + 14) % 360}, 76%, ${light}%)`);
      g.addColorStop(1, `hsl(${(hue + 28) % 360}, 68%, ${Math.max(10, light - 14)}%)`);
      mosCtx.fillStyle = g;
      mosCtx.fillRect(x0 + pad, y0 + pad, s, s);

      // Subtle romantic motifs inside demo tiles
      mosCtx.shadowColor = 'rgba(0,0,0,0.45)';
      mosCtx.shadowBlur = 10;
      mosCtx.fillStyle = 'rgba(255,244,235,0.88)';
      mosCtx.font = 'bold 72px "Segoe UI Emoji","Apple Color Emoji",system-ui,sans-serif';
      mosCtx.textAlign = 'center';
      mosCtx.textBaseline = 'middle';
      const icons = ['❤', '🌹', '✨', '💖', '🌸', '🦋', '💍', '🥰', '🕊', '🌟', '🌷', '💎', '💫', '⭐', '🌺', '👑'];
      mosCtx.fillText(icons[i % icons.length], x0 + TILE_SZ * 0.5, y0 + TILE_SZ * 0.52);
      mosCtx.shadowBlur = 0;
    }
    mosCtx.restore();

    // Precompute exact mean RGB & Luminance statistics for this tile slot
    const imgData = mosCtx.getImageData(x0 + pad, y0 + pad, s, s).data;
    let sumR = 0, sumG = 0, sumB = 0;
    const nPix = s * s;
    for (let p = 0; p < nPix; p += 4) {
      sumR += imgData[p * 4];
      sumG += imgData[p * 4 + 1];
      sumB += imgData[p * 4 + 2];
    }
    const samples = nPix / 4;
    const avgR = (sumR / samples) / 255;
    const avgG = (sumG / samples) / 255;
    const avgB = (sumB / samples) / 255;
    const avgLum = 0.299 * avgR + 0.587 * avgG + 0.114 * avgB;
    tileStats[i] = { r: avgR, g: avgG, b: avgB, lum: avgLum };
  }

  mosTex.needsUpdate = true;
  if (typeof photoRGB !== 'undefined' && photoRGB) {
    renderMode3MosaicCanvas();
  }
}

function findBestMosaicTile(targetR, targetG, targetB, targetLum, cellHash, neighborA, neighborB) {
  if (!tileStats || !tileStats[0]) return cellHash & 31;
  let bestIdx = 0;
  let bestCost = 1e9;
  for (let i = 0; i < MAX_TILES; i++) {
    const st = tileStats[i];
    if (!st) continue;
    const dLum = targetLum - st.lum;
    const dR = targetR - st.r;
    const dG = targetG - st.g;
    const dB = targetB - st.b;
    let cost = dLum * dLum * 2.8 + (dR * dR + dG * dG + dB * dB) * 0.95;
    if (i === neighborA || i === neighborB) cost += 0.35; // spatial anti-repetition
    cost += (((i * 37 + cellHash * 13) & 31) / 31) * 0.045; // slight organic variation
    if (cost < bestCost) {
      bestCost = cost;
      bestIdx = i;
    }
  }
  return bestIdx;
}
buildMosaicAtlas();

/* Live Thumbnail Strip Manager */
function updateTileBadgeAndThumbs() {
  const badge = $('tileCountBadge');
  if (badge) {
    badge.textContent = tileImages.length === 0
      ? (lang === 'bn' ? '0 / 32 (ডেমো)' : '0 / 32 (Demo)')
      : (tileImages.length + ' / ' + MAX_TILES + (lang === 'bn' ? ' টি ছবি' : ' photos'));
  }
  const box = $('tileThumbs');
  if (box) {
    box.innerHTML = '';
    tileImages.forEach((im, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tile-thumb-btn';
      btn.title = lang === 'bn' ? `ছবি #${idx + 1} সরাতে ক্লিক করুন` : `Click to remove photo #${idx + 1}`;
      btn.setAttribute('aria-label', btn.title);
      btn.onclick = () => {
        tileImages.splice(idx, 1);
        updateTileBadgeAndThumbs();
        buildMosaicAtlas();
        if (typeof modeWavePhase !== 'undefined') modeWavePhase = 0.01;
        toast(lang === 'bn' ? `✕ ছবি #${idx + 1} সরানো হয়েছে` : `✕ Removed photo #${idx + 1}`);
      };
      const t = document.createElement('img');
      t.src = im.src;
      t.alt = `Tile photo ${idx + 1}`;
      btn.appendChild(t);
      box.appendChild(btn);
    });
  }
  if (typeof updateTopStats === 'function') updateTopStats();
}
window.updateTileBadgeAndThumbs = updateTileBadgeAndThumbs;

/* ---- Reference Rose Sampler (400x400) ---- */
let roseCDF = null;
let roseRGB = null;
let roseSZ = 400;

function prepareRoseData() {
  if (roseCDF) return;
  const img = $('roseRef');
  if (!img || !img.complete || !img.naturalWidth) return;
  const SZ = img.naturalWidth || 400;
  roseSZ = SZ;
  const c = document.createElement('canvas');
  c.width = SZ;
  c.height = SZ;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, SZ, SZ);
  const d = ctx.getImageData(0, 0, SZ, SZ).data;
  const tot = SZ * SZ;
  roseRGB = new Float32Array(tot * 3);
  const lum = new Float32Array(tot);
  for (let i = 0; i < tot; i++) {
    const r = d[i * 4] / 255, g = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255;
    roseRGB[i * 3] = r;
    roseRGB[i * 3 + 1] = g;
    roseRGB[i * 3 + 2] = b;
    lum[i] = 0.5 * (r + g);
  }
  roseCDF = new Float32Array(tot);
  let acc = 0;
  for (let y = 0; y < SZ; y++) {
    for (let x = 0; x < SZ; x++) {
      const i = y * SZ + x;
      const r = roseRGB[i * 3], g = roseRGB[i * 3 + 1];
      let w = 0;
      if (r > 0.07) {
        const xm = x > 1 ? x - 2 : 0, xp = x < SZ - 2 ? x + 2 : SZ - 1;
        const ym = y > 1 ? y - 2 : 0, yp = y < SZ - 2 ? y + 2 : SZ - 1;
        const blur = (lum[ym * SZ + xm] + lum[ym * SZ + x] + lum[ym * SZ + xp] +
                      lum[y * SZ + xm]  + lum[i]           + lum[y * SZ + xp]  +
                      lum[yp * SZ + xm] + lum[yp * SZ + x] + lum[yp * SZ + xp]) / 9;
        const edge = Math.max(0, lum[i] - blur);
        const baseInt = Math.max(r * 0.85, g * 0.75);
        w = Math.pow(baseInt, 0.75) + 1.45 * edge;
      }
      acc += w;
      roseCDF[i] = acc;
    }
  }
  if (acc > 0) {
    for (let i = 0; i < tot; i++) roseCDF[i] /= acc;
  }
}

function sampleRoseParticles(N, posOut, colOut) {
  prepareRoseData();
  const r = Math.random;
  if (!roseCDF) {
    for (let i = 0; i < N; i++) {
      colOut[i * 3] = 1;
      colOut[i * 3 + 1] = 0.25;
      colOut[i * 3 + 2] = 0.35;
    }
    return;
  }
  const SZ = roseSZ, tot = SZ * SZ;
  let u = r();
  for (let i = 0; i < N; i++) {
    u = (u + 0.618033988749895) % 1;
    let lo = 0, hi = tot - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (roseCDF[mid] < u) lo = mid + 1;
      else hi = mid;
    }
    const py = (lo / SZ) | 0, px = lo % SZ;
    const jx = px + (r() - 0.5) * 0.75, jy = py + (r() - 0.5) * 0.75;
    const nx = (jx / SZ) * 2 - 1, ny = 1 - (jy / SZ) * 2;
    const scale = 3.25;
    const x = nx * scale, y = (ny + 0.04) * scale;

    const pR = roseRGB[lo * 3], pG = roseRGB[lo * 3 + 1], pB = roseRGB[lo * 3 + 2];
    const gMain = Math.exp(-((nx + 0.02) * (nx + 0.02) / 0.22 + (ny - 0.18) * (ny - 0.18) / 0.14));
    const gBud = Math.exp(-((nx - 0.55) * (nx - 0.55) / 0.035 + (ny - 0.16) * (ny - 0.16) / 0.035));
    const zSmooth = 0.62 * gMain + 0.30 * gBud + 0.14 * Math.sin(nx * 3.0) * (1 - gMain);
    const z = zSmooth + (r() - 0.5) * 0.11;

    posOut[i * 3] = x;
    posOut[i * 3 + 1] = y;
    posOut[i * 3 + 2] = z;

    colOut[i * 3] = Math.min(1, Math.pow(pR, 0.82) * 0.84);
    colOut[i * 3 + 1] = Math.min(1, pG > 0.35 ? Math.pow(pG, 0.92) * 0.74 : pG * 0.30);
    colOut[i * 3 + 2] = Math.min(1, pG > 0.65 ? Math.pow(pB, 0.95) * 0.60 : pB * 0.30);
  }
}

/* Mode 1 Canvas Builder: High-Definition Photographic Typography Portrait (Masterpiece Engine v3.6) */
function renderMode1TypographyCanvas(isMono = (window.isPortraitMono || false)) {
  if (!photoRGB) return;
  const W = PHOTO_W, H = PHOTO_H, tot = W * H;

  // 1. Ultra-Fine Micro-Typography Density Curve: Banknote / Intaglio Engraving Scale
  // 10k: 160 rows, 25k: 195, 50k: 240 (HD Smooth Micro-Engraving), 100k: 270, 200k: 300, 300k: 320
  // At ~240 rows on a 1024px canvas, line height is ~4.26px.
  // Microscopic text eliminates any perception of horizontal stripes or ruled lines!
  const curN = (typeof N !== 'undefined' && N > 0) ? N : 50000;
  const tParam = Math.min(1.0, Math.max(0.0, Math.log2(curN / 10000) / Math.log2(300000 / 10000)));
  const totalRows = Math.round(160 + tParam * 140);
  const lineH = H / totalRows;
  const fontSize = Math.max(3.8, lineH * 1.12);

  const { cv: mCv, ctx: mCtx } = getScratchCanvas('mode1Mask', W, H);
  mCtx.fillStyle = '#000000';
  mCtx.fillRect(0, 0, W, H);
  mCtx.fillStyle = '#ffffff';
  mCtx.textBaseline = 'middle';

  const fam = '"Cinzel", "Montserrat", "Plus Jakarta Sans", "Hind Siliguri", "Segoe UI", sans-serif';
  mCtx.font = `600 ${fontSize.toFixed(1)}px ${fam}`;

  const rawPhrases = (activePhrases && activePhrases.length) ? activePhrases : DEFAULT_PH;
  // Use uppercase for Latin characters to maintain uniform vertical glyph coverage
  const phrases = rawPhrases.map(p => p.replace(/[a-z]/g, c => c.toUpperCase()));
  const pCount = phrases.length;

  // 2. Uniform Masterpiece Micro-Matrix: smooth horizontal phase dispersion
  for (let row = 0; row < totalRows; row++) {
    const y = (row + 0.5) * lineH;
    const pOffset = (row * 3) % pCount;
    let rowText = '';
    let pIdx = pOffset;
    while (rowText.length < 360) {
      rowText += phrases[pIdx % pCount] + ' • ';
      pIdx++;
    }
    const rowShift = (row * 89.3 + (row % 7) * 23.1) % 1800;
    mCtx.fillText(rowText, -rowShift, y);
  }

  const md = mCtx.getImageData(0, 0, W, H).data;
  const ctx = mode1Canvas.getContext('2d');
  if (!_mode1OutData || _mode1OutData.width !== W || _mode1OutData.height !== H) {
    _mode1OutData = ctx.createImageData(W, H);
  }
  const out = _mode1OutData;
  const od = out.data;

  // Normalized facial exposure bounds
  const lumRange = Math.max(0.20, faceMaxLum - faceMinLum);
  const invLumRange = 1 / lumRange;
  const style = (isMono === true) ? 'mono' : (window.portraitStyle || (window.isPortraitMono ? 'mono' : 'color'));

  const fxFade = new Float32Array(W);
  for (let px = 0; px < W; px++) {
    const nx = (px / W) * 2 - 1;
    const fx = Math.max(0, (Math.abs(nx) - 0.90) / 0.10);
    fxFade[px] = fx * fx;
  }

  for (let py = 0; py < H; py++) {
    const ny = 1 - (py / H) * 2;
    const fy = Math.max(0, (Math.abs(ny) - 0.90) / 0.10);
    const fy2 = fy * fy;
    const y_m2 = py > 1 ? py - 2 : 0;
    const y_m1 = py > 0 ? py - 1 : 0;
    const y_p1 = py < H - 1 ? py + 1 : H - 1;
    const y_p2 = py < H - 2 ? py + 2 : H - 1;
    const rowBase = py * W;
    const rowM2 = y_m2 * W;
    const rowM1 = y_m1 * W;
    const rowP1 = y_p1 * W;
    const rowP2 = y_p2 * W;

    for (let px = 0; px < W; px++) {
      const i = rowBase + px;
      const bFade = Math.max(0, 1 - Math.min(1, fxFade[px] + fy2));

      // 5-Tap Vertical Gaussian Sub-pixel Filter: erases residual scanline harmonics
      const tm = (md[(rowBase + px) * 4] * 0.38 +
        (md[(rowM1 + px) * 4] + md[(rowP1 + px) * 4]) * 0.24 +
        (md[(rowM2 + px) * 4] + md[(rowP2 + px) * 4]) * 0.07) * (1 / 255);

      const rawR = photoRGB[i * 3], rawG = photoRGB[i * 3 + 1], rawB = photoRGB[i * 3 + 2];
      const lum = photoLum ? photoLum[i] : (0.299 * rawR + 0.587 * rawG + 0.114 * rawB);
      const isSkin = (rawR > rawB * 1.04) && (rawR > 0.18) && (rawG > rawB * 0.85);
      const relief = Math.max(0, tm - (isSkin ? 0.38 : 0.36));

      if (style === 'mono') {
        const normL = Math.max(0, Math.min(1, (lum - faceMinLum) * invLumRange));
        const shadowBase = normL * (0.76 + 0.24 * normL) * 0.94;
        const v = Math.min(1, shadowBase * (1 + relief * (isSkin ? 0.16 : 0.20))) * bFade;
        const c8 = (v * 255) | 0;
        od[i * 4] = c8;
        od[i * 4 + 1] = c8;
        od[i * 4 + 2] = c8;
      } else if (style === 'amber') {
        const normL = Math.max(0, Math.min(1, (lum - faceMinLum) * invLumRange));
        const base = (0.12 + 0.88 * Math.sqrt(normL)) * (1 + relief * 0.24) * bFade;
        od[i * 4] = Math.min(255, (base * 255) | 0);
        od[i * 4 + 1] = Math.min(255, (base * 145) | 0);
        od[i * 4 + 2] = Math.min(255, (base * 48) | 0);
      } else if (style === 'gold') {
        const normL = Math.max(0, Math.min(1, (lum - faceMinLum) * invLumRange));
        const base = (0.14 + 0.86 * Math.sqrt(normL)) * (1 + relief * 0.26) * bFade;
        od[i * 4] = Math.min(255, (base * 255) | 0);
        od[i * 4 + 1] = Math.min(255, (base * 212) | 0);
        od[i * 4 + 2] = Math.min(255, (base * 112) | 0);
      } else {
        const boost = (1 + relief * (isSkin ? 0.12 : 0.15)) * bFade;
        od[i * 4] = Math.min(255, (rawR * boost * 255) | 0);
        od[i * 4 + 1] = Math.min(255, (rawG * boost * 255) | 0);
        od[i * 4 + 2] = Math.min(255, (rawB * boost * 255) | 0);
      }
      od[i * 4 + 3] = 255;
    }
  }

  ctx.putImageData(out, 0, 0);
  mode1Tex.needsUpdate = true;
}

/* Mode 2 Canvas Builder: Vintage Parchment Pen-and-Ink Calligraphy Sketch (Matches PSD Reference 3) */
function renderMode2ParchmentCanvas() {
  if (!photoRGB) return;
  const W = PHOTO_W, H = PHOTO_H, tot = W * H;

  // 1. High-Density Calligraphy Mask
  const { cv: mCv, ctx: mCtx } = getScratchCanvas('mode1Mask', W, H);
  mCtx.fillStyle = '#000000';
  mCtx.fillRect(0, 0, W, H);
  mCtx.fillStyle = '#ffffff';
  mCtx.textBaseline = 'top';

  const fam = '"Cinzel", "Montserrat", "Plus Jakarta Sans", "Hind Siliguri", serif';
  const useCustomInput = (typeof currentMode === 'undefined' || currentMode === 'custom');
  const rawCustom = (useCustomInput && $('customLetterInput')) ? $('customLetterInput').value.trim() : '';
  const nm = ($('name') && $('name').value || 'LOVE').trim();
  const modeDefaultPhrases = (typeof currentMode !== 'undefined' && currentMode === 'text' && activePhrases && activePhrases.length)
    ? activePhrases
    : [
      nm + ' ❤',
      'আমি তোমাকে ভালোবাসি',
      'MY DEAREST LOVE FOREVER TOGETHER',
      'YOU ARE MY UNIVERSE',
      'YOU ARE MY FOREVER AND ALWAYS',
      'চিরদিন তোমারই থাকবো',
      'TILL THE END OF TIME',
      'আমার ভালোবাসার পৃথিবী'
    ];
  const phrases = rawCustom ? parseCustomTextToPhrases(rawCustom) : modeDefaultPhrases;
  // Uppercase only Latin characters; preserve Bengali and Unicode unchanged
  const unitStr = phrases.map(p => /[a-zA-Z]/.test(p) ? p.toUpperCase() : p).join(' • ') + ' • ';
  let phraseString = unitStr;
  mCtx.font = `bold 13px ${fam}`;
  while (mCtx.measureText(phraseString).width < W + 420 && phraseString.length < 2400) {
    phraseString += unitStr;
  }

  let y = 0, row = 0;
  while (y < H) {
    const isHeroRow = (row % 4 === 0);
    const fontSize = isHeroRow ? 13 : 10.5;
    mCtx.font = `bold ${fontSize}px ${fam}`;
    mCtx.fillText(phraseString, -((row * 79) % 380), y);
    y += fontSize + 1.2;
    row++;
  }

  const md = mCtx.getImageData(0, 0, W, H).data;
  const ctx = mode2Canvas.getContext('2d');
  const out = ctx.createImageData(W, H);
  const od = out.data;

  const lumRange = Math.max(0.18, faceMaxLum - faceMinLum);

  // Museum vintage sepia-ivory etching sculpted by espresso ink calligraphy over cosmic void
  for (let i = 0; i < tot; i++) {
    const py = (i / W) | 0, px = i % W;
    const nx = (px / W) * 2 - 1, ny = 1 - (py / H) * 2;

    const tm = md[i * 4] / 255;
    const r = photoRGB[i * 3], g = photoRGB[i * 3 + 1], b = photoRGB[i * 3 + 2];
    const lum = photoLum[i];
    const edge = photoEdge ? photoEdge[i] : 0;

    // Mask outer void around the couple so parchment stays inside the subject silhouette
    const sig = Math.max(r, g, b) + edge * 0.45;
    const subjectFade = sig < 0.055 ? 0 : Math.min(1.0, (sig - 0.055) / 0.14);

    // Normalized facial exposure (preserves bright highlights on skin & shadows on hair/garments)
    const normL = Math.max(0, Math.min(1, (lum - faceMinLum) / lumRange));
    const sculptedL = Math.pow(normL, 0.78) * (1.0 - Math.min(0.45, edge * 0.55));
    const inkStroke = tm * (0.28 + 0.52 * (1.0 - normL) + edge * 0.45);

    // Warm antique ivory parchment highlights (#f5e4c3) vs deep espresso ink (#24150c)
    const paperR = 0.96, paperG = 0.89, paperB = 0.75;
    const inkR = 0.16, inkG = 0.095, inkB = 0.055;
    const tonal = Math.max(0.08, Math.min(1.0, sculptedL * (1.0 - inkStroke * 0.42) + tm * 0.16 * normL));

    const outR = (inkR * (1.0 - tonal) + paperR * tonal) * subjectFade;
    const outG = (inkG * (1.0 - tonal) + paperG * tonal) * subjectFade;
    const outB = (inkB * (1.0 - tonal) + paperB * tonal) * subjectFade;

    od[i * 4] = Math.min(255, Math.max(5, (outR * 255) | 0));
    od[i * 4 + 1] = Math.min(255, Math.max(1, (outG * 255) | 0));
    od[i * 4 + 2] = Math.min(255, Math.max(10, (outB * 255) | 0));
    od[i * 4 + 3] = 255;
  }

  ctx.putImageData(out, 0, 0);
  mode2Tex.needsUpdate = true;
}

/* Mode 3 Canvas Builder: Edge-Preserving 2x HD Multi-Photo Mosaic */
function renderMode3MosaicCanvas() {
  if (!photoRGB) return;
  const W = PHOTO_W, H = PHOTO_H;
  const MW = mode3Canvas.width, MH = mode3Canvas.height;
  const ctx = mode3Canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Crisp 40 cols x 48 rows = 1,920 distinct 30x30px studio mosaic cells with hairline grout
  const cols = 40, rows = 48;
  const cellW = MW / cols, cellH = MH / rows;
  const prevRowTiles = new Int16Array(cols).fill(-1);

  // Deep cosmos base so outer void stays pure obsidian (#05010a) without noisy grid borders
  ctx.fillStyle = '#05010a';
  ctx.fillRect(0, 0, MW, MH);

  // Pass 1: Render Best-Match Mosaic Tiles strictly across the foreground portrait silhouette
  for (let r = 0; r < rows; r++) {
    const v = (r + 0.5) / rows;
    const py = Math.min(H - 1, Math.max(0, (v * H) | 0));
    let leftTile = -1;

    for (let c = 0; c < cols; c++) {
      const u = (c + 0.5) / cols;
      const px = Math.min(W - 1, Math.max(0, (u * W) | 0));
      const pIdx = py * W + px;

      const tr = photoRGB[pIdx * 3];
      const tg = photoRGB[pIdx * 3 + 1];
      const tb = photoRGB[pIdx * 3 + 2];
      const tLum = photoLum[pIdx];

      // Sample max signal inside the cell so hair highlights and garment rims stay intact while background stays black
      let cellSignal = Math.max(tr, tg, tb) + (photoEdge ? photoEdge[pIdx] * 0.55 : 0);
      const stepX = Math.max(1, (W / (cols * 3)) | 0);
      const stepY = Math.max(1, (H / (rows * 3)) | 0);
      for (let oy = -1; oy <= 1; oy++) {
        const sy = Math.min(H - 1, Math.max(0, py + oy * stepY));
        for (let ox = -1; ox <= 1; ox++) {
          const sxp = Math.min(W - 1, Math.max(0, px + ox * stepX));
          const sIdx = sy * W + sxp;
          const sig = Math.max(photoRGB[sIdx * 3], photoRGB[sIdx * 3 + 1], photoRGB[sIdx * 3 + 2]) + (photoEdge ? photoEdge[sIdx] * 0.45 : 0);
          if (sig > cellSignal) cellSignal = sig;
        }
      }

      if (cellSignal < 0.068) {
        leftTile = -1;
        prevRowTiles[c] = -1;
        continue;
      }

      const subjectAlpha = Math.pow(Math.min(1, Math.max(0, (cellSignal - 0.068) / 0.10)), 1.35);
      const hash = r * 73 + c * 31;

      const bestIdx = findBestMosaicTile(tr, tg, tb, tLum, hash, leftTile, prevRowTiles[c]);
      leftTile = bestIdx;
      prevRowTiles[c] = bestIdx;

      const tc = bestIdx % 4, trSlot = (bestIdx / 4) | 0;
      const sx = tc * TILE_SZ + 2, sy = trSlot * TILE_SZ + 2;
      const sw = TILE_SZ - 4, sh = TILE_SZ - 4;
      const x0 = c * cellW, y0 = r * cellH;
      const inset = 0.6;
      const dw = Math.max(1, cellW - inset * 2), dh = Math.max(1, cellH - inset * 2);

      // Feather outer rim cells cleanly into deep space while keeping subject tiles rich & crisp
      ctx.save();
      ctx.globalAlpha = subjectAlpha;
      ctx.drawImage(mosCanvas, sx, sy, sw, sh, x0 + inset, y0 + inset, dw, dh);
      ctx.fillStyle = `rgba(${(tr * 255) | 0}, ${(tg * 255) | 0}, ${(tb * 255) | 0}, 0.24)`;
      ctx.fillRect(x0 + inset, y0 + inset, dw, dh);
      ctx.restore();
    }
  }

  // Pass 2: Subtle 24% facial detail overlay masked to foreground subject
  const { cv: offCv, ctx: offCtx } = getScratchCanvas('mode3Clarity', W, H);
  const imgData = offCtx.createImageData(W, H);
  const d = imgData.data;

  for (let i = 0; i < W * H; i++) {
    const r = photoRGB[i * 3], g = photoRGB[i * 3 + 1], b = photoRGB[i * 3 + 2];
    const edge = photoEdge ? photoEdge[i] : 0;
    const sig = Math.max(r, g, b) + edge * 0.45;
    const boost = 1.0 + edge * 0.45;
    d[i * 4] = Math.min(255, (r * boost * 255) | 0);
    d[i * 4 + 1] = Math.min(255, (g * boost * 255) | 0);
    d[i * 4 + 2] = Math.min(255, (b * boost * 255) | 0);
    d[i * 4 + 3] = sig < 0.065 ? 0 : Math.min(255, (((sig - 0.065) / 0.09) * 255) | 0);
  }
  offCtx.putImageData(imgData, 0, 0);

  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.drawImage(offCv, 0, 0, MW, MH);
  ctx.restore();

  // Gentle studio edge fade
  const grad = ctx.createRadialGradient(MW * 0.5, MH * 0.5, Math.min(MW, MH) * 0.44, MW * 0.5, MH * 0.5, Math.max(MW, MH) * 0.68);
  grad.addColorStop(0, 'rgba(5,1,10,0)');
  grad.addColorStop(0.86, 'rgba(5,1,10,0.16)');
  grad.addColorStop(1, 'rgba(5,1,10,0.92)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, MW, MH);

  mode3Tex.needsUpdate = true;
}

/* Default Romantic Couple Portrait Fallback - Fine-Art Chiaroscuro Silhouettes */
function createDefaultPortraitCanvas() {
  const W = PHOTO_W, H = PHOTO_H;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  x.save();
  x.scale(W / 280, H / 336);

  // Deep studio chiaroscuro backdrop with luminous rose-gold halo
  x.fillStyle = '#05010a';
  x.fillRect(0, 0, 280, 336);
  const halo = x.createRadialGradient(140, 146, 14, 140, 152, 132);
  halo.addColorStop(0, 'rgba(255, 224, 178, 0.78)');
  halo.addColorStop(0.35, 'rgba(255, 130, 150, 0.42)');
  halo.addColorStop(0.70, 'rgba(130, 25, 70, 0.16)');
  halo.addColorStop(1, 'rgba(5, 1, 10, 0)');
  x.fillStyle = halo;
  x.fillRect(0, 0, 280, 336);

  // Left figure (warm golden rim lit silhouette leaning gently in)
  const leftCoat = x.createLinearGradient(35, 195, 145, 336);
  leftCoat.addColorStop(0, '#5a3242');
  leftCoat.addColorStop(0.5, '#2b1322');
  leftCoat.addColorStop(1, '#120610');
  x.fillStyle = leftCoat;
  x.beginPath();
  x.ellipse(98, 286, 68, 78, 0.12, Math.PI, Math.PI * 2);
  x.fill();

  const leftSkin = x.createRadialGradient(118, 132, 6, 108, 136, 48);
  leftSkin.addColorStop(0, '#ffd4b8');
  leftSkin.addColorStop(0.55, '#c98268');
  leftSkin.addColorStop(1, '#3b1c22');
  x.fillStyle = leftSkin;
  x.beginPath();
  x.ellipse(106, 136, 34, 42, 0.16, 0, Math.PI * 2);
  x.fill();

  x.fillStyle = '#1f0e14';
  x.beginPath();
  x.ellipse(98, 122, 34, 34, -0.2, Math.PI * 0.75, Math.PI * 1.92);
  x.fill();

  // Right figure (soft rose-amber rim lit silhouette leaning close)
  const rightAttire = x.createLinearGradient(135, 195, 245, 336);
  rightAttire.addColorStop(0, '#c82656');
  rightAttire.addColorStop(0.5, '#7e1238');
  rightAttire.addColorStop(1, '#260612');
  x.fillStyle = rightAttire;
  x.beginPath();
  x.ellipse(184, 290, 66, 76, -0.14, Math.PI, Math.PI * 2);
  x.fill();

  const rightSkin = x.createRadialGradient(162, 138, 6, 172, 142, 46);
  rightSkin.addColorStop(0, '#ffe0c8');
  rightSkin.addColorStop(0.55, '#d48d72');
  rightSkin.addColorStop(1, '#441d24');
  x.fillStyle = rightSkin;
  x.beginPath();
  x.ellipse(174, 142, 31, 39, -0.18, 0, Math.PI * 2);
  x.fill();

  const hairFlow = x.createLinearGradient(168, 98, 224, 245);
  hairFlow.addColorStop(0, '#3a1a16');
  hairFlow.addColorStop(0.6, '#5c2c22');
  hairFlow.addColorStop(1, '#200b0c');
  x.fillStyle = hairFlow;
  x.beginPath();
  x.ellipse(188, 148, 30, 56, -0.18, -Math.PI * 0.55, Math.PI * 0.58);
  x.fill();

  x.restore();
  return c;
}

const _defaultPortraitWaiters = [];
function loadDefaultPortrait(onReady) {
  const ref = $('defaultPortraitRef');
  if (!ref) return;
  if (ref.complete && (ref.naturalWidth || ref.width) > 32) {
    if (typeof onReady === 'function') onReady(ref);
    return;
  }
  if (typeof onReady === 'function') _defaultPortraitWaiters.push(onReady);
  if (!ref.getAttribute('src') && ref.dataset && ref.dataset.src) {
    ref.onload = () => {
      const cbs = _defaultPortraitWaiters.splice(0, _defaultPortraitWaiters.length);
      cbs.forEach(fn => { try { fn(ref); } catch (_) {} });
    };
    ref.onerror = () => {
      _defaultPortraitWaiters.length = 0;
    };
    ref.src = ref.dataset.src;
  }
}
window.loadDefaultPortrait = loadDefaultPortrait;

function getDefaultPortraitSource() {
  const ref = $('defaultPortraitRef');
  if (ref && ref.complete && (ref.naturalWidth || ref.width) > 32) {
    return ref;
  }
  loadDefaultPortrait();
  return createDefaultPortraitCanvas();
}
window.getDefaultPortraitSource = getDefaultPortraitSource;

/* Source Image Processor */
function processPortraitSource(imgOrCanvas) {
  const W = PHOTO_W, H = PHOTO_H, tot = W * H;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#05010a';
  ctx.fillRect(0, 0, W, H);

  const sw = imgOrCanvas.naturalWidth || imgOrCanvas.width || W;
  const sh = imgOrCanvas.naturalHeight || imgOrCanvas.height || H;
  photoAspect = Math.max(0.65, Math.min(1.35, sw / sh));
  window.photoAspect = photoAspect;

  const sc = Math.max(W / sw, H / sh);
  const dw = sw * sc, dh = sh * sc;
  const dx = (W - dw) * 0.5, dy = (H - dh) * 0.5;
  ctx.drawImage(imgOrCanvas, dx, dy, dw, dh);

  const d = ctx.getImageData(0, 0, W, H).data;
  photoRGB = new Float32Array(tot * 3);
  photoLum = new Float32Array(tot);

  for (let i = 0; i < tot; i++) {
    let r = d[i * 4] / 255, g = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255;
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    r = Math.min(1, Math.max(0, l + (r - l) * 1.08));
    g = Math.min(1, Math.max(0, l + (g - l) * 1.08));
    b = Math.min(1, Math.max(0, l + (b - l) * 1.08));
    photoRGB[i * 3] = r;
    photoRGB[i * 3 + 1] = g;
    photoRGB[i * 3 + 2] = b;
    photoLum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }

  // Calculate center face luminance distribution for auto-levels & adaptive face exposure
  let minL = 1, maxL = 0, sumL = 0, facePixelCount = 0;
  for (let y = Math.floor(H * 0.15); y < Math.floor(H * 0.65); y++) {
    for (let x = Math.floor(W * 0.25); x < Math.floor(W * 0.75); x++) {
      const l = photoLum[y * W + x];
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
      sumL += l;
      facePixelCount++;
    }
  }
  faceMinLum = minL;
  faceMaxLum = Math.max(minL + 0.25, maxL);
  const faceMidLum = sumL / Math.max(1, facePixelCount);
  faceExposureBoost = Math.min(1.45, Math.max(1.0, 0.48 / Math.max(0.18, faceMidLum)));

  const sharpRGB = new Float32Array(tot * 3);
  sharpRGB.set(photoRGB);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const blurL = (photoLum[i - W] + photoLum[i - 1] + photoLum[i] + photoLum[i + 1] + photoLum[i + W]) * 0.2;
      const diff = photoLum[i] - blurL;
      // Gentle asymmetric detail enhancement: enhances crisp highlights without deepening delicate facial shadows
      const det = diff >= 0 ? diff * 0.28 : Math.max(-0.025, diff * 0.12);
      sharpRGB[i * 3] = Math.min(1, Math.max(0, photoRGB[i * 3] + det));
      sharpRGB[i * 3 + 1] = Math.min(1, Math.max(0, photoRGB[i * 3 + 1] + det));
      sharpRGB[i * 3 + 2] = Math.min(1, Math.max(0, photoRGB[i * 3 + 2] + det));
    }
  }
  photoRGB = sharpRGB;

  // Compute high-definition edges first so photoEdge is available for CDF weighting
  photoEdge = new Float32Array(tot);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const gx = Math.abs(photoLum[i + 1] - photoLum[i - 1]);
      const gy = Math.abs(photoLum[i + W] - photoLum[i - W]);
      photoEdge[i] = Math.min(1, (gx + gy) * 3.0);
    }
  }

  // Continuous Isotropic 2D Portrait CDF:
  // Smoothly balances facial contours, edges, and subject luminosity without harsh cutoffs
  photoCDF = new Float32Array(tot);
  let acc = 0;
  for (let y = 0; y < H; y++) {
    const ny = 1 - (y / H) * 2;
    for (let x = 0; x < W; x++) {
      const nx = (x / W) * 2 - 1;
      const i = y * W + x;
      const r = photoRGB[i * 3], g = photoRGB[i * 3 + 1], b = photoRGB[i * 3 + 2];
      const lum = photoLum[i];
      const edge = photoEdge[i];

      // Soft natural boundary feathering (outer 6%)
      const edgeDistX = Math.max(0.0, (Math.abs(nx) - 0.88) / 0.12);
      const edgeDistY = Math.max(0.0, (Math.abs(ny) - 0.90) / 0.10);
      const borderFade = Math.max(0.0, 1.0 - Math.min(1.0, edgeDistX * edgeDistX + edgeDistY * edgeDistY));

      // Organic detail and luminance weighting
      const edgeWeight = 1.0 + Math.min(2.2, edge * 2.2);
      const lumWeight = 0.52 + 0.48 * Math.sqrt(Math.max(0.02, lum));

      // Smooth skin guidance (gentle tone weight without harsh binary cutoffs)
      const skinIndicator = (r > g * 0.88) && (r > b * 0.82) && (lum > 0.06);
      const toneWeight = skinIndicator ? 1.55 : 1.0;

      const isSubject = (lum > 0.015 || edge > 0.012 || r > 0.02 || g > 0.02 || b > 0.02);
      const w = isSubject ? (lumWeight * edgeWeight * toneWeight * borderFade) : 0;
      acc += w;
      photoCDF[i] = acc;
    }
  }
  if (acc > 0) {
    for (let i = 0; i < tot; i++) photoCDF[i] /= acc;
  }

  lastPortraitSource = imgOrCanvas;
  mode2Dirty = true;
  mode3Dirty = true;

  const scX = 3.40 * Math.min(1.22, Math.max(0.72, photoAspect));
  if (window.U && U.uPhotoScale) {
    U.uPhotoScale.value.set(scX, 3.80);
  }

  renderMode1TypographyCanvas();
  // Defer heavy Mode 2 & Mode 3 textures until user switches into Custom/Mosaic mode
  if (typeof window.currentMode === 'string') {
    window.ensurePortraitModeTextures(window.currentMode);
  }
}
window.processPortraitSource = processPortraitSource;

/**
 * Lazily build Mode 2 (Parchment) or Mode 3 (Mosaic) portrait textures only when active.
 * @param {'text'|'custom'|'mosaic'} mode
 */
function ensurePortraitModeTextures(mode) {
  if (!photoRGB) return;
  if (mode === 'custom' && mode2Dirty) {
    mode2Dirty = false;
    renderMode2ParchmentCanvas();
  } else if (mode === 'mosaic' && mode3Dirty) {
    mode3Dirty = false;
    renderMode3MosaicCanvas();
  }
}
window.ensurePortraitModeTextures = ensurePortraitModeTextures;

/* Standard 2D Bayer Morton Bit-Reversal Rank Function:
   Guarantees 100% isotropic sub-sampling across the entire 2D image plane.
   When uKeep drops on zoom, particles are culled in a uniform checkerboard pattern,
   completely preventing quad overdraw and fragment exhaustion! */
function bayerRank2D(gx, gy) {
  let v = 0;
  for (let b = 0; b < 10; b++) {
    v = (v << 2) | (((gx & 1) << 1) | (gy & 1));
    gx >>= 1;
    gy >>= 1;
  }
  return (v + 0.5) / 1048576;
}
window.bayerRank2D = bayerRank2D;

/* Gap-Free Continuous 2D Bayer-Progressive Sampler:
   Sorts grid cells by 20-bit Morton Bayer rank in O(N) time and adds organic sub-cell jitter.
   Preserves gap-free silhouette at full density while enabling progressive geo.instanceCount culling
   and preventing horizontal/vertical line artifacts when zooming in! */
function samplePortraitParticles(N, posOut, colOut) {
  if (!photoRGB) processPortraitSource(getDefaultPortraitSource());
  const W = PHOTO_W, H = PHOTO_H;
  const aspect = window.photoAspect || 0.85;
  const scaleX = 3.40 * Math.min(1.22, Math.max(0.72, aspect));
  const scaleY = 3.80;
  const Mx = Math.max(1, Math.round(Math.sqrt(N * (W / H))));
  const My = Math.max(1, Math.ceil(N / Mx));

  const ranks = new Int32Array(N);
  const tmpOrder = new Int32Array(N);
  const order = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    let gx = i % Mx, gy = (i / Mx) | 0, v = 0;
    for (let b = 0; b < 10; b++) {
      v = (v << 2) | (((gx & 1) << 1) | (gy & 1));
      gx >>= 1;
      gy >>= 1;
    }
    ranks[i] = v;
    order[i] = i;
  }

  // Two-pass 10-bit radix sort (~3ms for 300k) puts top Bayer points first in [0..N-1]
  const counts = new Int32Array(1024);
  for (let i = 0; i < N; i++) counts[ranks[i] & 1023]++;
  for (let c = 1; c < 1024; c++) counts[c] += counts[c - 1];
  for (let i = N - 1; i >= 0; i--) {
    const idx = order[i];
    tmpOrder[--counts[ranks[idx] & 1023]] = idx;
  }
  counts.fill(0);
  for (let i = 0; i < N; i++) counts[(ranks[tmpOrder[i]] >>> 10) & 1023]++;
  for (let c = 1; c < 1024; c++) counts[c] += counts[c - 1];
  for (let i = N - 1; i >= 0; i--) {
    const idx = tmpOrder[i];
    order[--counts[(ranks[idx] >>> 10) & 1023]] = idx;
  }

  for (let i = 0; i < N; i++) {
    const cell = order[i];
    const gx = cell % Mx, gy = (cell / Mx) | 0;
    const jx = (Math.random() - 0.5) * 0.76;
    const jy = (Math.random() - 0.5) * 0.76;
    const ux = Math.min(0.999, Math.max(0.001, (gx + 0.5 + jx) / Mx));
    const uy = Math.min(0.999, Math.max(0.001, (gy + 0.5 + jy) / My));
    const px = (ux * W) | 0, py = (uy * H) | 0;
    const lo = py * W + px;

    const nx = ux * 2 - 1, ny = 1 - uy * 2;
    const x = nx * scaleX, y = ny * scaleY;

    const pR = photoRGB[lo * 3], pG = photoRGB[lo * 3 + 1], pB = photoRGB[lo * 3 + 2];
    const pLum = photoLum ? photoLum[lo] : (0.299 * pR + 0.587 * pG + 0.114 * pB);

    const gFace = Math.exp(-(nx * nx / 0.56 + (ny - 0.06) * (ny - 0.06) / 0.44));
    const z = 0.44 * gFace + 0.18 * pLum * gFace;

    posOut[i * 3]     = x;
    posOut[i * 3 + 1] = y;
    posOut[i * 3 + 2] = z;

    colOut[i * 3]     = Math.min(1, Math.max(0.02, pR));
    colOut[i * 3 + 1] = Math.min(1, Math.max(0.02, pG));
    colOut[i * 3 + 2] = Math.min(1, Math.max(0.02, pB));
  }
}
window.samplePortraitParticles = samplePortraitParticles;

/* Upgraded Multi-line High-Resolution 3D Text Sampler */
function wrapTextLines(raw) {
  const text = (raw || 'LOVE').trim() || 'LOVE';
  if (text.includes('|')) return text.split('|').map(s => s.trim()).filter(Boolean).slice(0, 4);
  if (text.length <= 16) return [text];
  const words = text.split(/\s+/);
  const maxPerLine = text.length <= 32 ? Math.ceil(text.length / 2) : Math.ceil(text.length / 3);
  const lines = [];
  let curLine = '';
  for (const w of words) {
    if (!curLine) curLine = w;
    else if ((curLine + ' ' + w).length <= maxPerLine + 3) curLine += ' ' + w;
    else {
      lines.push(curLine);
      curLine = w;
    }
  }
  if (curLine) lines.push(curLine);
  if (lines.length === 1 && text.length > 18) {
    const mid = Math.ceil(text.length / 2);
    return [text.slice(0, mid), text.slice(mid)];
  }
  return lines.slice(0, 4);
}

function textPts(N, o) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 640;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const lines = wrapTextLines(window.currentName || 'LOVE');
  const fam = '"Cinzel", "Montserrat", "Plus Jakarta Sans", "Hind Siliguri", "Segoe UI", sans-serif';
  let f = lines.length === 1 ? 280 : lines.length === 2 ? 195 : lines.length === 3 ? 145 : 115;
  x.font = `900 ${f}px ${fam}`;
  let maxW = 0;
  lines.forEach(l => {
    const w = x.measureText(l).width;
    if (w > maxW) maxW = w;
  });
  if (maxW > 1920) {
    f = Math.max(46, Math.floor(f * 1920 / maxW));
    x.font = `900 ${f}px ${fam}`;
  }
  const lineH = f * 1.18, totalH = lineH * (lines.length - 1), startY = 320 - totalH / 2;
  lines.forEach((l, idx) => x.fillText(l, 1024, startY + idx * lineH));

  const d = x.getImageData(0, 0, 2048, 640).data, L = [];
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] > 110) L.push((i - 3) >> 2);
  }
  if (!L.length) L.push(1024 + 320 * 2048);
  const spanScale = lines.length > 1 || (window.currentName || 'LOVE').length > 14 ? 0.0052 : 0.0046;
  for (let i = 0; i < N; i++) {
    const q = L[(Math.random() * L.length) | 0], px = q % 2048, py = (q / 2048) | 0;
    o[i * 3] = (px - 1024) * spanScale + (Math.random() - 0.5) * 0.01;
    o[i * 3 + 1] = -(py - 320) * spanScale;
    o[i * 3 + 2] = (Math.random() - 0.5) * 0.25;
  }
}

/* Custom Text Application Handler */
let _portraitTextSyncTimer = null;
function syncPortraitTypographyTextures(immediate) {
  mode2Dirty = true;
  clearTimeout(_portraitTextSyncTimer);
  const runSync = () => {
    if (typeof photoRGB !== 'undefined' && photoRGB) {
      const onPortrait = (typeof cur !== 'undefined' && cur === 9);
      if (onPortrait) {
        renderMode1TypographyCanvas(window.isPortraitMono || false);
        if (window.portraitStyle === 'parchment') {
          ensurePortraitModeTextures('custom');
        }
      }
    }
  };
  if (immediate) runSync();
  else _portraitTextSyncTimer = setTimeout(runSync, 140);
}

function updatePhraseSlotBadge() {
  const badge = $('phraseSlotBadge');
  if (!badge) return;
  if (customPhraseCount === 0) {
    badge.textContent = lang === 'bn' ? '4 / 32 (ডেমো)' : '4 / 32 (Demo)';
    badge.classList.remove('is-limit');
  } else {
    badge.textContent = customPhraseCount + ' / ' + MAX_TILES + (lang === 'bn' ? ' টি বাক্য' : ' phrases');
    badge.classList.toggle('is-limit', customPhraseCount >= MAX_TILES);
  }
}
window.updatePhraseSlotBadge = updatePhraseSlotBadge;

function applyCustomTextFromInput(showToastMsg = true) {
  const inputEl = $('customLetterInput');
  const raw = (inputEl && inputEl.value || '').trim();
  if (!raw) {
    customPhraseCount = 0;
    const nm = ($('name') && $('name').value || 'LOVE').trim();
    const fallbackPhrases = [nm + ' ❤', 'আমি তোমাকে ভালোবাসি', 'I love you forever', nm + ' ♥'];
    activePhrases = fallbackPhrases;
    renderTextAtlas(fallbackPhrases);
    if (window.U && U.uPh) U.uPh.value = 4;
    updatePhraseSlotBadge();
    syncPortraitTypographyTextures(true);
    if (typeof updateTopStats === 'function') updateTopStats();
    if (showToastMsg && inputEl) {
      inputEl.focus();
      toast(lang === 'bn'
        ? '✍ আগে বক্সে আপনার মনের কথা লিখুন, অথবা 💌 প্রেমের চিঠি বাটনে ক্লিক করুন!'
        : '✍ Please write your text in the box first, or click 💌 Love Letter!');
    }
    return;
  }
  const parsed = parseCustomTextToPhrases(raw);
  customPhraseCount = parsed.length;
  activePhrases = parsed;
  renderTextAtlas(parsed);
  if (window.U && U.uPh) U.uPh.value = Math.min(32, parsed.length);
  updatePhraseSlotBadge();
  syncPortraitTypographyTextures(showToastMsg);
  if (typeof updateTopStats === 'function') updateTopStats();

  if (showToastMsg) {
    modeWavePhase = 0.01;
    playChime(587.33);
    if (IS_MOBILE && document.activeElement === inputEl) inputEl.blur();
    toast(lang === 'bn'
      ? `✨ আপনার লেখা (${customPhraseCount}টি বাক্যাংশ) দিয়ে পুরো থ্রিডি মহাবিশ্ব তৈরি হয়েছে! জুম করে পড়ুন`
      : `✨ Built 3D Universe with your ${customPhraseCount} custom phrase(s)! Zoom in to read`);
  }
}







