/**
 * =========================================================================
 * LOVE UNIVERSE - SAKIB'S CREATION
 * Configuration, Constants, Themes & Bilingual I18N Dictionaries
 * =========================================================================
 */

/**
 * DOM helper: get element by id safely
 * @param {string} id - Element ID
 * @returns {HTMLElement|null}
 */
const $ = id => document.getElementById(id);

/** Canvas dimensions for photo processing */
const PHOTO_W = 600;
const PHOTO_H = 720;

/** Standard HD poster dimensions (1080×1350 portrait) */
const POSTER_W = 1080;
const POSTER_H = 1350;

/** Video recording dimensions (720×900 portrait) */
const VIDEO_W = 720;
const VIDEO_H = 900;

/** Total number of 3D shapes available */
const SHAPE_COUNT = 10;

/** Maximum photo tiles for mosaic mode */
const MAX_TILES = 32;

/** Minimum camera Z distance for ultra-deep 100x zoom */
const MIN_Z = 0.015;

/**
 * Detect mobile device (max-width 768px or touch support)
 * @returns {boolean}
 */
const IS_MOBILE = (function () {
  try {
    return (
      window.matchMedia('(max-width: 768px)').matches ||
      'ontouchstart' in window
    );
  } catch (_) {
    return false;
  }
})();

/**
 * 32 Languages "I Love You" Standard Corpus
 * @type {string[]}
 */
const DEFAULT_PH = [
  'I Love You',
  'আমি তোমাকে ভালোবাসি',
  'Te Amo',
  "Je t'aime",
  'Ich liebe dich',
  'Ti amo',
  'Eu te amo',
  'Я тебя люблю',
  '愛してる',
  '사랑해',
  '我爱你',
  'أحبك',
  'Seni Seviyorum',
  'Ik hou van jou',
  'Kocham Cię',
  "Σ' αγαπώ",
  'Jag älskar dig',
  'Jeg elsker deg',
  'Rakastan sinua',
  'Te iubesc',
  'Volim te',
  'Milujem ťa',
  'Miluji tě',
  'Szeretlek',
  'Mahal kita',
  'Aku cinta kamu',
  'Tôi yêu bạn',
  'Nakupenda',
  'Ani ohev otach',
  "Main tumse pyar karta hoon",
  'Naan unnai kaadhalikkiren',
  'Nenu ninnu premistunnanu'
];

/**
 * 9 World-Class Color & Art Themes
 * @type {Array<{base:number, span:number, rose:number, parch:number}>}
 */
const THEMES = [
  { base: 0.90, span: 0.17, rose: 0, parch: 0 }, // 0: Pink Love
  { base: 0.03, span: 0.12, rose: 0, parch: 0 }, // 1: Sakib Sunset
  { base: 0.50, span: 0.18, rose: 0, parch: 0 }, // 2: Cyber Cyan
  { base: 0.74, span: 0.16, rose: 0, parch: 0 }, // 3: Royal Nebula
  { base: 0.00, span: 0.95, rose: 0, parch: 0 }, // 4: Rainbow
  { base: 0.97, span: 0.14, rose: 1, parch: 0 }, // 5: Ruby Gold (Natural Rose / Photo)
  { base: 0.065, span: 0.075, rose: 0, parch: 0 }, // 6: Amber Chiaroscuro (PSD 1)
  { base: 0.125, span: 0.045, rose: 0, parch: 0 }, // 7: Royal Gold Foil (PSD 2)
  { base: 0.08, span: 0.04, rose: 0, parch: 1 } // 8: Vintage Parchment Lithograph (PSD 3)
];

/**
 * Bilingual Dictionary (English <-> বাংলা)
 * @type {{lang: string, en: Object, bn: Object}}
 */
let lang = 'en';

const I18N = {
  en: {
    switchBtn: '🌐 বাংলা',
    title: 'LOVE UNIVERSE ❤',
    ily: '“I love you”',
    languages: 'languages',
    customStatLabel: 'Custom Phrases',
    customSubWord: 'phrases in universe',
    customDemoWord: 'starter phrases (write yours)',
    mosStatLabel: 'HD Photo Tiles',
    mosSubWord: 'tile photos active',
    mosDemoWord: 'demo tiles active (add yours)',
    zoom: 'zoom',
    tabText: '✨ Text Mode',
    tabCustom: '📝 Custom Text',
    tabMosaic: '🖼 Photo Mosaic',
    applyCustom: '✨ Apply Text',
    sampleLetter: '💌 Love Letter',
    sampleTraits: '👑 Kind Words',
    sampleQuote: '🔥 Quotes',
    clearCustom: '🗑 Clear',
    customTip: 'Step 1: Write or pick a preset · Step 2: Click Apply & Zoom in!',
    customPlaceholder: 'Write your message, poem, or names (separate by comma or line)…',
    addTiles: '📷 Add Photos (Max 32)',
    targetFace: '🎯 Main Portrait',
    clearTiles: '🗑 Reset',
    mosaicTip: 'Step 1: Add photos · Step 2: Zoom in to see every photo!',
    read: '🔍 Read Text',
    readMosaic: '🔍 View Photos',
    zoomReset: '🔭 Reset 1×',
    upBtn: '📷 Photo',
    placeholder: '3D Name (use | for line)',
    burst: 'Burst',
    music: 'Music',
    snap: 'Save Photo',
    rec: 'Record Video',
    stopRec: 'Stop Video',
    share: 'Share',
    modalTitle: "✨ 1080×1350 Studio HD Poster — Sakib's Creation",
    dlBtn: '⬇ Download HD PNG (1080×1350)',
    closeBtn: '✕ Close',
    recModalTitle: "🎬 720×900 HD Video — Sakib's Creation",
    recDlBtn: '⬇ Download Video',
    recShareBtn: '📤 Save / Share Video',
    recIabHint: 'On phone/Facebook/Instagram browser: tap ⋮ → Open in Chrome/Safari if download is blocked.',
    shapes: { 0: '❤ Heart', 5: '🌹 Rose', 7: '🪷 Lotus', 8: '🌸 Flower', 9: '📸 Portrait', 2: '🌌 Galaxy', 4: '♾ Infinity', 6: '🪐 Saturn', 3: '✍' },
    themes: { 5: '🌹 Ruby Rose', 6: '🔥 Warm Amber', 7: '✨ Royal Gold', 8: '📜 Vintage Paper', 0: '🌸 Pink Love', 1: '🌅 Golden Sunset', 2: '💎 Cyber Neon', 3: '👑 Royal Purple', 4: '🌈 Rainbow' },
    dens: { 10000: 'Lite (10k)', 25000: 'Standard (25k)', 50000: 'HD Smooth (50k) ★', 100000: 'Ultra HD (100k)', 200000: 'Studio Pro (200k)', 300000: 'Cinema Master (300k)' },
    hint: '🖱 Drag to rotate · 🔍 Scroll or click <b>Read Text</b> to zoom<br>📷 Upload any photo for <b>3D Portrait</b> · Use tabs on left for <b>Letters & Mosaic</b>'
  },
  bn: {
    switchBtn: '🌐 English',
    title: 'ভালোবাসার মহাবিশ্ব ❤',
    ily: 'বার “আমি তোমাকে ভালোবাসি”',
    languages: 'টি ভাষা',
    customStatLabel: 'বার আপনার নিজের লেখা/চিঠি',
    customSubWord: 'টি বাক্যাংশ',
    customDemoWord: 'টি শুরুর বাক্য (নিজে লিখুন)',
    mosStatLabel: 'টি ওভারল্যাপ-মুক্ত HD ফটো টাইলস',
    mosSubWord: 'টি ছবি যুক্ত',
    mosDemoWord: 'টি ডেমো টাইলস (ছবি যোগ করুন)',
    zoom: 'জুম',
    tabText: '✨ ৩২ ভাষা',
    tabCustom: '📝 নিজের লেখা',
    tabMosaic: '🖼 ফটো মোজাইক',
    applyCustom: '✨ লেখায় গড়ুন',
    sampleLetter: '💌 প্রেমের চিঠি',
    sampleTraits: '👑 ভালো কথা',
    sampleQuote: '🔥 উক্তি',
    clearCustom: '🗑 মুছুন',
    customTip: 'ধাপ ১: চিঠি লিখুন বা প্রিসেট বাছুন · ধাপ ২: Apply দিয়ে জুম করুন!',
    customPlaceholder: 'আপনার চিঠি, কবিতা বা নামগুলো লিখুন (কমা বা নতুন লাইনে)…',
    addTiles: '📷 ছবি দিন (সর্বোচ্চ ৩২)',
    targetFace: '🎯 মূল ছবি বদলান',
    clearTiles: '🗑 রিসেট',
    mosaicTip: 'ধাপ ১: ছবি যোগ করুন · ধাপ ২: জুম করে প্রতিটি ছবি দেখুন!',
    read: '🔍 লেখা পড়ুন',
    readMosaic: '🔍 ছবি দেখুন',
    zoomReset: '🔭 রিসেট ১×',
    upBtn: '📷 ছবি দিন',
    placeholder: 'থ্রিডি নাম (| দিয়ে লাইন)',
    burst: 'বিস্ফোরণ',
    music: 'মিউজিক',
    snap: 'ছবি তুলুন',
    rec: 'ভিডিও করুন',
    stopRec: 'থামান',
    share: 'শেয়ার',
    modalTitle: "✨ ১০৮০×১৩৫০ স্টুডিও HD পোস্টার — Sakib's Creation",
    dlBtn: '⬇ HD ছবি ডাউনলোড (1080×1350)',
    closeBtn: '✕ বন্ধ করুন',
    recModalTitle: "🎬 ৭২০×৯০০ HD ভিডিও — Sakib's Creation",
    recDlBtn: '⬇ ভিডিও ডাউনলোড',
    recShareBtn: '📤 ফোনে সেভ / শেয়ার',
    recIabHint: 'মোবাইল বা Facebook/Instagram ব্রাউজারে ডাউনলোড না হলে ⋮ → Open in Chrome / Safari চাপুন অথবা Save/Share দিন।',
    shapes: { 0: '❤ হৃদয়', 5: '🌹 গোলাপ', 7: '🪷 পদ্ম', 8: '🌸 ফুল', 9: '📸 পোর্ট্রেট', 2: '🌌 গ্যালাক্সি', 4: '♾ ইনফিনিটি', 6: '🪐 শনি গ্রহ', 3: '✍' },
    themes: { 5: '🌹 রুবি গোলাপ', 6: '🔥 অ্যাম্বার আভা', 7: '✨ সোনালি আভা', 8: '📜 পুরনো কাগজ', 0: '🌸 গোলাপি ভালোবাসা', 1: '🌅 সোনালি সূর্যাস্ত', 2: '💎 নীল নিয়োন', 3: '👑 রয়্যাল পার্পল', 4: '🌈 রংধনু' },
    dens: { 10000: 'লাইট (১০ হাজার)', 25000: 'স্ট্যান্ডার্ড (২৫ হাজার)', 50000: 'HD স্মুথ (৫০ হাজার) ★', 100000: 'আল্ট্রা HD (১ লাখ)', 200000: 'স্টুডিও প্রো (২ লাখ)', 300000: 'সিনেমা মাস্টার (৩ লাখ)' },
    hint: '🖱 ড্র্যাগ করে ঘোরান · 🔍 স্ক্রল বা <b>লেখা পড়ুন</b> চেপে জুম করুন<br>📷 যেকোনো ছবি দিয়ে <b>৩ডি পোর্ট্রেট</b> বানান · বামের ট্যাব দিয়ে <b>চিঠি ও মোজাইক</b> খুলুন'
  }
};

/**
 * UI Toast Notification Helper
 * @param {string} msg - Message to display
 */
let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

/**
 * Display a plain-text message in the on-screen message box
 * @param {string} t - Plain text content to show
 */
function say(t) {
  const m = $('msg');
  if (!m) return;
  const mt = $('msgTxt');
  if (mt) mt.textContent = t;
  else m.textContent = t;
  m.style.display = 'flex';
  m.style.opacity = 1;
}

