/* =========================================================================
   LOVE UNIVERSE - SAKIB'S CREATION
   Ultra-HD ShaderMaterial Engine (Three.js WebGL)
   - Multi-mode morphing (uMosaic 0->1 & uModeWave 3D ripple)
   - Bayer 2D bit-reversed subsampling (anti-overlap on deep zoom)
   - Amber Chiaroscuro glow (PSD 1)
   - Royal Gold Foil specular sheen (PSD 2)
   - Vintage Parchment dark ink contour styling (PSD 3)
   - Instant 60 FPS fast-path execution
   ========================================================================= */

const vertexShaderSource = `
attribute vec3 aA;
attribute vec3 aB;
attribute vec2 aR;
attribute vec3 aCol;

uniform float uMix, uT, uCol, uBurst, uPh, uHueBase, uHueSpan, uRoseCol, uTextBoost, uIsPhoto, uCrisp, uKeep, uZSpread, uNormalBlend, uDenScale, uMosaic, uCustomMode, uZoomRatio, uModeWave, uIsParchment;
uniform vec2 uRes, uPhotoScale;

varying vec2 vUv, vPortraitUv;
varying vec3 vC;
varying float vPh, vK, vPpuNorm, vPhotoSig;

vec3 hsv(float h, float s, float v) {
  vec3 k = clamp(abs(fract(h + vec3(0., .6667, .3333)) * 6. - 3.) - 1., 0., 1.);
  return v * mix(vec3(1.), k, s);
}

void main() {
  if (aR.x > uKeep) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }

  float t = clamp(uMix * 1.5 - aR.x * .5, 0., 1.);
  float e = t * t * (3. - 2. * t);
  vec3 p = mix(aA, aB, e);

  /* Silky 3D Ripple Wave during Mode Transitions */
  if (uModeWave > 0.001) {
    float radial = clamp(length(p.xy) / 3.8, 0.0, 1.0);
    float wPhase = clamp(uModeWave * 1.45 - radial * 0.42, 0.0, 1.0);
    float wEnv = sin(wPhase * 3.14159265);
    float swAng = wEnv * 0.42;
    float cs = cos(swAng), sn = sin(swAng);
    p.xz = mat2(cs, -sn, sn, cs) * p.xz;
    p += wEnv * vec3(sin(aR.y * 34. + uT * 5.) * 0.18, cos(aR.x * 30. + uT * 5.) * 0.18, 0.34 * sin(aR.y * 21.));
  }

  // Organic 3D XYZ dispersion when zoomed in so phrases float like air-borne calligraphy rather than flat lines
  float textScatter = smoothstep(1.35, 3.2, uZoomRatio) * (1.0 - uMosaic) * mix(1.0, 0.50, uIsPhoto);
  float sAng = fract(aR.y * 41.7) * 6.2831853;
  float sRad = (0.30 + 0.70 * fract(aR.y * 173.1)) * 0.28 * textScatter;
  p.x += cos(sAng) * sRad;
  p.y += sin(sAng) * sRad + (fract(aR.y * 67.9) - 0.5) * 0.22 * textScatter;
  p.z += (fract(aR.y * 97.3) - .5) * uZSpread * mix(1.0, 0.14, uMosaic);
  p += sin(e * 3.14159) * vec3(sin(aR.y * 40. + uT), cos(aR.y * 33. + uT), sin(aR.y * 27.)) * 1.1;

  if (uIsPhoto < 0.5) {
    p *= uCol * (1. + uBurst * (.4 + aR.y * 1.3));

    float wigBase = clamp(1.3 - (uTextBoost - 1.) * .42, .06, 1.);
    float wig = mix(wigBase, 0.015, max(uCrisp, uMosaic));
    p += .022 * wig * vec3(sin(uT * 1.5 + aR.y * 90.), cos(uT * 1.3 + aR.x * 80.), sin(uT + aR.y * 70.));
  } else {
    p *= uCol;
  }

  vec4 mv = modelViewMatrix * vec4(p, 1.);
  // Camera near-plane cull-guard: discards particles behind or too close to camera lens
  if (-mv.z < 0.015) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
  float ppu = uRes.y * .5 * projectionMatrix[1][1] / max(-mv.z, .002);
  vPpuNorm = clamp(pow(ppu / 115.0, 1.25) * uDenScale, 0.22, 1.65);

  // Text quad aspect matches atlas slot 512:128 = 4:1 with subtle typographic size hierarchy
  float phraseSizeVar = mix(0.86, 1.20, fract(aR.y * 83.1));
  vec2 szText = vec2(.054, .0135) * phraseSizeVar * (1.0 + 0.34 * uCustomMode) * uTextBoost;
  float mosDensityScale = clamp(uDenScale, 0.52, 2.25);
  float zoomFactor = max(1.0, uZoomRatio / 1.25);
  float zoomExpand = clamp(0.95 * pow(zoomFactor, 0.74), 0.95, 6.2);
  vec2 szMos = vec2(.0175, .0175) * mosDensityScale * zoomExpand;
  vec2 sz = mix(szText, szMos, uMosaic);

  // Tighter particle dot footprint at 100k-300k slashes fragment overdraw while keeping 50k lush
  float denFootprint = clamp(uDenScale * 0.36, 0.34, 1.0);
  float minW = mix(mix(4.8, 2.1, uCrisp), 3.6, uNormalBlend) * denFootprint;
  float minH = mix(mix(2.4, 1.8, uCrisp), 3.6, uNormalBlend) * denFootprint;
  float kx = max(1., minW / (sz.x * ppu));
  float ky = max(1., minH / (sz.y * ppu));

  vec2 quadOffset = position.xy * sz * vec2(kx, ky);
  // Subtle organic calligraphic tilt when zoomed in so phrases never line up like rigid ruled rows
  float tiltMask = smoothstep(1.35, 2.5, uZoomRatio) * (1.0 - uMosaic) * mix(1.0, 0.45, uIsPhoto);
  if (tiltMask > 0.005) {
    float qAng = ((fract(aR.y * 59.3) - 0.5) * 0.46 + 0.04 * sin(uT * 0.55 + aR.y * 43.0)) * tiltMask;
    float qc = cos(qAng), qs = sin(qAng);
    quadOffset = vec2(quadOffset.x * qc - quadOffset.y * qs, quadOffset.x * qs + quadOffset.y * qc);
  }
  mv.xy += quadOffset;

  vPortraitUv = vec2(p.x / (2.0 * uPhotoScale.x) + 0.5, p.y / (2.0 * uPhotoScale.y) + 0.5);
  vK = sqrt(kx * ky);
  vUv = uv;
  vPh = floor(fract(aR.y * 131.7) * uPh);
  vPhotoSig = uIsPhoto > 0.5 ? smoothstep(0.055, 0.14, max(max(aCol.r, aCol.g), aCol.b)) : 1.0;

  float tw = 1.0;
  if (uIsPhoto < 0.5) {
    tw = mix(
      .7 + .3 * sin(uT * 2. + aR.x * 60.),
      mix(.92 + .08 * sin(uT * 1.5 + aR.x * 60.), .99 + .01 * sin(uT + aR.x * 40.), max(uNormalBlend, uMosaic)),
      max(uCrisp, uMosaic)
    );
  }

  float photoLum = clamp(dot(aCol, vec3(.299, .587, .114)) * 1.40, .12, 1.15);

  vec3 themeC = vec3(1.0);
  if (uIsPhoto < 0.5) {
    themeC = hsv(uHueBase + uHueSpan * fract(aR.y * 17.3) + .04 * sin(uT * .5 + p.y), .62 + .3 * fract(aR.x * 9.1), tw);
    if (fract(aR.x * 53.) > .97) themeC = vec3(1., .95, .8);
  } else if (uRoseCol < 0.5) {
    if (abs(uHueBase - 0.065) < 0.02) {
      /* 🔥 Amber Chiaroscuro (PSD 1): Burning copper & amber typography on deep black */
      vec3 amber = hsv(0.065 + 0.055 * fract(aR.y * 17.3), 0.88, 1.25);
      float lumFactor = clamp(0.32 + 0.88 * pow(photoLum, 0.82), 0.32, 1.35);
      themeC = amber * lumFactor;
    } else if (abs(uHueBase - 0.125) < 0.02) {
      /* 👑 Royal Gold Foil (PSD 2): Imperial metallic gold foil with champagne glints */
      vec3 goldBase = mix(vec3(0.82, 0.60, 0.18), vec3(1.0, 0.92, 0.64), fract(aR.x * 19.7));
      float specGlint = clamp(0.30 + 0.90 * pow(photoLum, 0.95), 0.30, 1.40);
      themeC = goldBase * specGlint;
    } else if (uHueSpan < 0.005) {
      /* Monochrome Silver B&W: neutral luminance without hue=0 red tint */
      float liftedL = clamp(0.40 + 0.65 * pow(photoLum, 0.72), 0.40, 1.25);
      themeC = vec3(liftedL);
    } else {
      float liftedL = clamp(0.40 + 0.65 * pow(photoLum, 0.72), 0.40, 1.25);
      themeC = hsv(uHueBase + uHueSpan * fract(aR.y * 17.3), .62 + .3 * fract(aR.x * 9.1), 1.0) * liftedL;
    }
  }

  vec3 roseC = aCol * tw;
  vC = mix(themeC * mix(1.0, photoLum, uIsPhoto), roseC, uRoseCol);

  if (uIsParchment > 0.5) {
    /* 📜 Vintage Parchment Lithograph: warm antique ivory-sepia with preserved portrait lighting */
    vec3 lumParchmentC = mix(vec3(0.94, 0.86, 0.70), vec3(0.98, 0.91, 0.76), fract(aR.y * 37.1));
    vec3 inkC = lumParchmentC;
    if (uIsPhoto > 0.5) {
      inkC = mix(vec3(0.24, 0.14, 0.08), vec3(0.98, 0.91, 0.76), clamp(photoLum * 0.95, 0.0, 1.0));
    }
    vC = inkC;
  } else {
    if (uKeep < 0.65 && uMosaic < .5 && uIsPhoto < 0.5) vC = max(vC, vec3(.45, .28, .38));
  }

  gl_Position = projectionMatrix * mv;
}
`;

const fragmentShaderSource = `
uniform sampler2D uTex, uMosTex, uMode1Tex, uMode2Tex, uMode3Tex;
uniform float uPh, uCrisp, uNormalBlend, uMosaic, uCustomMode, uIsPhoto, uTextBoost, uZoomRatio, uIsParchment, uRoseCol, uT;

varying vec2 vUv, vPortraitUv;
varying vec3 vC;
varying float vPh, vK, vPpuNorm, vPhotoSig;

void main() {
  float c = mod(vPh, 4.);
  float r = floor(vPh / 4.);
  vec2 dUv = (vUv - .5) * 2.;
  float maxBox = max(abs(dUv.x), abs(dUv.y));
  vec2 pUv = clamp(vPortraitUv, 0.002, 0.998);
  float macroFade = 1.0 - smoothstep(1.55, 2.85, uZoomRatio);

  /* ---- 1. PHOTO MOSAIC SHADER (Only evaluated when uMosaic > 0.005) ---- */
  vec4 mosFrag = vec4(0.0);
  if (uMosaic > 0.005) {
    vec2 clampedUv = clamp(vUv, 0.02, 0.98);
    vec2 mosUv = vec2((c + clampedUv.x) / 4., (7. - r + clampedUv.y) / 8.);
    vec4 tile = texture2D(uMosTex, mosUv);
    float tileLuma = dot(tile.rgb, vec3(.299, .587, .114));
    float zoomReveal = smoothstep(1.22, 2.45, uZoomRatio);
    float deepTileReveal = smoothstep(2.2, 6.0, uZoomRatio);

    vec3 shapeMosCol = mix(vC * clamp(0.68 + 0.62 * tileLuma, 0.40, 1.38), tile.rgb, 0.14 + 0.80 * zoomReveal);
    vec3 zoomedTileCol = mix(vC * (0.48 + 0.72 * tileLuma), tile.rgb, mix(0.38 + 0.44 * deepTileReveal, 0.48 + 0.34 * deepTileReveal, uRoseCol));
    vec3 mosCol = shapeMosCol;
    if (uIsPhoto > 0.5) {
      vec3 m3Raw = texture2D(uMode3Tex, pUv).rgb;
      float m3Luma = dot(m3Raw, vec3(.299, .587, .114));
      vec3 m3Col = mix(m3Raw, vC * (0.35 + 1.15 * m3Luma), 0.90 * (1.0 - uRoseCol));
      float mosMacroFade = 1.0 - smoothstep(1.75, 4.10, uZoomRatio);
      mosCol = mix(zoomedTileCol, m3Col, mosMacroFade);
    }

    float isFrame = smoothstep(0.86, 0.94, maxBox);
    float subjectMask = uIsPhoto > 0.5 ? vPhotoSig : 1.0;
    mosCol = mix(mosCol, vec3(0.98, 0.95, 0.92), isFrame * zoomReveal * 0.92 * subjectMask);
    float roundedSq = clamp(1.0 - pow(maxBox, 3.2), 0.0, 1.0);
    float edgeMask = mix(roundedSq * 0.98, 1.0 - smoothstep(0.94, 0.99, maxBox), zoomReveal) * mix(1.0, subjectMask, uIsPhoto);
    mosFrag = vec4(mosCol, edgeMask);

    if (uMosaic >= 0.995) {
      gl_FragColor = mosFrag;
      return;
    }
  }

  /* ---- 2. MODE 1 (32-Lang Typography) & MODE 2 (Custom Love-Letter / Parchment) ---- */
  vec2 safeUv = mix(vec2(0.014), vec2(0.986), vUv);
  vec2 atlasUv = vec2((c + safeUv.x) / 4., (7. - r + safeUv.y) / 8.);
  float a = texture2D(uTex, atlasUv).a;
  float dotMode = smoothstep(0.95, 1.35, vK);
  float zoomDotFade = 1.0 - smoothstep(1.45, 2.35, uZoomRatio);
  // Soft elliptical glow preserves the hand-woven typography in Original Color without horizontal dash scanlines
  float softGlowT = clamp(exp(-dot(dUv, dUv) * 1.15) * (1. - pow(maxBox, 4.0)), 0., 1.);
  float normalDotLevel = softGlowT * mix(0.64, 0.44, uIsPhoto);
  float dotFill = mix(mix(.10, .15, uCrisp) * zoomDotFade, normalDotLevel * zoomDotFade, uNormalBlend);
  float glyphAlpha = a * mix(1.0, 1.18, uNormalBlend * (1.0 - step(2.2, uZoomRatio)));
  float particleA = clamp(max(glyphAlpha, dotMode * dotFill), 0.0, 1.0);

  float addAlpha = clamp((mix(1.6, 0.92, uCrisp) / vK) * vPpuNorm, mix(.045, .024, uCrisp), 1.);
  float normAlpha = mix(1.0, 0.94, dotMode * zoomDotFade);
  float alphaScale = mix(mix(1.0, addAlpha, dotMode), normAlpha, uNormalBlend);

  float zoomColorBoost = 1.0 + 0.45 * (1.0 - zoomDotFade) * uIsPhoto;
  vec3 textCol = vC * zoomColorBoost;
  if (uIsPhoto > 0.5 && uIsParchment < 0.5) {
    vec3 foilFloor = max(textCol, mix(vec3(0.42, 0.30, 0.38), textCol * 2.1 + vec3(0.18, 0.14, 0.18), uRoseCol));
    textCol = mix(textCol, foilFloor, (1.0 - zoomDotFade) * 0.72);
  }
  if (uCustomMode > 0.01) {
    float lum = dot(textCol, vec3(.299, .587, .114));
    vec3 warmGold = vec3(0.98, 0.90, 0.76) * max(0.56, lum * 1.18);
    textCol = mix(textCol, warmGold, 0.12 * uCustomMode);
  }
  if (uIsPhoto > 0.5 && macroFade > 0.01) {
    vec3 m1Col = texture2D(uMode1Tex, pUv).rgb;
    vec3 m2Col = texture2D(uMode2Tex, pUv).rgb;
    vec3 macroPortraitCol = mix(m1Col, m2Col, uIsParchment);
    textCol = mix(textCol, macroPortraitCol, macroFade);
  }
  float parchmentAlphaMask = mix(1.0, vPhotoSig, uIsPhoto * uIsParchment);
  vec4 textFrag = vec4(textCol, particleA * alphaScale * parchmentAlphaMask);

  if (uMosaic <= 0.005) {
    gl_FragColor = textFrag;
    return;
  }

  float mSmooth = smoothstep(0.005, 0.995, uMosaic);
  gl_FragColor = mix(textFrag, mosFrag, mSmooth);
}
`;

