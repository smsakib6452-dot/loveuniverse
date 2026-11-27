/* =========================================================================
   LOVE UNIVERSE - SAKIB'S CREATION
   Main Application Architecture, Three.js Scene, Interaction & Rendering
   ========================================================================= */

/**
 * Display a plain-text status or error message in the overlay box.
 * @param {string} text
 */
function showOverlayMessage(text) {
  const msg = $('msg');
  if (!msg) return;
  msg.style.display = 'flex';
  msg.style.opacity = 1;
  ($('msgTxt') || msg).textContent = text;
}

/**
 * Safely attach an event property/handler when the element exists in the DOM.
 * @param {string} id
 * @param {string} prop
 * @param {Function} fn
 */
function bindEl(id, prop, fn) {
  const el = $(id);
  if (el) el[prop] = fn;
}

/* Global Error Reporter - Shows JS errors on screen instead of black screen */
window.addEventListener('error', (e) => {
  showOverlayMessage(
    '⚠ JS Error: ' + (e.message || String(e.error)) +
    ' (' + (e.filename || '') + ':' + (e.lineno || 0) + ')'
  );
  console.error('Global JS Error:', e);
});
window.addEventListener('unhandledrejection', (e) => {
  showOverlayMessage('⚠ Unhandled Rejection: ' + String(e.reason || e));
  console.error('Unhandled Rejection:', e);
});

/* Safe element selector helper (avoids ReferenceError if $ is undefined) */
if (typeof window.$ !== 'function') {
  window.$ = (id) => document.getElementById(id);
}
/* ---- Core Three.js Scene & Camera ---- */
const cv = $('gl') || $('c');
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.005, 100);

/* Lightweight Deep-Space Starfield for Atmospheric 3D Depth */
let starField = null;
(function initCosmicStarfield() {
  if (!THREE.Points || !THREE.PointsMaterial || !THREE.BufferGeometry) return;
  const STAR_COUNT = IS_MOBILE ? 750 : 1250;
  const pos = new Float32Array(STAR_COUNT * 3);
  const col = new Float32Array(STAR_COUNT * 3);
  const palette = [
    [1.0, 0.85, 0.94],
    [1.0, 0.90, 0.70],
    [0.78, 0.88, 1.0],
    [0.95, 0.72, 1.0]
  ];
  for (let i = 0; i < STAR_COUNT; i++) {
    const u = Math.random() * 2 - 1;
    const theta = Math.random() * Math.PI * 2;
    const sinPhi = Math.sqrt(Math.max(0, 1 - u * u));
    const r = 15 + Math.random() * 26;
    pos[i * 3] = r * sinPhi * Math.cos(theta);
    pos[i * 3 + 1] = r * sinPhi * Math.sin(theta);
    pos[i * 3 + 2] = r * u;
    const c = palette[(Math.random() * palette.length) | 0];
    const b = 0.45 + Math.random() * 0.55;
    col[i * 3] = c[0] * b;
    col[i * 3 + 1] = c[1] * b;
    col[i * 3 + 2] = c[2] * b;
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sMat = new THREE.PointsMaterial({
    size: 0.085,
    vertexColors: true,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  starField = new THREE.Points(sGeo, sMat);
  scene.add(starField);
})();
const renderer = new THREE.WebGLRenderer({
  canvas: cv,
  antialias: false,
  alpha: false,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: false
});
renderer.setClearColor(0x05010a);
// 60 FPS Adaptive Fill-Rate: 1.0x on mobile (prevents battery drain & heat), 1.25x on desktop
renderer.setPixelRatio(Math.min(IS_MOBILE ? 1.0 : 1.25, window.devicePixelRatio || 1));

// Clamp texture anisotropy to hardware capability
const maxAniso = Math.min(16, (renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function')
  ? renderer.capabilities.getMaxAnisotropy()
  : 4);
[tex, mosTex, mode1Tex, mode2Tex, mode3Tex].forEach(t => {
  if (t) t.anisotropy = Math.min(t.anisotropy || 4, maxAniso);
});

if (cv) {
  cv.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    showOverlayMessage(lang === 'bn'
      ? '⚠ ৩ডি গ্রাফিক্স কনটেক্সট সাময়িকভাবে বন্ধ হয়েছে — রিস্টোর হচ্ছে…'
      : '⚠ 3D graphics context paused — restoring…');
  });
  cv.addEventListener('webglcontextrestored', () => {
    const msg = $('msg');
    if (msg) msg.style.display = 'none';
    build(N);
  });
}

let baseZ = 7;
let targetZ = 7;

/* ---- WebGL Shader Uniforms Object ---- */
const U = {
  uTex: { value: tex },
  uMosTex: { value: mosTex },
  uMode1Tex: { value: mode1Tex },
  uMode2Tex: { value: mode2Tex },
  uMode3Tex: { value: mode3Tex },
  uRes: { value: new THREE.Vector2() },
  uPhotoScale: { value: new THREE.Vector2(3.15, 3.80) },
  uPh: { value: 32 },
  uMix: { value: 1 },
  uT: { value: 0 },
  uCol: { value: 1 },
  uBurst: { value: 0 },
  uHueBase: { value: 0.90 },
  uHueSpan: { value: 0.17 },
  uRoseCol: { value: 1 },
  uIsParchment: { value: 0 },
  uTextBoost: { value: 1 },
  uIsPhoto: { value: 0 },
  uCrisp: { value: 0 },
  uKeep: { value: 1 },
  uZSpread: { value: 0 },
  uNormalBlend: { value: 0 },
  uDenScale: { value: 1 },
  uMosaic: { value: 0 },
  uCustomMode: { value: 0 },
  uZoomRatio: { value: 1 },
  uModeWave: { value: 0 }
};
window.U = U;

/* ---- Shape & Geometry State ---- */
let cur = 0;
let prev = 0;
let currentMorphDuration = 2.0;
let geo = null;
let mesh = null;
let attrs = new Array(SHAPE_COUNT).fill(null);
let roseColAttr = null;
let photoColAttr = null;
let dummyColAttr = null;
let pendingInitialMode = null;

function getSafeColAttr(s) {
  if (s === 9) {
    if (!photoColAttr) ensureShape(9);
    return photoColAttr;
  }
  if (s === 5) {
    if (!roseColAttr) ensureShape(5);
    return roseColAttr;
  }
  if (!dummyColAttr || dummyColAttr.count !== N) {
    dummyColAttr = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  }
  return dummyColAttr;
}
let N = 0;
window.currentName = 'LOVE';

/* Resize Handler */
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  const s = renderer.getSize(new THREE.Vector2()).multiplyScalar(renderer.getPixelRatio());
  U.uRes.value.copy(s);
  const oldBase = baseZ;
  baseZ = cam.aspect < 0.95 ? Math.min(11.4, 7 * Math.pow(0.88 / Math.max(0.38, cam.aspect), 0.60)) : 7;
  const pBaseZ = cam.aspect < 0.95 ? Math.min(12.8, 8.6 * Math.pow(0.88 / Math.max(0.38, cam.aspect), 0.62)) : 8.4;
  const effectiveBase = (cur === 9) ? pBaseZ : baseZ;
  if (Math.abs(targetZ - oldBase) < 0.5) targetZ = effectiveBase;
}
window.addEventListener('resize', resize);
resize();
cam.position.z = baseZ * 1.35;
targetZ = baseZ;

/* ShaderMaterial Instance */
const mat = new THREE.ShaderMaterial({
  uniforms: U,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: vertexShaderSource,
  fragmentShader: fragmentShaderSource
});

const g3 = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

function updateBlendMode(s) {
  const isP = (s === 9) || targetMosaic > 0.5 || U.uMosaic.value > 0.15 || U.uIsParchment.value > 0.5;
  U.uNormalBlend.value = (s === 9 || U.uIsParchment.value > 0.5) ? 1 : 0;
  const wantBlend = isP ? THREE.NormalBlending : THREE.AdditiveBlending;
  if (mat.blending !== wantBlend) {
    mat.blending = wantBlend;
    mat.needsUpdate = true;
  }
}

function gen(t, N, o, colOut) {
  const r = Math.random;
  if (t === 3) return textPts(N, o);
  if (t === 5) return sampleRoseParticles(N, o, colOut);
  if (t === 9) return samplePortraitParticles(N, o, colOut);
  const nStam = (N * 0.12) | 0, nCore = (N * 0.10) | 0;
  const petalFracLotus = (N - nStam) / N;
  const petalFracFlower = (N - nCore) / N;
  const PHI = 0.618033988749895;

  for (let i = 0; i < N; i++) {
    const qFrac = (i * PHI) % 1;
    let x, y, z;
    if (t === 0) {
      // 0: Heart
      const a = r() * 6.2832, s = Math.pow(r(), 0.4);
      x = 16 * Math.pow(Math.sin(a), 3) / 16 * s * 2.7;
      y = ((13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16 * s + 0.05) * 2.7;
      z = (r() - 0.5) * 1.7 * (1 - 0.6 * s * s);
    } else if (t === 2) {
      // 2: Galaxy Spiral
      const d = Math.pow(r(), 0.55), a = d * 6 + (i % 3) * 2.094 + g3() * 0.4 * (1 - d * 0.4), R = d * 4.6;
      x = Math.cos(a) * R;
      z = Math.sin(a) * R;
      y = g3() * 0.28 * (1 - d);
    } else if (t === 4) {
      // 4: Infinity
      const a = r() * 6.2832, den = 1 + Math.sin(a) * Math.sin(a), tube = 0.42 * Math.pow(r(), 0.5), ta = r() * 6.2832;
      const cx = 4.2 * Math.cos(a) / den, cy = 4.2 * Math.sin(a) * Math.cos(a) / den, cz = 0.65 * Math.sin(a);
      x = cx + tube * Math.cos(ta);
      y = cy + tube * Math.sin(ta);
      z = cz + g3() * 0.35;
    } else if (t === 6) {
      // 6: Saturn (Interleaved planet vs ring so progressive culling preserves both)
      if (qFrac < 0.38) {
        const p = Math.acos(1 - 2 * r()), a = r() * 6.2832, R = 1.65 * (0.95 + r() * 0.08);
        x = R * Math.sin(p) * Math.cos(a);
        y = R * Math.cos(p);
        z = R * Math.sin(p) * Math.sin(a);
      } else {
        const a = r() * 6.2832, R = 2.35 + Math.pow(r(), 0.7) * 2.45;
        const rx = Math.cos(a) * R, rz = Math.sin(a) * R, ry = g3() * 0.08;
        const tilt = 0.42;
        x = rx;
        y = ry * Math.cos(tilt) - rz * Math.sin(tilt);
        z = ry * Math.sin(tilt) + rz * Math.cos(tilt);
      }
    } else if (t === 7) {
      // 7: Lotus (Interleaved petals vs stamens)
      const tilt = 0.38, ct = Math.cos(tilt), st = Math.sin(tilt);
      if (qFrac < petalFracLotus) {
        const pId = Math.floor(r() * 5), isIn = r() < 0.25;
        let u = r() * 2 - 1;
        const rt = r(), v = rt < 0.48 ? (0.92 + 0.08 * r()) : (Math.pow(r(), 0.65) * 0.92);
        if (rt >= 0.48 && rt < 0.65) u = Math.max(-1, Math.min(1, Math.round(u * 3) / 3 + g3() * 0.025));
        const arch = Math.pow(Math.cos(u * 1.508), 0.55) * (1 - 0.12 * Math.exp(-35 * u * u));
        const vEff = v * (0.15 + 0.85 * arch);
        const bAng = pId * 1.256637 + (isIn ? 0.628318 : 0);
        const aW = (isIn ? 0.46 : 0.62) * Math.sin(vEff * 1.885 + 0.15);
        const th = bAng + u * aW, scR = isIn ? 1.75 : 2.75, rad = scR * Math.sin(vEff * 1.6336);
        const cupZ = 0.65 * Math.sin(vEff * 2.356) - 0.25 * Math.pow(vEff, 2.5) + 0.16 * (1 - u * u) * vEff + (isIn ? 0.22 : 0) + (r() - 0.5) * 0.03;
        const px = rad * Math.cos(th), py = rad * Math.sin(th);
        x = px;
        y = py * ct - cupZ * st;
        z = py * st + cupZ * ct;
      } else {
        const sId = Math.floor(r() * 20), sAng = sId * 0.314159;
        const sv = r() < 0.45 ? (0.92 + 0.08 * r()) : (r() * 0.92);
        const sRad = 0.06 + 0.68 * Math.pow(sv, 1.35), sZ = 0.15 + 0.95 * Math.sin(sv * 1.822);
        const sx = sRad * Math.cos(sAng) + (r() - 0.5) * 0.035, sy = sRad * Math.sin(sAng) + (r() - 0.5) * 0.035, sz = sZ + (r() - 0.5) * 0.035;
        x = sx;
        y = sy * ct - sz * st;
        z = sy * st + sz * ct;
      }
    } else {
      // 8: Flower (Interleaved petals vs core)
      const tilt = 0.90, ct = Math.cos(tilt), st = Math.sin(tilt);
      let lx, ly, lz;
      if (qFrac < petalFracFlower) {
        const rr = r(), ring = rr < 0.26 ? 0 : (rr < 0.60 ? 1 : 2);
        const nRing = ring === 0 ? 8 : (ring === 1 ? 10 : 12);
        const pIdx = Math.floor(r() * nRing);
        const rOff = ring === 0 ? 0 : (ring === 1 ? 0.314159 : 0.261799);
        const thC = pIdx * (6.283185 / nRing) + rOff;
        const u = r() * 2 - 1, v = r() < 0.52 ? (0.90 + 0.10 * r()) : (Math.pow(r(), 0.7) * 0.90);
        const pW = Math.sin(v * 3.141593) * (1 - 0.18 * v);
        const aW = (ring === 0 ? 0.34 : (ring === 1 ? 0.36 : 0.35)) * pW;
        const th = thC + u * aW;
        const pLen = ring === 0 ? 1.65 : (ring === 1 ? 2.35 : 2.85);
        const oTilt = ring === 0 ? 0.42 : (ring === 1 ? 0.82 : 1.18);
        const bCup = 0.22 * (1 - u * u) * Math.sin(v * 3.141593);
        const sv = Math.sin(v * 1.69646);
        const rC = pLen * sv * Math.sin(oTilt) + bCup * Math.cos(oTilt);
        const hC = pLen * sv * Math.cos(oTilt) - bCup * Math.sin(oTilt) + 0.28 * u * u * Math.sin(v * 3.141593) - 0.55;
        lx = rC * Math.cos(th);
        lz = rC * Math.sin(th);
        ly = hC;
      } else {
        const ca = r() * 6.283185, cr = Math.sqrt(r()) * 0.58;
        const ch = -0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - (cr / 0.62) * (cr / 0.62)));
        lx = cr * Math.cos(ca);
        lz = cr * Math.sin(ca);
        ly = ch;
      }
      x = lx;
      y = ly * ct - lz * st + 0.25;
      z = ly * st + lz * ct;
    }
    o[i * 3] = x;
    o[i * 3 + 1] = y;
    o[i * 3 + 2] = z;
  }
}

function ensureShape(s) {
  if (attrs[s]) return attrs[s];
  const a = new Float32Array(N * 3);
  if (s === 5) {
    const rColArr = roseColAttr ? roseColAttr.array : new Float32Array(N * 3);
    gen(5, N, a, rColArr);
    if (!roseColAttr) roseColAttr = new THREE.InstancedBufferAttribute(rColArr, 3);
    else roseColAttr.needsUpdate = true;
  } else if (s === 9) {
    const pColArr = photoColAttr ? photoColAttr.array : new Float32Array(N * 3);
    gen(9, N, a, pColArr);
    if (!photoColAttr) photoColAttr = new THREE.InstancedBufferAttribute(pColArr, 3);
    else photoColAttr.needsUpdate = true;
  } else {
    gen(s, N, a, null);
  }
  attrs[s] = new THREE.InstancedBufferAttribute(a, 3);
  return attrs[s];
}

function updateTopStats() {
  if (!N) return;
  const t = I18N[lang];
  if ($('cnt')) $('cnt').textContent = N.toLocaleString(lang === 'bn' ? 'en-IN' : 'en-US');
  if ($('ilyLabel')) {
    if (currentMode === 'mosaic') $('ilyLabel').textContent = t.mosStatLabel;
    else if (currentMode === 'custom') $('ilyLabel').textContent = t.customStatLabel;
    else $('ilyLabel').textContent = t.ily;
  }
  if ($('subStatNum')) {
    if (currentMode === 'mosaic') $('subStatNum').textContent = String(tileImages.length > 0 ? tileImages.length : MAX_TILES);
    else if (currentMode === 'custom') $('subStatNum').textContent = String(customPhraseCount > 0 ? customPhraseCount : 4);
    else $('subStatNum').textContent = '32';
  }
  if ($('langWord')) {
    if (currentMode === 'mosaic') $('langWord').textContent = tileImages.length > 0 ? t.mosSubWord : t.mosDemoWord;
    else if (currentMode === 'custom') $('langWord').textContent = customPhraseCount > 0 ? t.customSubWord : t.customDemoWord;
    else $('langWord').textContent = t.languages;
  }
}

function build(n) {
  say(lang === 'bn' ? 'ব্রহ্মাণ্ড তৈরি হচ্ছে…' : 'Building ' + n.toLocaleString('en-US') + ' particles…');
  setTimeout(() => {
    try {
      if (mesh) {
        scene.remove(mesh);
        geo.dispose();
      }
      N = n;
      perfKeepBias = 1.0;
      avgFrameMs = 16.6;
      U.uDenScale.value = Math.pow(300000 / Math.max(10000, N), 0.55);
      geo = new THREE.InstancedBufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
      geo.setIndex([0, 1, 2, 0, 2, 3]);

      attrs = new Array(SHAPE_COUNT).fill(null);
      roseColAttr = null;
      photoColAttr = null;

      // ⚡ High-Density Adaptive Pixel Ratio:
      // At >= 100k, 1.0x DPR preserves crispness while cutting GPU fragment fill-rate by ~31%!
      const targetDPR = (N >= 100000) ? 1.0 : (IS_MOBILE ? 1.0 : 1.20);
      if (renderer.getPixelRatio() !== targetDPR) {
        renderer.setPixelRatio(targetDPR);
        resize();
      }

      // ⚡ Lazy Shape Generation: only generate the active shape immediately!
      // Drastically cuts CPU freeze from multiple seconds to milliseconds at 200k/300k.
      const activeAttr = ensureShape(cur);
      geo.setAttribute('aCol', getSafeColAttr(cur));
      U.uIsPhoto.value = cur === 9 ? 1 : 0;
      U.uRoseCol.value = (cur === 9) ? (window.portraitStyle && window.portraitStyle !== 'color' ? 0.0 : 1.0) : (cur === 5 ? 1.0 : 0.0);
      U.uCrisp.value = (cur === 5 || cur === 7 || cur === 8 || cur === 9 || cur === 3) ? 1 : 0;
      updateBlendMode(cur);

      // Progressive index-stratified rank [0..1): matches geo.instanceCount culling directly
      const R = new Float32Array(N * 2);
      for (let i = 0; i < N; i++) {
        R[i * 2] = (i + Math.random()) / N;
        R[i * 2 + 1] = Math.random();
      }
      geo.setAttribute('aR', new THREE.InstancedBufferAttribute(R, 2));
      geo.setAttribute('aA', activeAttr);
      geo.setAttribute('aB', activeAttr);
      geo.instanceCount = N;

      mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      scene.add(mesh);
      U.uMix.value = 1;
      updateTopStats();
      if (pendingInitialMode) {
        const initM = pendingInitialMode;
        pendingInitialMode = null;
        setUniverseMode(initM, true);
      }
      if (cur === 9) {
        if (typeof window.updatePortraitCellSize === 'function') {
          window.updatePortraitCellSize(N);
        }
        updateThemeDropdownForShape(true);
        applyPortraitStyle(window.portraitStyle || (window.isPortraitMono ? 'mono' : 'color'), false);
        if (typeof window.ensurePortraitModeTextures === 'function') {
          window.ensurePortraitModeTextures(currentMode);
        }
        if (!hasCustomPhoto) syncDefaultPortraitWhenReady();
      }

      if ($('msg')) {
        $('msg').style.opacity = 0;
        setTimeout(() => $('msg').style.display = 'none', 450);
      }
    } catch (err) {
      console.error('Build error:', err);
      showOverlayMessage('⚠ Build error: ' + err.message);
    }
  }, 30);
}

function setShape(s) {
  if (s === cur && U.uMix.value >= 1) return;
  // If user switches shapes rapidly during mid-morph, accelerate transition so particles settle crisply
  currentMorphDuration = (U.uMix.value < 0.85) ? 1.4 : 2.0;
  prev = cur;
  cur = s;
  const prevAttr = ensureShape(prev);
  const nextAttr = ensureShape(cur);

  if (s === 5 || s === 7 || s === 8 || s === 9 || s === 3 || s === 0) {
    tY = Math.round(tY / 6.283185) * 6.283185;
    tX = 0;
  } else if (s === 2 || s === 6) {
    tY = Math.round(tY / 6.283185) * 6.283185;
    tX = 0.55;
  }
  U.uCrisp.value = (s === 5 || s === 7 || s === 8 || s === 9 || s === 3) ? 1 : 0;
  updateBlendMode(s);

  if (s === 9) {
    ensureShape(9);
    geo.setAttribute('aCol', getSafeColAttr(9));
    U.uIsPhoto.value = 1;
    updateThemeDropdownForShape(true);
    applyPortraitStyle(window.portraitStyle || (window.isPortraitMono ? 'mono' : 'color'), false);
    if (!hasCustomPhoto) syncDefaultPortraitWhenReady();
    const pBaseZ = cam.aspect < 0.95 ? Math.min(12.8, 8.6 * Math.pow(0.88 / Math.max(0.38, cam.aspect), 0.62)) : 8.4;
    targetZ = pBaseZ;
    if (typeof window.updatePortraitCellSize === 'function') {
      window.updatePortraitCellSize(N);
    }
  } else if (s === 5) {
    ensureShape(5);
    geo.setAttribute('aCol', getSafeColAttr(5));
    U.uIsPhoto.value = 0;
    U.uRoseCol.value = 1.0;
    lastShapeTheme = 5;
    updateThemeDropdownForShape(false);
    applyTheme(5);
    targetZ = baseZ;
  } else {
    geo.setAttribute('aCol', getSafeColAttr(s));
    U.uIsPhoto.value = 0;
    U.uRoseCol.value = 0.0;
    const defaultThemes = {
      0: 0, // Heart -> Pink Love
      2: 2, // Galaxy -> Cyber Cyan
      3: 0, // Text -> Pink Love
      4: 3, // Infinity -> Royal Nebula
      6: 1, // Saturn -> Sakib Sunset
      7: 0, // Lotus -> Pink Love
      8: 4  // Flower -> Rainbow
    };
    if (lastShapeTheme === 5) {
      lastShapeTheme = defaultThemes[s] ?? 0;
    }
    updateThemeDropdownForShape(false);
    applyTheme(lastShapeTheme);
    U.uRoseCol.value = 0.0;
    targetZ = baseZ;
  }

  geo.setAttribute('aA', prevAttr);
  geo.setAttribute('aB', nextAttr);
  U.uMix.value = 0;

  document.body.classList.toggle('portrait-active', s === 9);
  document.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', +b.dataset.s === s));
  updateTopStats();
  playChime(320 + s * 45);
}

function updateTextParticles(val, switchShape = true) {
  const raw = val || 'LOVE';
  window.currentName = raw.replace(/[a-z]/g, c => c.toUpperCase());
  if ($('charCnt')) $('charCnt').textContent = raw.length + '/60';
  const aAttr = ensureShape(3);
  textPts(N, aAttr.array);
  aAttr.needsUpdate = true;
  if (switchShape) {
    if (cur !== 3) setShape(3);
    else {
      geo.setAttribute('aA', aAttr);
      U.uMix.value = 1;
    }
  }
  idle = performance.now();
}

/* Mode Switcher Engine */
let modeSwapTimer = null;
function setUniverseMode(mode, silent = false) {
  const prevMode = currentMode;
  currentMode = mode;
  window.currentMode = mode;
  const isMos = mode === 'mosaic';
  const isCust = mode === 'custom';
  targetMosaic = isMos ? 1 : 0;
  targetCustomMode = isCust ? 1 : 0;

  if (prevMode !== mode) {
    modeWavePhase = 0.01;
    idle = performance.now();
    if (isMos || cur === 9 || cur === 5 || cur === 0 || cur === 3) {
      tY = Math.round(tY / 6.283185) * 6.283185;
      tX = 0;
    }
    playChime(isMos ? 659.25 : (isCust ? 587.33 : 523.25));
  }

  if ($('tabText')) {
    $('tabText').classList.toggle('on', mode === 'text');
    $('tabText').setAttribute('aria-selected', String(mode === 'text'));
    $('tabText').tabIndex = mode === 'text' ? 0 : -1;
  }
  if ($('tabCustom')) {
    $('tabCustom').classList.toggle('on', isCust);
    $('tabCustom').setAttribute('aria-selected', String(isCust));
    $('tabCustom').tabIndex = isCust ? 0 : -1;
  }
  if ($('tabMosaic')) {
    $('tabMosaic').classList.toggle('on', isMos);
    $('tabMosaic').setAttribute('aria-selected', String(isMos));
    $('tabMosaic').tabIndex = isMos ? 0 : -1;
    if (isMos && !hasCustomPhoto) syncDefaultPortraitWhenReady();
  }
  if ($('customTextPanel')) $('customTextPanel').classList.toggle('show', isCust);
  if ($('mosaicPanel')) $('mosaicPanel').classList.toggle('show', isMos);

  clearTimeout(modeSwapTimer);
  if (mode === 'text') {
    modeSwapTimer = setTimeout(() => {
      activePhrases = DEFAULT_PH.slice();
      renderTextAtlas(DEFAULT_PH);
      U.uPh.value = 32;
      if (typeof renderMode1TypographyCanvas === 'function' && cur === 9) {
        renderMode1TypographyCanvas(window.isPortraitMono || false);
      }
      if (typeof window.ensurePortraitModeTextures === 'function') {
        window.ensurePortraitModeTextures(mode);
      }
    }, prevMode === 'custom' ? 130 : 0);
  } else if (isCust) {
    modeSwapTimer = setTimeout(() => {
      applyCustomTextFromInput(false);
    }, prevMode === 'text' ? 130 : 0);
  } else {
    U.uPh.value = MAX_TILES;
    if (typeof window.ensurePortraitModeTextures === 'function') {
      window.ensurePortraitModeTextures(mode);
    }
  }

  updateBlendMode(cur);
  updateTopStats();
  if (typeof updateZoomReadLabel === 'function') updateZoomReadLabel();

  if (!silent) {
    if (isMos) {
      toast(lang === 'bn' ? '🖼 ফটো মোজাইক স্টুডিও: প্রতিটি মিনি-ছবি এখন সম্পূর্ণ স্পষ্ট ও নিখুঁত!' : '🖼 Photo Mosaic Studio: Every mini-photo is crystal-clear & non-overlapping!');
    } else if (isCust) {
      toast(lang === 'bn' ? '📝 নিজের চিঠি, উক্তি বা নাম লিখে সব থ্রিডি শেপ ও পোর্ট্রেট সাজান!' : '📝 Custom Text Mode: Write your letter, quotes or traits to shape 3D particles!');
    } else {
      toast(lang === 'bn' ? '✨ ৩২ ভাষার ভালোবাসার বাক্য মোড চালু হয়েছে' : '✨ 32-Language "I love you" Mode active');
    }
  }
}

/* Theme Manager */
let lastShapeTheme = 0;
window.isPortraitMono = false;
window.portraitStyle = 'color';

/**
 * Apply one of 5 Studio Portrait finish themes without rebuilding particle buffers.
 * @param {'color'|'mono'|'amber'|'gold'|'parchment'} style
 * @param {boolean} [showToastMsg=true]
 */
function applyPortraitStyle(style, showToastMsg = true) {
  const valid = style || 'color';
  window.portraitStyle = valid;
  window.isPortraitMono = (valid === 'mono');

  if (valid === 'parchment') {
    if (typeof window.ensurePortraitModeTextures === 'function') {
      window.ensurePortraitModeTextures('custom');
    }
    U.uCustomMode.value = 1;
    U.uIsParchment.value = 1;
    U.uRoseCol.value = 0.0;
    U.uHueBase.value = 0.09;
    U.uHueSpan.value = 0.02;
  } else {
    U.uIsParchment.value = 0;
    U.uCustomMode.value = currentMode === 'custom' ? 1 : 0;
    if (valid === 'amber') {
      U.uHueBase.value = 0.065;
      U.uHueSpan.value = 0.06;
      U.uRoseCol.value = 0.0;
    } else if (valid === 'gold') {
      U.uHueBase.value = 0.125;
      U.uHueSpan.value = 0.04;
      U.uRoseCol.value = 0.0;
    } else if (valid === 'mono') {
      U.uHueBase.value = 0.0;
      U.uHueSpan.value = 0.0;
      U.uRoseCol.value = 0.0;
    } else {
      U.uHueBase.value = 0.90;
      U.uHueSpan.value = 0.17;
      U.uRoseCol.value = 1.0;
    }
    if (typeof renderMode1TypographyCanvas === 'function') {
      renderMode1TypographyCanvas(valid === 'mono');
    }
  }
  updateBlendMode(cur);

  if (showToastMsg) {
    const labels = {
      color: lang === 'bn' ? '🎨 অরিজিনাল কালার পোর্ট্রেট' : '🎨 Original Color Portrait',
      mono: lang === 'bn' ? '🖤 ক্লাসিক সিলভার মনোক্রোম পোর্ট্রেট' : '🖤 Classic B&W Silver Chiaroscuro',
      amber: lang === 'bn' ? '🔥 অ্যাম্বার কিয়ারোস্কিউরো পোর্ট্রেট' : '🔥 Amber Chiaroscuro Portrait',
      gold: lang === 'bn' ? '👑 রয়্যাল গোল্ড ফয়েল পোর্ট্রেট' : '👑 Royal Gold Foil Portrait',
      parchment: lang === 'bn' ? '📜 ভিন্টেজ পার্চমেন্ট পোর্ট্রেট' : '📜 Vintage Parchment Calligraphy Portrait'
    };
    toast(labels[valid] || labels.color);
  }
}

function updateThemeDropdownForShape(isPortrait) {
  const sel = $('theme');
  if (!sel) return;
  const isBn = (lang === 'bn');
  if (isPortrait) {
    sel.innerHTML = `
      <option value="color">🎨 ${isBn ? 'অরিজিনাল কালার' : 'Original Color'}</option>
      <option value="mono">🖤 ${isBn ? 'ক্লাসিক সাদাকালো' : 'Classic B&W'}</option>
      <option value="amber">🔥 ${isBn ? 'অ্যাম্বার আভা' : 'Warm Amber'}</option>
      <option value="gold">✨ ${isBn ? 'সোনালি আভা' : 'Royal Gold'}</option>
      <option value="parchment">📜 ${isBn ? 'পুরনো কাগজ' : 'Vintage Paper'}</option>
    `;
    sel.value = window.portraitStyle || (window.isPortraitMono ? 'mono' : 'color');
    sel.title = isBn ? 'পোর্ট্রেট আর্ট থিম' : 'Portrait Art Theme';
  } else {
    const th = (I18N[lang] && I18N[lang].themes) || I18N.en.themes;
    sel.innerHTML = `
      <option value="0">${th[0]}</option>
      <option value="1">${th[1]}</option>
      <option value="2">${th[2]}</option>
      <option value="3">${th[3]}</option>
      <option value="4">${th[4]}</option>
      <option value="5">${th[5]}</option>
      <option value="6">${th[6]}</option>
      <option value="7">${th[7]}</option>
      <option value="8">${th[8]}</option>
    `;
    sel.value = String(lastShapeTheme);
    sel.title = isBn ? 'কালার ও আর্ট থিম' : 'Color & Art Themes';
  }
}

function applyTheme(idx) {
  const th = THEMES[idx] || THEMES[0];
  U.uHueBase.value = th.base;
  U.uHueSpan.value = th.span;
  U.uRoseCol.value = (cur === 5 || cur === 9) ? th.rose : 0.0;
  U.uIsParchment.value = th.parch || 0;
  updateBlendMode(cur);
}

/* Language Switcher */
function applyLang(l, notify = true, savePref = true) {
  lang = l;
  if (savePref) {
    try { localStorage.setItem('love_universe_lang', l); } catch (_) {}
  }
  const t = I18N[l] || I18N.en;
  const lBtn = $('langSwitch') || $('langBtn');
  if (lBtn) lBtn.textContent = t.switchBtn;
  if ($('titleTxt')) $('titleTxt').textContent = t.title;
  if ($('title')) $('title').textContent = t.title;
  if ($('tabText')) $('tabText').textContent = t.tabText;
  if ($('tabCustom')) $('tabCustom').textContent = t.tabCustom;
  if ($('tabMosaic')) $('tabMosaic').textContent = t.tabMosaic;
  if ($('applyCustomTextBtn')) $('applyCustomTextBtn').textContent = t.applyCustom;
  if ($('sampleLetterBtn')) $('sampleLetterBtn').textContent = t.sampleLetter;
  if ($('sampleTraitsBtn')) $('sampleTraitsBtn').textContent = t.sampleTraits;
  if ($('sampleQuoteBtn')) $('sampleQuoteBtn').textContent = t.sampleQuote;
  if ($('clearCustomTextBtn') && t.clearCustom) $('clearCustomTextBtn').textContent = t.clearCustom;
  if ($('snap')) {
    $('snap').dataset.label = t.snap;
    $('snap').title = l === 'bn' ? 'স্টুডিও ১০৮০×১৩৫০ পোস্টার' : 'Studio 1080x1350 Poster';
    $('snap').setAttribute('aria-label', l === 'bn' ? 'স্টুডিও HD পোস্টার সেভ করুন' : 'Capture Studio HD Poster snapshot');
  }
  if ($('rec')) {
    $('rec').dataset.label = t.rec;
    $('rec').title = l === 'bn' ? '৭২০×৯০০ MP4 ভিডিও রেকর্ড' : '720x900 MP4 Video';
    $('rec').setAttribute('aria-label', l === 'bn' ? 'ত্রিমাত্রিক ইউনিভার্স ভিডিও রেকর্ড করুন' : 'Record 3D universe video');
  }
  if ($('music')) {
    $('music').dataset.label = t.music;
    $('music').title = l === 'bn' ? 'রোমান্টিক পিয়ানো ও মিউজিক-বক্স' : 'Piano & Music-Box Serenade';
    $('music').setAttribute('aria-label', l === 'bn' ? 'রোমান্টিক পিয়ানো মিউজিক চালু বা বন্ধ করুন' : 'Play romantic piano and music box serenade');
  }
  if ($('boom')) {
    $('boom').dataset.label = t.burst;
    $('boom').title = l === 'bn' ? 'সুপারনোভা কণা বিস্ফোরণ' : 'Supernova Particle Burst';
    $('boom').setAttribute('aria-label', l === 'bn' ? 'সুপারনোভা কণা বিস্ফোরণ ঘটান' : 'Trigger supernova particle burst');
  }
  if ($('share')) {
    $('share').dataset.label = t.share;
    $('share').title = l === 'bn' ? 'শেয়ারযোগ্য লিংক কপি করুন' : 'Copy Shareable Link';
    $('share').setAttribute('aria-label', l === 'bn' ? 'শেয়ারযোগ্য লিংক কপি করুন' : 'Copy shareable universe link');
  }
  if ($('upBtn') && t.upBtn) {
    $('upBtn').textContent = t.upBtn;
    $('upBtn').title = l === 'bn' ? 'পোর্ট্রেট ছবি আপলোড করুন' : 'Upload portrait photo';
  }
  if ($('addTilesBtn')) $('addTilesBtn').textContent = t.addTiles || (l === 'bn' ? '🖼 ছবি যোগ করুন' : '🖼 Add Photos');
  if ($('targetFaceBtn') && t.targetFace) $('targetFaceBtn').textContent = t.targetFace;
  if ($('clearTilesBtn')) $('clearTilesBtn').textContent = t.clearTiles || (l === 'bn' ? '🗑 রিসেট' : '🗑 Reset');
  if ($('toggleUi')) $('toggleUi').textContent = document.body.classList.contains('clean-ui') ? (l === 'bn' ? '👁 দেখান' : '👁 Show') : '👁 UI';

  // Shape buttons, density ladder & hint follow the active language
  document.querySelectorAll('#shapeRow [data-s]').forEach(b => {
    const sId = b.dataset.s;
    const label = t.shapes && t.shapes[sId];
    if (label) b.textContent = label;
    if (l === 'bn') {
      b.setAttribute('aria-label', (t.shapes[sId] || 'শেপ') + ' থ্রিডি আকার নির্বাচন');
    } else {
      b.setAttribute('aria-label', (I18N.en.shapes[sId] || 'Shape') + ' 3D Shape Selection');
    }
  });

  const denSel = $('den');
  if (denSel && t.dens) {
    Array.from(denSel.options).forEach(o => {
      if (t.dens[o.value]) o.textContent = t.dens[o.value];
    });
    denSel.title = l === 'bn' ? 'কণার ঘনত্ব' : 'Particle Density';
    denSel.setAttribute('aria-label', l === 'bn' ? 'কণার ঘনত্ব নির্বাচন করুন' : 'Particle density');
  }

  // Snapshot Modal Translation
  if ($('snapModalTitle')) $('snapModalTitle').textContent = t.modalTitle || (l === 'bn' ? '✨ স্টুডিও HD পোস্টার প্রিভিউ' : '✨ Studio HD Poster Preview');
  if ($('snapDlBtn')) {
    $('snapDlBtn').textContent = t.dlBtn || (l === 'bn' ? '📥 HD পোস্টার ডাউনলোড (১০৮০×১৩৫০)' : '📥 Download HD Poster (1080×1350)');
    $('snapDlBtn').setAttribute('aria-label', l === 'bn' ? 'HD পোস্টার ডাউনলোড করুন ১০৮০ বাই ১৩৫০' : 'Download HD Poster 1080 by 1350');
  }
  if ($('snapCloseBtn')) {
    $('snapCloseBtn').textContent = t.closeBtn || (l === 'bn' ? '✕ বন্ধ করুন' : '✕ Close');
    $('snapCloseBtn').setAttribute('aria-label', l === 'bn' ? 'পোস্টার প্রিভিউ মডাল বন্ধ করুন' : 'Close poster preview modal');
  }
  if ($('recModalTitle')) $('recModalTitle').textContent = t.recModalTitle || (l === 'bn' ? '🎬 ৭২০×৯০০ HD ভিডিও প্রিভিউ' : '🎬 720×900 HD Video Preview');
  if ($('recDlBtn')) {
    $('recDlBtn').textContent = t.recDlBtn || (l === 'bn' ? '⬇ ভিডিও ডাউনলোড' : '⬇ Download Video');
    $('recDlBtn').setAttribute('aria-label', l === 'bn' ? 'রেকর্ড করা ভিডিও ডাউনলোড করুন' : 'Download recorded video');
  }
  if ($('recShareBtn')) {
    $('recShareBtn').textContent = t.recShareBtn || (l === 'bn' ? '📤 ফোনে সেভ / শেয়ার' : '📤 Save / Share Video');
    $('recShareBtn').setAttribute('aria-label', l === 'bn' ? 'ফোনে সেভ বা শেয়ার করুন' : 'Save or share video');
  }
  if ($('recCloseBtn')) {
    $('recCloseBtn').textContent = t.closeBtn || (l === 'bn' ? '✕ বন্ধ করুন' : '✕ Close');
    $('recCloseBtn').setAttribute('aria-label', l === 'bn' ? 'ভিডিও প্রিভিউ মডাল বন্ধ করুন' : 'Close video preview modal');
  }
  if ($('recIabHint') && $('recIabHint').textContent) {
    $('recIabHint').textContent = t.recIabHint || '';
  }

  const hintTarget = $('hintTxt') || $('hint');
  if (hintTarget && t.hint) hintTarget.innerHTML = t.hint;
  if ($('customTip') && t.customTip) $('customTip').textContent = t.customTip;
  if ($('mosaicTip') && t.mosaicTip) $('mosaicTip').textContent = t.mosaicTip;
  if ($('customLetterInput') && t.customPlaceholder) $('customLetterInput').placeholder = t.customPlaceholder;
  if ($('name') && t.placeholder) $('name').placeholder = t.placeholder;
  if ($('zmLabel')) $('zmLabel').textContent = t.zoom;
  if (typeof updateZoomReadLabel === 'function') updateZoomReadLabel();
  if (typeof window.updateTileBadgeAndThumbs === 'function') window.updateTileBadgeAndThumbs();
  if (typeof window.updatePhraseSlotBadge === 'function') window.updatePhraseSlotBadge();
  updateThemeDropdownForShape(cur === 9);
  updateTopStats();
  if (notify) {
    toast(l === 'bn' ? '🌐 ভাষা বাংলায় পরিবর্তন সম্পন্ন হয়েছে' : '🌐 Language switched to English');
  }
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_IMAGE_DIM = 12000;
const MAX_IMAGE_PIXELS = 40000000;

/**
 * Validate uploaded image file MIME type and size before reading into memory.
 * Rejects missing/empty MIME types to avoid unvalidated file payloads.
 * @param {File} file
 * @returns {boolean}
 */
function validateImageFile(file) {
  if (!file) return false;
  const mime = typeof file.type === 'string' ? file.type.toLowerCase() : '';
  if (!mime || !ALLOWED_IMAGE_TYPES.has(mime)) {
    toast(lang === 'bn' ? '⚠ অনুগ্রহ করে JPG, PNG, WebP বা GIF ছবি দিন' : '⚠ Please select a JPG, PNG, WebP, or GIF image');
    return false;
  }
  if (!file.size || file.size > MAX_IMAGE_BYTES) {
    toast(lang === 'bn' ? '⚠ ছবির সাইজ ২০MB-এর কম হতে হবে' : '⚠ Image must be under 20 MB');
    return false;
  }
  return true;
}

/**
 * Guard against image decompression / pixel-flood attacks after header decode.
 * @param {HTMLImageElement} img
 * @returns {boolean}
 */
function validateImageDimensions(img) {
  const w = img.naturalWidth || img.width || 0;
  const h = img.naturalHeight || img.height || 0;
  if (w < 1 || h < 1 || w > MAX_IMAGE_DIM || h > MAX_IMAGE_DIM || (w * h) > MAX_IMAGE_PIXELS) {
    toast(lang === 'bn' ? '⚠ ছবির রেজোলিউশন খুব বড় (সর্বোচ্চ ৪০ মেগাপিক্সেল)' : '⚠ Image resolution too large (max 40 MP / 12,000px)');
    return false;
  }
  return true;
}

/* Photo File Upload Handler */
function handlePhotoFile(file) {
  if (!validateImageFile(file)) return;
  toast(lang === 'bn' ? '⏳ প্রিয়জনের HD থ্রিডি পোর্ট্রেট তৈরি হচ্ছে…' : '⏳ Creating HD 3D Face Portrait…');
  const objUrl = URL.createObjectURL(file);
  const img = new Image();
  img.onerror = () => {
    URL.revokeObjectURL(objUrl);
    toast(lang === 'bn' ? '⚠ ছবিটি লোড করা যায়নি' : '⚠ Invalid or corrupted image file');
  };
  img.onload = () => {
    URL.revokeObjectURL(objUrl);
    if (!validateImageDimensions(img)) return;
    processPortraitSource(img);
    hasCustomPhoto = true;
    portraitFromTile = false;
    if (typeof window.updatePortraitCellSize === 'function') {
      window.updatePortraitCellSize(N);
    }
    const pAttr = ensureShape(9);
    samplePortraitParticles(N, pAttr.array, photoColAttr.array);
    pAttr.needsUpdate = true;
    photoColAttr.needsUpdate = true;
    tY = Math.round(tY / 6.283185) * 6.283185;
    tX = 0;
    if (cur !== 9) setShape(9);
    else {
      updateBlendMode(9);
      geo.setAttribute('aCol', photoColAttr);
      geo.setAttribute('aA', pAttr);
      geo.setAttribute('aB', pAttr);
      U.uMix.value = 1;
      U.uIsPhoto.value = 1;
      U.uCrisp.value = 1;
      updateTopStats();
    }
    toast(targetMosaic > 0.5
      ? (lang === 'bn' ? '✨ প্রিয়জনের HD ফটো-মোজাইক প্রস্তুত! প্রতিটি মিনি-ছবি এখন স্পষ্ট' : '✨ HD Photo-Mosaic Portrait Ready! Every mini-photo is crisp')
      : (lang === 'bn' ? '✨ অরিজিনাল কালার HD থ্রিডি পোর্ট্রেট প্রস্তুত!' : '✨ True-Beauty HD 3D Portrait Ready!'));
  };
  img.src = objUrl;
}

/* Deep Zoom & Navigation */
let rotY = 0, rotX = 0, tY = 0, tX = 0, burst = 0, idle = performance.now(), collapseT = 1;
const ptr = new Map();
let pd = 0, lastTap = 0;
let lastUserInteractionTime = performance.now();

function updateZoomReadLabel() {
  const btn = $('zoomRead');
  if (!btn) return;
  const t = I18N[lang] || I18N.en;
  const zoomedIn = targetZ <= baseZ * 0.36;
  btn.classList.toggle('on', zoomedIn);
  btn.textContent = zoomedIn ? t.zoomReset : (currentMode === 'mosaic' ? t.readMosaic : t.read);
}

function setZoomZ(zVal) {
  idle = performance.now();
  lastUserInteractionTime = performance.now();
  const minAllowedZ = (cur === 9) ? 0.38 : MIN_Z;
  targetZ = Math.min(baseZ * 2.5, Math.max(minAllowedZ, zVal));
  updateZoomReadLabel();
}

/* Event Listeners Binding */
bindEl('tabText', 'onclick', () => setUniverseMode('text'));
bindEl('tabCustom', 'onclick', () => setUniverseMode('custom'));
bindEl('tabMosaic', 'onclick', () => setUniverseMode('mosaic'));
if ($('tabMosaic')) {
  $('tabMosaic').addEventListener('pointerenter', () => {
    if (!hasCustomPhoto && typeof window.loadDefaultPortrait === 'function') window.loadDefaultPortrait();
  }, { passive: true });
}
const modeTabEls = ['tabText', 'tabCustom', 'tabMosaic'].map(id => $(id)).filter(Boolean);
if ($('modeTabs') && modeTabEls.length === 3) {
  $('modeTabs').addEventListener('keydown', (e) => {
    const idx = modeTabEls.indexOf(document.activeElement);
    if (idx === -1) return;
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % 3;
    else if (e.key === 'ArrowLeft') nextIdx = (idx + 2) % 3;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = 2;
    if (nextIdx !== -1) {
      e.preventDefault();
      modeTabEls[nextIdx].focus();
      modeTabEls[nextIdx].click();
    }
  });
}
bindEl('applyCustomTextBtn', 'onclick', () => applyCustomTextFromInput(true));
bindEl('clearCustomTextBtn', 'onclick', () => {
  const inputEl = $('customLetterInput');
  if (inputEl) inputEl.value = '';
  applyCustomTextFromInput(false);
  toast(lang === 'bn' ? '✕ কাস্টম টেক্সট মুছে ফেলা হয়েছে' : '✕ Custom text cleared');
});

let customDebounce = null;
bindEl('customLetterInput', 'oninput', () => {
  clearTimeout(customDebounce);
  customDebounce = setTimeout(() => {
    if (currentMode === 'custom') applyCustomTextFromInput(false);
  }, IS_MOBILE ? 380 : 220);
});
bindEl('customLetterInput', 'onkeydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    applyCustomTextFromInput(true);
  }
});

/* Presets Inspired by User Reference Images */
function activateCustomPreset(textValue, shapeThemeIdx, portraitStyleName, msgBn, msgEn) {
  const box = $('customLetterInput');
  if (!box) return;
  box.value = textValue;
  if (shapeThemeIdx !== null) {
    lastShapeTheme = shapeThemeIdx;
    if (cur === 9) {
      if ($('theme')) $('theme').value = portraitStyleName;
      applyPortraitStyle(portraitStyleName, false);
    } else {
      if ($('theme')) $('theme').value = String(shapeThemeIdx);
      applyTheme(shapeThemeIdx);
    }
  }
  if (currentMode !== 'custom') setUniverseMode('custom', true);
  applyCustomTextFromInput(false);
  modeWavePhase = 0.01;
  playChime(587.33);
  if (IS_MOBILE && document.activeElement === box) box.blur();
  toast(lang === 'bn' ? msgBn : msgEn);
}

bindEl('sampleLetterBtn', 'onclick', () => {
  const txt = lang === 'bn'
    ? 'প্রিয়তমা, প্রথম যেদিন তোমাকে দেখেছিলাম সেদিনই বুঝেছিলাম তুমি আমার জীবনের সবচেয়ে সুন্দর গল্প, তোমার হাসিতে আমার পৃথিবী আলো হয়ে ওঠে, শত জনমেও আমি শুধু তোমাকেই চাই, আই লাভ ইউ জান, তুমি আমার হৃদয়ের রানী, চিরদিন তোমারই থাকবো ❤'
    : 'My Dearest Love, from the moment I first saw you my whole universe changed forever, every beat of my heart whispers your name, you are my brightest star and sweetest dream, I love you endlessly, Today Tomorrow & Always ❤';
  activateCustomPreset(txt, null, null, '💌 প্রেমের চিঠি দিয়ে থ্রিডি মহাবিশ্ব তৈরি হয়েছে! জুম করে পড়ুন', '💌 Love Letter applied! Zoom in to read every line');
});

bindEl('sampleTraitsBtn', 'onclick', () => {
  const txt = lang === 'bn'
    ? 'সাহসী • অনুরাগী • বিশ্বস্ত • ধৈর্যশীল • মার্জিত • যত্নশীল • প্রজ্ঞাবান • দয়ালু • অনুপ্রেরণাদায়ী • প্রফুল্ল • সত্যবাদী • হৃদয়বান • অবিচল • স্বপ্নদ্রষ্টা • কোমল • অনুকরণীয় • চিরসুন্দর ❤'
    : 'Brave, Encouraging, Reliable, Authentic, Trustworthy, Gracious, Honest, Supportive, Grounded, Warm, Strong, Intuitive, Committed, Honorable, Modest, Gentle, Witty, Positive, Thoughtful, Radiant, Fearless, Patient, Devoted, Compassionate, Artistic, Sincere, Resilient, Visionary, Joyful, Tender, Loyal, Serene';
  activateCustomPreset(txt, 7, 'gold', '👑 রয়্যাল গোল্ড ফয়েল ওয়ার্ড ক্লাউড সক্রিয় হয়েছে!', '👑 Royal Gold Foil Word Cloud active!');
});

bindEl('sampleQuoteBtn', 'onclick', () => {
  const txt = lang === 'bn'
    ? 'নিজের ওপর বিশ্বাস রাখো • প্রতিটি ব্যর্থতা তোমাকে আরও শক্তিশালী করে তোলে • বাধা যতই আসুক তোমার লক্ষ্য থেকে পিছপা হয়ো না • ইচ্ছাশক্তিই তোমার আসল শক্তি • অন্ধকার ভেদ করে আলো আসবেই • স্বপ্নের পেছনে অবিরাম ছুটে চলো • জয় তোমার হবেই ❤'
    : 'BELIEVE IN YOURSELF, FOR YOU HAVE WITHIN YOU THE PASSION TO REACH FOR THE STARS, AND THE UNYIELDING SPIRIT TO RISE TO THE CHALLENGE. REMEMBER, STRENGTH IS NOT MERELY ABOUT PHYSICAL PROWESS, BUT AN INDOMITABLE WILL THAT DRIVES YOU FORWARD. LET EVERY SETBACK FUEL YOUR RESOLVE, EVERY FAILURE TEACH YOU RESILIENCE, AND EVERY TRIUMPH REMIND YOU OF YOUR BOUNDLESS POTENTIAL.';
  activateCustomPreset(txt, 6, 'amber', '🔥 অ্যাম্বার কিয়ারোস্কিউরো কোট সক্রিয় হয়েছে!', '🔥 Amber Chiaroscuro Quotes active!');
});

/**
 * Downscale a user-uploaded photo to a crisp 256x256 square JPEG Image
 * so 32-photo mosaic uploads stay fast and light on mobile RAM.
 * @param {File} file
 * @param {(img: HTMLImageElement|null) => void} done
 */
function downsampleMosaicTile(file, done) {
  const objUrl = URL.createObjectURL(file);
  const src = new Image();
  src.onerror = () => {
    URL.revokeObjectURL(objUrl);
    done(null);
  };
  src.onload = () => {
    URL.revokeObjectURL(objUrl);
    if (!validateImageDimensions(src)) {
      done(null);
      return;
    }
    const sw = src.naturalWidth || src.width || 256;
    const sh = src.naturalHeight || src.height || 256;
    const side = Math.max(1, Math.min(sw, sh));
    const sx = (sw - side) * 0.5;
    const sy = (sh - side) * 0.35; // gentle top-weighted crop keeps faces centered
    const tileCv = document.createElement('canvas');
    tileCv.width = 256;
    tileCv.height = 256;
    const tCtx = tileCv.getContext('2d');
    tCtx.imageSmoothingEnabled = true;
    tCtx.imageSmoothingQuality = 'high';
    tCtx.drawImage(src, sx, sy, side, side, 0, 0, 256, 256);

    const outImg = new Image();
    outImg.onerror = () => done(null);
    outImg.onload = () => done(outImg);
    outImg.src = tileCv.toDataURL('image/jpeg', 0.88);
  };
  src.src = objUrl;
}

/* Tile Management Controls */
bindEl('addTilesBtn', 'onclick', () => $('mosaicInput') && $('mosaicInput').click());
bindEl('targetFaceBtn', 'onclick', () => $('photoInput') && $('photoInput').click());
bindEl('upBtn', 'onclick', () => $('photoInput') && $('photoInput').click());
bindEl('clearTilesBtn', 'onclick', () => {
  tileImages = [];
  if (portraitFromTile || !hasCustomPhoto) {
    hasCustomPhoto = false;
    portraitFromTile = false;
    if (typeof processPortraitSource === 'function') {
      const defSrc = typeof getDefaultPortraitSource === 'function' ? getDefaultPortraitSource() : createDefaultPortraitCanvas();
      processPortraitSource(defSrc);
    }
    const pAttr = ensureShape(9);
    samplePortraitParticles(N, pAttr.array, photoColAttr.array);
    pAttr.needsUpdate = true;
    photoColAttr.needsUpdate = true;
  }
  updateTileBadgeAndThumbs();
  buildMosaicAtlas();
  modeWavePhase = 0.01;
  toast(lang === 'bn' ? '🗑 টাইল ছবিগুলো রিসেট করা হয়েছে' : '🗑 Tile photos reset');
});

function handleMosaicFiles(rawFiles) {
  const files = Array.from(rawFiles || []);
  if (!files.length) return;
  const slotsLeft = MAX_TILES - tileImages.length;
  if (slotsLeft <= 0) {
    toast(lang === 'bn' ? '⚠ সর্বোচ্চ ৩২টি ছবি যোগ করা গেছে! নতুন দিতে রিসেট চাপুন' : '⚠ Max 32 photos reached! Click Reset to clear');
    return;
  }
  const toLoad = files.slice(0, slotsLeft).filter(validateImageFile);
  if (!toLoad.length) return;
  if (files.length > slotsLeft) {
    toast(lang === 'bn' ? `📸 সর্বোচ্চ ৩২টি ছবির সীমা: প্রথম ${slotsLeft}টি নেওয়া হচ্ছে` : `📸 Max 32 photos limit: loading first ${slotsLeft} photos`);
  } else {
    toast(lang === 'bn' ? `⏳ ${toLoad.length}টি ছবি মোজাইকে যুক্ত হচ্ছে…` : `⏳ Adding ${toLoad.length} photo(s) to mosaic…`);
  }
  let finished = 0;
  let added = 0;
  const finalizeBatch = () => {
    if (added === 0) return;
    updateTileBadgeAndThumbs();
    buildMosaicAtlas();
    if (!hasCustomPhoto && tileImages.length > 0) {
      processPortraitSource(tileImages[0]);
      hasCustomPhoto = true;
      portraitFromTile = true;
      const pAttr = ensureShape(9);
      samplePortraitParticles(N, pAttr.array, photoColAttr.array);
      pAttr.needsUpdate = true;
      photoColAttr.needsUpdate = true;
    }
    if (currentMode !== 'mosaic') setUniverseMode('mosaic', true);
    else modeWavePhase = 0.01;
    toast(lang === 'bn' ? `✨ ${tileImages.length}/32টি ছবি দিয়ে ওভারল্যাপ-মুক্ত স্টুডিও মোজাইক তৈরি হয়েছে!` : `✨ ${tileImages.length}/32 photos mosaic ready!`);
  };
  const markDone = () => {
    finished++;
    if (finished === toLoad.length) finalizeBatch();
  };
  toLoad.forEach(f => {
    downsampleMosaicTile(f, im => {
      if (im && tileImages.length < MAX_TILES) {
        tileImages.push(im);
        added++;
      }
      markDone();
    });
  });
}

bindEl('mosaicInput', 'onchange', e => {
  handleMosaicFiles(e.target.files);
  e.target.value = '';
});

bindEl('photoInput', 'onchange', e => {
  if (e.target.files && e.target.files[0]) handlePhotoFile(e.target.files[0]);
  e.target.value = '';
});

addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => {
  e.preventDefault();
  const files = e.dataTransfer && e.dataTransfer.files;
  if (!files || !files.length) return;
  if (files.length > 1 || targetMosaic > 0.5) {
    handleMosaicFiles(files);
  } else {
    handlePhotoFile(files[0]);
  }
});

document.querySelectorAll('[data-s]').forEach(b => {
  if (+b.dataset.s === 9) {
    b.addEventListener('pointerenter', () => {
      if (!hasCustomPhoto && typeof window.loadDefaultPortrait === 'function') window.loadDefaultPortrait();
    }, { passive: true });
  }
  b.onclick = () => {
    idle = performance.now();
    const s = +b.dataset.s;
    setShape(s);
  };
});

let nameDebounce = null;
bindEl('name', 'oninput', e => {
  const val = e.target.value;
  if ($('charCnt')) $('charCnt').textContent = (val || '').length + '/60';
  clearTimeout(nameDebounce);
  nameDebounce = setTimeout(() => updateTextParticles(val, true), IS_MOBILE ? 220 : 140);
});
bindEl('name', 'onkeydown', e => {
  if (e.key === 'Enter' && IS_MOBILE && $('name')) $('name').blur();
});
bindEl('den', 'onchange', e => build(+e.target.value));
bindEl('theme', 'onchange', e => {
  if (cur === 9) {
    applyPortraitStyle(e.target.value, true);
  } else {
    const thIdx = +e.target.value;
    lastShapeTheme = thIdx;
    applyTheme(thIdx);
  }
  playChime(440);
});
bindEl('boom', 'onclick', () => {
  burst = 1.8;
  playChime(180);
});

bindEl('brand', 'onclick', () => {
  const brandText = "SAKIB'S | CREATION";
  if ($('name')) $('name').value = brandText;
  updateTextParticles(brandText, true);
  tX = 0;
  tY = 0;
  toast("✨ SAKIB'S CREATION");
});

bindEl('toggleUi', 'onclick', () => {
  const cl = document.body.classList.toggle('clean-ui');
  if ($('toggleUi')) $('toggleUi').textContent = cl ? (lang === 'bn' ? '👁 দেখান' : '👁 Show') : '👁 UI';
  toast(cl ? (lang === 'bn' ? '✨ জেন মোড: ফুল ভিউ সক্রিয়' : '✨ Zen Mode: Full Screen View') : (lang === 'bn' ? '✨ কন্ট্রোল প্যানেল চালু হয়েছে' : '✨ UI visible'));
});

bindEl('hintClose', 'onclick', () => {
  if ($('hint')) $('hint').classList.add('is-closed');
});

/* Canvas Double Click & Keyboard Shortcuts */
if (cv) {
  cv.addEventListener('dblclick', () => {
    $('toggleUi') && $('toggleUi').click();
  });
}
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if ($('snapModal') && $('snapModal').classList.contains('open')) {
      if (typeof closeSnapModal === 'function') closeSnapModal();
      return;
    }
    if ($('recModal') && $('recModal').classList.contains('open')) {
      if (typeof closeRecModal === 'function') closeRecModal();
      return;
    }
    if (document.body.classList.contains('clean-ui') && $('toggleUi')) {
      $('toggleUi').click();
      return;
    }
  }
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
  if (e.key === 'z' || e.key === 'Z' || e.key === 'h' || e.key === 'H') {
    $('toggleUi') && $('toggleUi').click();
  } else if (e.key === '=' || e.key === '+') {
    setZoomZ(targetZ * 0.65);
  } else if (e.key === '-' || e.key === '_') {
    setZoomZ(targetZ * 1.50);
  } else if (e.key === '0') {
    setZoomZ(baseZ);
  }
});

const lBtn = $('langSwitch') || $('langBtn');
if (lBtn) lBtn.onclick = () => applyLang(lang === 'en' ? 'bn' : 'en');
bindEl('music', 'onclick', () => toggleRomanticMusic());

bindEl('zoomIn', 'onclick', () => setZoomZ(targetZ * 0.58));
bindEl('zoomOut', 'onclick', () => setZoomZ(targetZ * 1.72));
bindEl('zoomRead', 'onclick', () => {
  if (targetZ > baseZ * 0.36) {
    setZoomZ(targetMosaic > 0.5 ? baseZ * 0.24 : baseZ * 0.055);
    toast(targetMosaic > 0.5
      ? (lang === 'bn' ? '🔍 ডিপ জুম — প্রতিটি মিনি ছবি স্পষ্ট দেখুন' : '🔍 Deep Zoom — View each mini-photo in crystal clarity')
      : (lang === 'bn' ? '🔍 ডিপ রিড জুম — প্রতিটি বাক্য স্পষ্ট পড়ুন' : '🔍 Deep Read Zoom — Read every particle phrase clearly'));
  } else {
    setZoomZ(baseZ);
    toast(lang === 'bn' ? '🔭 জুম রিসেট (১×)' : '🔭 Zoom reset to 1×');
  }
});

/* Pointer & Touch Gestures */
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  ptr.set(e.pointerId, e);
  idle = performance.now();
  if ($('hint') && !$('hint').classList.contains('is-dimmed')) $('hint').classList.add('is-dimmed');
  if (ptr.size === 1) {
    const now = performance.now();
    if (now - lastTap < 280) {
      setZoomZ(targetZ > baseZ * 0.36 ? (targetMosaic > 0.5 ? baseZ * 0.24 : baseZ * 0.06) : baseZ);
      lastTap = 0;
    } else lastTap = now;
  }
});
cv.addEventListener('pointerup', e => ptr.delete(e.pointerId));
cv.addEventListener('pointercancel', e => ptr.delete(e.pointerId));
cv.addEventListener('pointermove', e => {
  const o = ptr.get(e.pointerId);
  if (!o) return;
  idle = performance.now();
  lastUserInteractionTime = performance.now();
  const rotScale = Math.min(1, Math.max(0.15, cam.position.z / baseZ));
  if (ptr.size === 1) {
    tY += (e.clientX - o.clientX) * 0.006 * rotScale;
    tX += (e.clientY - o.clientY) * 0.006 * rotScale;
  } else if (ptr.size === 2) {
    const [a, b] = [...ptr.values()];
    const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (pd && d > 4) setZoomZ(targetZ * Math.pow(pd / d, 1.25));
    pd = d;
  }
  ptr.set(e.pointerId, e);
});
cv.addEventListener('pointerup', () => pd = 0);
cv.addEventListener('wheel', e => {
  e.preventDefault();
  setZoomZ(targetZ * Math.exp(e.deltaY * 0.0018));
}, { passive: false });

/* Share Button with Fallback Copy */
function fallbackCopy(str) {
  const ta = document.createElement('textarea');
  ta.value = str;
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    toast(lang === 'bn' ? '🔗 কাস্টম লিংক কপি হয়েছে!' : '🔗 Custom link copied!');
  } catch (_) {
    toast('Link ready in address bar');
  }
  ta.remove();
}

bindEl('share', 'onclick', () => {
  const url = new URL(location.href);
  url.searchParams.set('shape', String(cur));
  if ($('theme')) url.searchParams.set('theme', $('theme').value);
  url.searchParams.set('mode', currentMode);
  url.searchParams.set('lang', lang);
  if (currentMode === 'custom' && $('customLetterInput') && $('customLetterInput').value) {
    url.searchParams.set('letter', $('customLetterInput').value.slice(0, 500));
  } else if (window.currentName && window.currentName !== 'LOVE') {
    url.searchParams.set('text', window.currentName);
  }
  const str = url.toString();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(str)
      .then(() => toast(lang === 'bn' ? '🔗 কাস্টম লিংক কপি হয়েছে!' : '🔗 Custom link copied!'))
      .catch(() => fallbackCopy(str));
  } else fallbackCopy(str);
});

/* ---- Dynamic Script Loader (with optional Subresource Integrity) ---- */
const loadScript = (s, opts = {}) => new Promise((res, rej) => {
  const e = document.createElement('script');
  if (opts.integrity) e.integrity = opts.integrity;
  if (opts.crossOrigin) e.crossOrigin = opts.crossOrigin;
  e.src = s;
  e.onload = res;
  e.onerror = () => rej(new Error('Cannot load ' + s));
  document.head.appendChild(e);
});

/* URL Parameters Auto-Init & Persistent Preference */
(function initFromUrl() {
  try {
    const p = new URLSearchParams(location.search);

    // Restore persistent language preference from URL param or localStorage
    const storedLang = p.get('lang') || (() => {
      try { return localStorage.getItem('love_universe_lang'); } catch (_) { return null; }
    })();
    if (storedLang && (storedLang === 'bn' || storedLang === 'en')) {
      applyLang(storedLang, false, false);
    }

    if (p.get('text')) {
      const tx = p.get('text').slice(0, 60);
      $('name').value = tx;
      window.currentName = tx.replace(/[a-z]/g, c => c.toUpperCase());
      if ($('charCnt')) $('charCnt').textContent = tx.length + '/60';
      cur = 3;
    }
    if (p.get('letter')) {
      let lt = p.get('letter');
      // Older share links double-encoded the letter; decode those once, safely
      if (/%[0-9A-Fa-f]{2}/.test(lt)) {
        try { lt = decodeURIComponent(lt); } catch (_) {}
      }
      lt = lt.slice(0, 500);
      $('customLetterInput').value = lt;
    }
    if (p.get('shape') !== null) {
      const s = +p.get('shape');
      if (s >= 0 && s < SHAPE_COUNT && s !== 1) cur = s;
    }
    if (p.get('theme') !== null) {
      const thRaw = p.get('theme');
      const portraitStyles = new Set(['color', 'mono', 'amber', 'gold', 'parchment']);
      if (portraitStyles.has(thRaw)) {
        window.portraitStyle = thRaw;
        window.isPortraitMono = (thRaw === 'mono');
      } else {
        const thIdx = +thRaw;
        if (THEMES[thIdx]) {
          lastShapeTheme = thIdx;
          if ($('theme')) $('theme').value = String(thIdx);
          applyTheme(thIdx);
        }
      }
    }
    const reqMode = p.get('mode');
    if (reqMode === 'mosaic' || reqMode === 'custom') {
      pendingInitialMode = reqMode;
    }
    document.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', +b.dataset.s === cur));
  } catch (_) {}
})();

/* Standardized Studio HD Poster & Video Compositor */
function decorateStudioPoster(ctx, W, H) {
  const sc = Math.min(W, H) / 1080;
  const pad = Math.round(24 * sc);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,155,95,0.48)';
  ctx.lineWidth = Math.max(2, Math.round(2.5 * sc));
  ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
  ctx.strokeStyle = 'rgba(255,110,175,0.22)';
  ctx.lineWidth = Math.max(1, Math.round(1.2 * sc));
  ctx.strokeRect(pad + Math.round(8 * sc), pad + Math.round(8 * sc), W - (pad + Math.round(8 * sc)) * 2, H - (pad + Math.round(8 * sc)) * 2);

  const isBn = (lang === 'bn');
  ctx.font = isBn
    ? `700 ${Math.max(16, Math.round(25 * sc))}px "Plus Jakarta Sans","Hind Siliguri",sans-serif`
    : `700 ${Math.max(15, Math.round(24 * sc))}px "Cinzel","Montserrat",sans-serif`;
  ctx.fillStyle = 'rgba(255,225,240,0.94)';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(255,60,130,0.6)';
  ctx.shadowBlur = Math.round(14 * sc);
  const topTitle = isBn
    ? (currentMode === 'mosaic'
        ? '❤ ভালোবাসার মহাবিশ্ব · থ্রিডি ফটো মোজাইক ❤'
        : currentMode === 'custom'
          ? '❤ ভালোবাসার মহাবিশ্ব · কাস্টম প্রেমের চিঠি ❤'
          : '❤ ভালোবাসার মহাবিশ্ব · ৩২ ভাষায় ভালোবাসা ❤')
    : (currentMode === 'mosaic'
        ? '❤ LOVE UNIVERSE · 3D PHOTO MOSAIC ❤'
        : currentMode === 'custom'
          ? '❤ LOVE UNIVERSE · CUSTOM LOVE LETTER ❤'
          : '❤ LOVE UNIVERSE · 32 LANGUAGES OF LOVE ❤');
  ctx.fillText(topTitle, W * 0.5, pad + Math.round(44 * sc));
  ctx.shadowBlur = 0;

  const customMsg = ($('name') && $('name').value || '').trim();
  let subCaption = '';
  if (currentMode === 'custom' && $('customLetterInput') && $('customLetterInput').value.trim()) {
    const sample = (typeof activePhrases !== 'undefined' && activePhrases.length)
      ? activePhrases[0]
      : $('customLetterInput').value.trim();
    subCaption = String(sample).slice(0, 48);
  } else if (customMsg && customMsg.toUpperCase() !== 'LOVE') {
    subCaption = customMsg.replace(/\|/g, ' · ');
  }
  if (subCaption) {
    ctx.font = `600 ${Math.max(13, Math.round(19 * sc))}px "Plus Jakarta Sans","Hind Siliguri",sans-serif`;
    ctx.fillStyle = 'rgba(255,195,120,0.92)';
    ctx.fillText('“ ' + subCaption + ' ”', W * 0.5, pad + Math.round(76 * sc));
  }
  ctx.restore();

  const logo = $('brandLogo') || $('msgLogo');
  if (logo && logo.complete && (logo.naturalWidth || logo.width)) {
    const nw = logo.naturalWidth || logo.width;
    const nh = logo.naturalHeight || logo.height;
    const lw = Math.round(260 * sc);
    const lh = lw * (nh / nw);
    const bx = W - lw - Math.round(44 * sc), by = H - lh - Math.round(42 * sc);
    ctx.save();
    const px = bx - Math.round(18 * sc), py = by - Math.round(12 * sc), pw = lw + Math.round(36 * sc), ph = lh + Math.round(24 * sc);
    ctx.fillStyle = 'rgba(16,4,15,0.84)';
    ctx.strokeStyle = 'rgba(255,140,60,0.65)';
    ctx.lineWidth = Math.max(1.5, Math.round(2 * sc));
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(px, py, pw, ph, Math.round(16 * sc));
    else ctx.rect(px, py, pw, ph);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 0.98;
    ctx.drawImage(logo, bx, by, lw, lh);
    ctx.restore();
  }
}

function renderStandardizedPoster(outCanvas) {
  const W = POSTER_W, H = POSTER_H;
  outCanvas.width = W;
  outCanvas.height = H;
  const ctx = outCanvas.getContext('2d');
  ctx.fillStyle = '#05010a';
  ctx.fillRect(0, 0, W, H);

  const prevPR = renderer.getPixelRatio();
  const prevZ = cam.position.z;
  const prevKeep = U.uKeep.value;
  const prevEffectiveBase = (cur === 9)
    ? (cam.aspect < 0.95 ? Math.min(12.8, 8.6 * Math.pow(0.88 / Math.max(0.38, cam.aspect), 0.62)) : 8.4)
    : baseZ;
  const zRatio = prevEffectiveBase / Math.max(0.05, prevZ);

  // Ensure all textures are fresh before HD render
  tex.needsUpdate = true;
  mosTex.needsUpdate = true;
  mode1Tex.needsUpdate = true;
  mode2Tex.needsUpdate = true;
  mode3Tex.needsUpdate = true;

  const exportPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(exportPR);
  renderer.setSize(W, H, false);
  cam.aspect = W / H;
  cam.updateProjectionMatrix();
  U.uRes.value.set(W * exportPR, H * exportPR);
  const expBaseZ = (cur === 9) ? Math.min(12.8, 8.6 * Math.pow(0.88 / 0.8, 0.62)) : 7.3;
  cam.position.z = Math.max(0.42, expBaseZ / Math.max(0.1, zRatio));
  U.uZoomRatio.value = zRatio;
  if (zRatio <= 1.25) {
    U.uKeep.value = 1.0;
    if (geo) geo.instanceCount = N;
  }
  renderer.render(scene, cam);

  const radG = ctx.createRadialGradient(W * 0.5, H * 0.48, W * 0.05, W * 0.5, H * 0.48, H * 0.58);
  radG.addColorStop(0, 'rgba(255,45,110,0.14)');
  radG.addColorStop(0.5, 'rgba(140,25,95,0.05)');
  radG.addColorStop(1, 'rgba(5,1,10,0)');
  ctx.fillStyle = radG;
  ctx.fillRect(0, 0, W, H);

  ctx.drawImage(cv, 0, 0, W, H);
  decorateStudioPoster(ctx, W, H);

  renderer.setPixelRatio(prevPR);
  cam.position.z = prevZ;
  U.uKeep.value = prevKeep;
  resize();
  renderer.render(scene, cam);
}

function drawStandardizedVideoFrame(targetCanvas) {
  const W = targetCanvas.width, H = targetCanvas.height;
  const ctx = targetCanvas.getContext('2d');
  ctx.fillStyle = '#05010a';
  ctx.fillRect(0, 0, W, H);

  const radG = ctx.createRadialGradient(W * 0.5, H * 0.48, W * 0.05, W * 0.5, H * 0.48, H * 0.58);
  radG.addColorStop(0, 'rgba(255,45,110,0.12)');
  radG.addColorStop(1, 'rgba(5,1,10,0)');
  ctx.fillStyle = radG;
  ctx.fillRect(0, 0, W, H);

  const sw = cv.width, sh = cv.height;
  const srcAsp = sw / sh, dstAsp = W / H;
  let sx = 0, sy = 0, sWidth = sw, sHeight = sh;
  if (srcAsp > dstAsp) {
    sWidth = sh * dstAsp;
    sx = (sw - sWidth) * 0.5;
  } else {
    sHeight = sw / dstAsp;
    sy = (sh - sHeight) * 0.5;
  }
  ctx.drawImage(cv, sx, sy, sWidth, sHeight, 0, 0, W, H);
  decorateStudioPoster(ctx, W, H);
}

/* ---- Helper: Download a Blob as a File ---- */
/**
 * Download a Blob as a file with the given filename
 * @param {Blob} blob - File data
 * @param {string} filename - Download filename
 */
function dl(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Revoke later: Firefox/Safari cancel the download if the URL dies immediately
  const href = a.href;
  setTimeout(() => URL.revokeObjectURL(href), 4000);
}

/* Snapshot & Video Modal Controls */
let lastSnapBlob = null;
let lastSnapPreviewUrl = '';
let lastRecBlob = null;
let lastRecFilename = '';
let lastRecMime = 'video/mp4';
let lastRecPreviewUrl = '';
let lastFocusedBeforeModal = null;

function closeModalById(modalId) {
  const modal = $(modalId);
  if (modal) modal.classList.remove('open');
  if (modalId === 'recModal') {
    const vidEl = $('recPreviewVideo');
    if (vidEl) {
      try { vidEl.pause(); } catch (_) {}
      vidEl.removeAttribute('src');
      vidEl.load();
    }
  }
  if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
    lastFocusedBeforeModal.focus();
  }
  lastFocusedBeforeModal = null;
}

function closeSnapModal() { closeModalById('snapModal'); }
function closeRecModal() { closeModalById('recModal'); }

function attachModalTrap(modalId, closeFn, btnIds) {
  const modal = $(modalId);
  if (!modal) return;
  modal.onclick = e => { if (e.target === modal) closeFn(); };
  modal.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const focusables = btnIds.map(id => $(id)).filter(el => el && !el.hidden && !el.disabled);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
}

function canShareVideoFile(blob, filename, mime) {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof File === 'undefined') return false;
  try {
    const testFile = new File([blob], filename, { type: mime });
    return typeof navigator.canShare !== 'function' || navigator.canShare({ files: [testFile] });
  } catch (_) {
    return false;
  }
}

function openRecModal(blob, filename, mime, isWebm) {
  if (!blob || !blob.size) {
    toast(lang === 'bn' ? '⚠ ভিডিও ডেটা খালি পাওয়া গেছে — আবার কয়েক সেকেন্ড রেকর্ড করে চেষ্টা করুন' : '⚠ Recorded video was empty — please record for a few seconds and try again');
    return;
  }
  lastRecBlob = blob;
  lastRecFilename = filename;
  lastRecMime = mime || 'video/mp4';
  lastFocusedBeforeModal = document.activeElement;
  if (lastRecPreviewUrl) URL.revokeObjectURL(lastRecPreviewUrl);
  lastRecPreviewUrl = URL.createObjectURL(blob);

  const vidEl = $('recPreviewVideo');
  if (vidEl) {
    vidEl.src = lastRecPreviewUrl;
    vidEl.play().catch(() => {});
  }
  const sizeMb = (blob.size / (1024 * 1024)).toFixed(2);
  const fmt = isWebm ? 'WebM' : 'MP4';
  if ($('recModalMeta')) {
    $('recModalMeta').textContent = lang === 'bn'
      ? `🎬 ফরম্যাট: ৭২০×৯০০ ${fmt} · সাইজ: ${sizeMb} MB · ফাইল: ${filename}`
      : `🎬 Format: 720×900 ${fmt} · Size: ${sizeMb} MB · File: ${filename}`;
  }
  if ($('recIabHint')) {
    const t = I18N[lang];
    $('recIabHint').textContent = IS_IN_APP_BROWSER || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '')
      ? (t.recIabHint || '')
      : '';
  }
  const shareBtn = $('recShareBtn');
  if (shareBtn) {
    shareBtn.hidden = !canShareVideoFile(blob, filename, lastRecMime);
  }
  const modal = $('recModal');
  if (modal) modal.classList.add('open');
  const dlBtn = $('recDlBtn');
  if (dlBtn) dlBtn.focus();

  dl(blob, filename);
  if (IS_IN_APP_BROWSER) {
    toast(lang === 'bn'
      ? '🌐 ইন-অ্যাপ ব্রাউজারে থাকলে Save/Share বা ⋮ → Open in Chrome / Safari চাপুন'
      : '🌐 In-app browser detected — tap Save / Share or ⋮ → Open in Chrome / Safari');
  } else {
    toast(lang === 'bn'
      ? `🎬 ৭২০×৯০০ HD ${fmt} ভিডিও ডাউনলোড হয়েছে!`
      : `🎬 720×900 HD ${fmt} Video downloaded!`);
  }
}

const IS_IN_APP_BROWSER = /FBAN|FBAV|Instagram|Line|MicroMessenger/i.test(navigator.userAgent || '');

function notifyInAppBrowserTip() {
  if (!IS_IN_APP_BROWSER) return;
  toast(lang === 'bn'
    ? '🌐 ডাউনলোড না হলে মেনু (⋮) থেকে Open in Chrome / Safari ব্যবহার করুন (বা ছবিতে চেপে ধরে সেভ করুন)'
    : '🌐 Long-press preview to save, or tap ⋮ → Open in Chrome / Safari for HD download');
}

bindEl('snap', 'onclick', () => {
  const out = document.createElement('canvas');
  renderStandardizedPoster(out);
  lastFocusedBeforeModal = document.activeElement;
  out.toBlob(b => {
    if (!b) return;
    lastSnapBlob = b;
    if (lastSnapPreviewUrl) URL.revokeObjectURL(lastSnapPreviewUrl);
    lastSnapPreviewUrl = URL.createObjectURL(b);
    const imgEl = $('snapPreviewImg');
    if (imgEl) imgEl.src = lastSnapPreviewUrl;
    const modal = $('snapModal');
    if (modal) modal.classList.add('open');
    const closeBtn = $('snapCloseBtn');
    if (closeBtn) closeBtn.focus();
    dl(b, 'sakibs-creation-love-' + Date.now() + '.png');
    if (IS_IN_APP_BROWSER) {
      notifyInAppBrowserTip();
    } else {
      toast(lang === 'bn' ? '📸 ১০৮০×১৩৫০ স্টুডিও HD ছবি ডাউনলোড হয়েছে!' : '📸 1080×1350 Studio HD Poster downloaded!');
    }
  }, 'image/png');
});
bindEl('snapDlBtn', 'onclick', () => {
  if (lastSnapBlob) {
    dl(lastSnapBlob, 'sakibs-creation-love-' + Date.now() + '.png');
    notifyInAppBrowserTip();
  }
});
bindEl('snapCloseBtn', 'onclick', closeSnapModal);
attachModalTrap('snapModal', closeSnapModal, ['snapDlBtn', 'snapCloseBtn']);

bindEl('recDlBtn', 'onclick', () => {
  if (lastRecBlob) {
    dl(lastRecBlob, lastRecFilename || ('sakibs-creation-love-' + Date.now() + '.mp4'));
    toast(lang === 'bn' ? '⬇ ভিডিও ফাইল ডাউনলোড শুরু হয়েছে (Downloads ফোল্ডার দেখুন)' : '⬇ Downloading video (check your Downloads folder)');
  }
});
bindEl('recShareBtn', 'onclick', async () => {
  if (!lastRecBlob || typeof navigator === 'undefined' || typeof navigator.share !== 'function') return;
  try {
    const file = new File([lastRecBlob], lastRecFilename || ('sakibs-creation-love-' + Date.now() + '.mp4'), { type: lastRecMime });
    await navigator.share({ files: [file], title: "Love Universe — Sakib's Creation" });
  } catch (err) {
    if (err && err.name !== 'AbortError') {
      dl(lastRecBlob, lastRecFilename || ('sakibs-creation-love-' + Date.now() + '.mp4'));
    }
  }
});
bindEl('recCloseBtn', 'onclick', closeRecModal);
attachModalTrap('recModal', closeRecModal, ['recDlBtn', 'recShareBtn', 'recCloseBtn']);

/* True MP4 Social-Media Video Recorder */
let recHook = null;
let recState = null;

function setRecButtonState(recording) {
  const recBtn = $('rec');
  if (!recBtn) return;
  recBtn.textContent = recording ? '⏹' : '⏺';
  recBtn.dataset.label = recording ? I18N[lang].stopRec : I18N[lang].rec;
  recBtn.classList.toggle('on', !!recording);
}

function startMediaRecorderCapture(recCv, mimeType, outExt) {
  const ch = [];
  renderer.render(scene, cam);
  drawStandardizedVideoFrame(recCv);
  const stream = recCv.captureStream(30);
  const mr = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 10e6 });
  let failed = false;
  mr.ondataavailable = e => { if (e.data && e.data.size) ch.push(e.data); };
  mr.onerror = () => {
    failed = true;
    recHook = null;
    recState = null;
    setRecButtonState(false);
    toast(lang === 'bn' ? '⚠ ভিডিও রেকর্ডিংয়ে সমস্যা হয়েছে — আবার চেষ্টা করুন' : '⚠ Video recording error — please try again');
  };
  mr.onstop = () => {
    stream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
    if (failed) return;
    const isWebm = outExt === 'webm';
    const blobType = isWebm ? mimeType : 'video/mp4';
    const blob = new Blob(ch, { type: blobType });
    openRecModal(blob, 'sakibs-creation-love-' + Date.now() + '.' + outExt, blobType, isWebm);
  };
  recHook = () => drawStandardizedVideoFrame(recCv);
  mr.start(250);
  recState = {
    stop: async () => {
      recHook = null;
      if (mr.state !== 'inactive') {
        try { mr.requestData(); } catch (_) {}
        mr.stop();
      }
    }
  };
  setRecButtonState(true);
  const labelFmt = outExt === 'webm' ? 'WebM' : 'MP4';
  toast(lang === 'bn'
    ? `⏺ ৭২০×৯০০ HD ${labelFmt} রেকর্ড হচ্ছে… থামাতে আবার চাপুন`
    : `⏺ Recording 720×900 HD ${labelFmt}… tap again to finish`);
}

bindEl('rec', 'onclick', async () => {
  if (recState) {
    const activeRec = recState;
    recState = null;
    setRecButtonState(false);
    await activeRec.stop();
    return;
  }
  const rw = VIDEO_W, rh = VIDEO_H;
  const recCv = document.createElement('canvas');
  recCv.width = rw;
  recCv.height = rh;

  // Prefer video-only H.264 MIME types first (canvas stream has no audio track)
  const mp4Types = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4;codecs=avc1',
    'video/mp4;codecs=h264',
    'video/mp4',
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2'
  ];
  const supportedMp4 = typeof MediaRecorder !== 'undefined'
    ? mp4Types.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch (_) { return false; } })
    : null;

  if (supportedMp4) {
    try {
      startMediaRecorderCapture(recCv, supportedMp4, 'mp4');
      return;
    } catch (_) {}
  }

  if (typeof VideoEncoder !== 'undefined') {
    try {
      toast(lang === 'bn' ? '⏳ MP4 এনকোডার প্রস্তুত হচ্ছে…' : '⏳ Preparing MP4 encoder…');
      if (!window.Mp4Muxer) {
        await loadScript('https://cdn.jsdelivr.net/npm/mp4-muxer@5.1.3/build/mp4-muxer.min.js', {
          integrity: 'sha384-ut5hA6QX8px1vwvHCiy1MqfODbif8Iy0Gr+X61/AoNxP3VXx2wF99Pu9PeTEkG5E',
          crossOrigin: 'anonymous'
        });
      }
      const muxer = new Mp4Muxer.Muxer({
        target: new Mp4Muxer.ArrayBufferTarget(),
        video: { codec: 'avc', width: rw, height: rh },
        fastStart: 'in-memory'
      });
      const FRAME_DUR = 33333;
      const encoder = new VideoEncoder({
        output: (chunk, meta) => {
          try {
            if (chunk.duration !== null && chunk.duration !== undefined && chunk.duration >= 0) {
              muxer.addVideoChunk(chunk, meta);
            } else {
              const buf = new Uint8Array(chunk.byteLength);
              chunk.copyTo(buf);
              muxer.addVideoChunkRaw(buf, chunk.type, chunk.timestamp, FRAME_DUR, meta);
            }
          } catch (err) { console.error(err); }
        },
        error: e => console.error(e)
      });
      encoder.configure({ codec: 'avc1.42001f', width: rw, height: rh, bitrate: 8e6, framerate: 30 });
      let frameIdx = 0, lastCapture = 0;
      recHook = now => {
        if (now - lastCapture < 32) return;
        lastCapture = now;
        drawStandardizedVideoFrame(recCv);
        const vf = new VideoFrame(recCv, { timestamp: frameIdx * FRAME_DUR, duration: FRAME_DUR });
        encoder.encode(vf, { keyFrame: frameIdx % 60 === 0 });
        vf.close();
        frameIdx++;
      };
      recState = {
        stop: async () => {
          recHook = null;
          toast(lang === 'bn' ? '⏳ MP4 ফাইল তৈরি হচ্ছে…' : '⏳ Finalizing MP4 file…');
          await encoder.flush();
          muxer.finalize();
          const buf = muxer.target.buffer;
          openRecModal(new Blob([buf], { type: 'video/mp4' }), 'sakibs-creation-love-' + Date.now() + '.mp4', 'video/mp4', false);
        }
      };
      setRecButtonState(true);
      toast(lang === 'bn' ? '⏺ ৭২০×৯০০ HD MP4 রেকর্ড হচ্ছে… থামাতে আবার চাপুন' : '⏺ Recording 720×900 HD MP4… tap again to finish');
      return;
    } catch (_) {}
  }

  if (typeof MediaRecorder === 'undefined') {
    toast(lang === 'bn' ? '⚠ এই ব্রাউজারে ভিডিও রেকর্ডিং সাপোর্টেড নয়' : '⚠ Video recording is not supported in this browser');
    return;
  }
  const fallbackMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  startMediaRecorderCapture(recCv, fallbackMime, 'webm');
});

/* Animation & Render Loop + Adaptive FPS Governor */
const DEMO_ORDER = [0, 5, 7, 8, 2, 4, 6];
let demoIdx = 0;
let t0 = performance.now();
let avgFrameMs = 16.6;
let perfKeepBias = 1.0;

const REDUCED_MOTION_MQ = typeof window.matchMedia === 'function'
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : null;
let pageHidden = typeof document !== 'undefined' && document.hidden === true;
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    pageHidden = document.hidden === true;
    if (!pageHidden) t0 = performance.now();
  });
}

function animate() {
  requestAnimationFrame(animate);
  if (!mesh || pageHidden) return;
  const now = performance.now();
  const rawMs = now - t0;
  const dt = Math.min(0.05, rawMs / 1000);
  t0 = now;

  // Adaptive FPS Governor: reacts swiftly on heavy densities (>50k) so 200k-300k never stutter
  if (rawMs < 150) {
    avgFrameMs = avgFrameMs * 0.85 + rawMs * 0.15;
    const minKeepFloor = N >= 250000 ? 0.22 : (N > 50000 ? 0.35 : 0.60);
    const dropStep = N >= 200000 ? 0.028 : 0.016;
    if (avgFrameMs > 20.5 && N > 50000) {
      perfKeepBias = Math.max(minKeepFloor, perfKeepBias - dropStep);
    } else if (avgFrameMs < 16.5 && perfKeepBias < 1.0) {
      perfKeepBias = Math.min(1.0, perfKeepBias + 0.008);
    }
  }
  const reduceMotion = !!(REDUCED_MOTION_MQ && REDUCED_MOTION_MQ.matches);
  U.uT.value += reduceMotion ? dt * 0.15 : dt;

  if (U.uMix.value < 1) U.uMix.value = Math.min(1, U.uMix.value + dt / currentMorphDuration);

  /* Smooth GPU Mode Transitions */
  if (Math.abs(targetMosaic - U.uMosaic.value) > 0.001) {
    const mStep = dt * (IS_MOBILE ? 1.55 : 1.40);
    if (U.uMosaic.value < targetMosaic) U.uMosaic.value = Math.min(targetMosaic, U.uMosaic.value + mStep);
    else U.uMosaic.value = Math.max(targetMosaic, U.uMosaic.value - mStep);
    updateBlendMode(cur);
  }
  if (Math.abs(targetCustomMode - U.uCustomMode.value) > 0.001) {
    const cStep = dt * 1.65;
    if (U.uCustomMode.value < targetCustomMode) U.uCustomMode.value = Math.min(targetCustomMode, U.uCustomMode.value + cStep);
    else U.uCustomMode.value = Math.max(targetCustomMode, U.uCustomMode.value - cStep);
  }
  if (modeWavePhase > 0) {
    modeWavePhase += dt * (IS_MOBILE ? 1.45 : 1.30);
    if (modeWavePhase >= 1) {
      modeWavePhase = 0;
      U.uModeWave.value = 0;
    } else {
      U.uModeWave.value = modeWavePhase;
    }
  }

  const typingActive = document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA');
  if (!reduceMotion && now - idle > 22000 && U.uMix.value >= 1 && !ptr.size && targetZ > baseZ * 0.4 && cur !== 9 && targetMosaic < 0.5 && currentMode !== 'custom' && !typingActive) {
    idle = now - 3000;
    demoIdx = (demoIdx + 1) % DEMO_ORDER.length;
    setShape(DEMO_ORDER[demoIdx]);
  }
  if (starField && !reduceMotion) {
    starField.rotation.y += dt * 0.014;
    starField.rotation.x += dt * 0.005;
  }

  /* 🌌 Ambient Cinema Orbit Camera (Cinematic Drift Mode) 🌌 */
  let ambientRoll = 0;
  if (!reduceMotion && !ptr.size && now - idle > 2400) {
    const idleSec = (now - idle - 2400) * 0.001;
    const driftWeight = Math.min(1.0, idleSec * 0.45);
    const isDeepZoom = targetZ < baseZ * 0.35;

    if (!isDeepZoom && targetMosaic < 0.5) {
      if (cur === 5 || cur === 9) {
        // Holographic 3D Parallax Sway for Rose and Portrait
        const swayYaw = Math.sin(now * 0.00075) * 0.18 * driftWeight;
        const swayPitch = Math.cos(now * 0.00055) * 0.08 * driftWeight;
        tY += (swayYaw - tY) * 0.05;
        tX += (swayPitch - tX) * 0.05;
      } else {
        // Celestial Orbit Glide for Heart, Galaxy, Sphere, etc.
        tY += dt * 0.18 * driftWeight;
        const targetPitch = Math.sin(now * 0.0006) * 0.06 * driftWeight;
        tX += (targetPitch - tX) * 0.04;
        ambientRoll = Math.sin(now * 0.00045) * 0.03 * driftWeight;
      }
    }
  }

  burst *= 0.95;
  U.uBurst.value = burst;
  U.uCol.value += (collapseT - U.uCol.value) * 0.12;

  rotY += (tY - rotY) * 0.1;
  rotX += (tX - rotX) * 0.1;
  mesh.rotation.set(rotX, rotY, ambientRoll);

  cam.position.z += (targetZ - cam.position.z) * 0.145;
  const isPortrait = (cur === 9);
  const effectiveBaseZ = isPortrait ? (cam.aspect < 0.95 ? Math.min(12.8, 8.6 * Math.pow(0.88 / Math.max(0.38, cam.aspect), 0.62)) : 8.4) : baseZ;
  const zRatio = effectiveBaseZ / cam.position.z;
  U.uZoomRatio.value = zRatio;
  U.uTextBoost.value = zRatio > 1.30 ? Math.min(2.4, 1 + Math.log2(zRatio / 1.30) * 0.45) : 1;

  // Dynamic Camera & Viewport Safe-Area Auto-Centering (avoids bottom dock occlusion)
  // In portrait deep zoom, smoothly re-center the face (eyes/lips) directly into the camera's crosshairs!
  const isCleanUI = document.body.classList.contains('clean-ui');
  const zoomCenterBlend = isPortrait ? Math.min(1.0, Math.max(0.0, (zRatio - 1.15) / 2.0)) : 0.0;
  const portraitBaseY = cam.aspect < 0.95 ? 0.22 : 0.12;
  const targetFaceCenterY = -0.45;
  const desiredY = isCleanUI ? 0 : (isPortrait ? (portraitBaseY * (1.0 - zoomCenterBlend) + targetFaceCenterY * zoomCenterBlend) : (cam.aspect < 0.95 ? 0.38 : 0.26));
  mesh.position.y += (desiredY - mesh.position.y) * 0.08;

  const isMos = targetMosaic > 0.5 || U.uMosaic.value > 0.15;
  if (zRatio > 1.25) {
    const minVis = isMos ? 620 : 1200;
    const targetVisible = Math.max(minVis, Math.min(N, N * Math.pow(1.25 / zRatio, isMos ? 2.05 : 1.85)));
    U.uKeep.value = Math.max(600 / Math.max(1, N), Math.min(1, targetVisible / Math.max(1, N))) * perfKeepBias;
    U.uZSpread.value = Math.min(1.5, (zRatio - 1.25) * 0.11);
  } else {
    U.uKeep.value = perfKeepBias;
    U.uZSpread.value = 0;
  }
  const activeInstances = Math.min(N, Math.max(800, Math.ceil(N * Math.min(1.0, U.uKeep.value + 0.004))));
  if (geo && geo.instanceCount !== activeInstances) {
    geo.instanceCount = activeInstances;
  }

  const zmText = (zRatio >= 10 ? Math.round(zRatio) : zRatio.toFixed(1)) + '×';
  if ($('zm') && $('zm').textContent !== zmText) $('zm').textContent = zmText;

  renderer.render(scene, cam);
  if (recHook) recHook(now);
}

/* Initialization on Startup - Adaptive 60 FPS: 25k on Mobile (ultra-light), 50k on PC (zero lag) */
const INIT_N = IS_MOBILE ? 25000 : 50000;
if ($('den')) $('den').value = String(INIT_N);

function startUniverse() {
  try {
    build(INIT_N);
    animate();
    setTimeout(() => targetZ = baseZ, 200);
    // Safety: hide loading overlay after 5s even if build stalls
    setTimeout(() => {
      const msg = $('msg');
      if (msg) msg.style.display = 'none';
    }, 5000);
  } catch (err) {
    console.error('Failed to initialize Love Universe:', err);
    showOverlayMessage(`⚠ Initialization error: ${err.message}`);
  }
}

function syncDefaultPortraitWhenReady() {
  if (hasCustomPhoto || typeof window.loadDefaultPortrait !== 'function') return;
  window.loadDefaultPortrait(ref => {
    if (!hasCustomPhoto && typeof processPortraitSource === 'function') {
      processPortraitSource(ref);
      if (attrs && attrs[9]) {
        samplePortraitParticles(N, attrs[9].array, photoColAttr.array);
        attrs[9].needsUpdate = true;
        photoColAttr.needsUpdate = true;
      }
      if (cur === 9 && typeof window.ensurePortraitModeTextures === 'function') {
        window.ensurePortraitModeTextures(currentMode);
      }
    }
  });
}

const rImg = $('roseRef');
if (rImg && !rImg.complete) {
  rImg.onload = startUniverse;
  rImg.onerror = startUniverse;
} else {
  startUniverse();
}



