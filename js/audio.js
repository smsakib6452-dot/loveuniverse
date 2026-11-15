/**
 * =========================================================================
 * LOVE UNIVERSE - SAKIB'S CREATION
 * Studio Romantic Piano, Music-Box Serenade & Chime Synth Engine
 * =========================================================================
 */

let actx = null;
let musicOn = false;
let musicTimer = null;
let masterGain = null;
let fxBus = null;
let audioInitialized = false;

/**
 * Convert MIDI note number to frequency (Hz)
 * @param {number} midi - MIDI note number (69 = A4 = 440Hz)
 * @returns {number} Frequency in Hz
 */
const m2f = m => 440 * Math.pow(2, (m - 69) / 12);

/**
 * Initialize the Web Audio engine with reverb/delay effects
 */
function initAudioEngine() {
  if (audioInitialized) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) {
      throw new Error('Web Audio API not supported');
    }
    actx = new AudioContext();
    masterGain = actx.createGain();
    masterGain.gain.value = 0.75;

    // Delay lines for romantic ambience
    const delay1 = actx.createDelay(1.0);
    const delay2 = actx.createDelay(1.0);
    delay1.delayTime.value = 0.36;
    delay2.delayTime.value = 0.54;

    // Feedback gains
    const fb1 = actx.createGain();
    const fb2 = actx.createGain();
    fb1.gain.value = 0.34;
    fb2.gain.value = 0.28;

    // Low-pass dampener for warmer tails
    const damp = actx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2200;

    // Effects bus
    fxBus = actx.createGain();
    fxBus.gain.value = 1.0;
    fxBus.connect(masterGain);
    fxBus.connect(damp);

    damp.connect(delay1);
    delay1.connect(fb1);
    fb1.connect(delay1);
    delay1.connect(delay2);
    delay2.connect(fb2);
    fb2.connect(delay2);
    delay1.connect(masterGain);
    delay2.connect(masterGain);
    masterGain.connect(actx.destination);

    audioInitialized = true;
  } catch (err) {
    console.warn('Audio engine initialization failed:', err.message);
    toast('⚠ Audio unavailable in this browser');
  }
}

/**
 * Play a single romantic note with envelope and filtering
 * @param {number} midi - MIDI note number
 * @param {number} [vol=0.12] - Volume (0-1)
 * @param {number} [dur=1.9] - Duration in seconds
 * @param {boolean} [isMelody=false] - Whether it's a melody note
 * @param {number} [when] - AudioContext time to schedule the note
 */
function playRomanticNote(midi, vol = 0.12, dur = 1.9, isMelody = false, when) {
  if (!actx || !musicOn || !midi || !audioInitialized) return;
  try {
    const now = typeof when === 'number' ? when : actx.currentTime;
    const freq = m2f(midi);

    const noteGain = actx.createGain();
    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.linearRampToValueAtTime(vol, now + 0.018);
    noteGain.gain.exponentialRampToValueAtTime(vol * 0.42, now + 0.28);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const flt = actx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(isMelody ? 3600 : 1800, now);
    flt.frequency.exponentialRampToValueAtTime(isMelody ? 950 : 520, now + dur);

    const o1 = actx.createOscillator();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(freq, now);
    o1.connect(flt);

    const o2 = actx.createOscillator();
    const g2 = actx.createGain();
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(freq * 2, now);
    g2.gain.value = isMelody ? 0.22 : 0.10;
    o2.connect(g2);
    g2.connect(flt);

    if (isMelody) {
      const o3 = actx.createOscillator();
      const g3 = actx.createGain();
      o3.type = 'sine';
      o3.frequency.setValueAtTime(freq * 3, now);
      g3.gain.setValueAtTime(0.07, now);
      g3.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      o3.connect(g3);
      g3.connect(flt);
      o3.start(now);
      o3.stop(now + 0.38);
    }

    flt.connect(noteGain);
    noteGain.connect(fxBus);
    o1.start(now);
    o1.stop(now + dur + 0.05);
    o2.start(now);
    o2.stop(now + dur + 0.05);
  } catch (err) {
    console.warn('Failed to play romantic note:', err.message);
  }
}

/**
 * Play a warm pad chord from MIDI note array
 * @param {number[]} midiArr - Array of MIDI note numbers
 * @param {number} [dur=3.2] - Duration in seconds
 * @param {number} [when] - AudioContext time to schedule the chord
 */
function playWarmPadChord(midiArr, dur = 3.2, when) {
  if (!actx || !musicOn || !audioInitialized) return;
  try {
    const now = typeof when === 'number' ? when : actx.currentTime;
    midiArr.forEach(m => {
      const o = actx.createOscillator();
      const g = actx.createGain();
      const f = actx.createBiquadFilter();
      o.type = 'sine';
      o.frequency.value = m2f(m);
      f.type = 'lowpass';
      f.frequency.value = 750;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.024, now + 0.65);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(f);
      f.connect(g);
      g.connect(fxBus);
      o.start(now);
      o.stop(now + dur + 0.05);
    });
  } catch (err) {
    console.warn('Failed to play warm pad chord:', err.message);
  }
}

/**
 * Play a chime sound (major triad arpeggio)
 * @param {number} [freq=523.25] - Base frequency (default C5)
 */
function playChime(freq = 523.25) {
  if (!musicOn || !actx || !audioInitialized) return;
  try {
    const now = actx.currentTime;
    [1, 1.25, 1.5].forEach((mul, idx) => {
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq * mul, now + idx * 0.05);
      g.gain.setValueAtTime(0.035, now + idx * 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.05 + 0.65);
      o.connect(g);
      g.connect(fxBus);
      o.start(now + idx * 0.05);
      o.stop(now + idx * 0.05 + 0.7);
    });
  } catch (err) {
    console.warn('Failed to play chime:', err.message);
  }
}

/**
 * Romantic chord progression (MIDI note arrays)
 * @type {number[][]}
 */
const ROMANTIC_CHORDS = [
  [50, 57, 62, 65, 69],
  [46, 53, 58, 62, 65],
  [41, 48, 53, 57, 60],
  [48, 55, 60, 64, 67],
  [50, 57, 62, 65, 69],
  [43, 50, 55, 58, 62],
  [46, 53, 58, 62, 65],
  [45, 52, 57, 61, 64]
];

/** Arpeggio pattern indices */
const ARP_PATTERN = [0, 1, 2, 3, 4, 3, 2, 1];

/** Romantic melody line (MIDI notes, 0 = rest) */
const ROMANTIC_MELODY = [
  81, 80, 81, 77, 74, 0,  77, 81,
  82, 0,  81, 79, 77, 0,  74, 77,
  81, 0,  84, 81, 79, 77, 72, 77,
  79, 0,  76, 72, 74, 76, 79, 81,
  77, 81, 86, 0,  84, 81, 77, 74,
  82, 0,  81, 79, 77, 79, 82, 86,
  86, 84, 82, 81, 79, 77, 74, 77,
  81, 0,  79, 77, 76, 0,  73, 76
];

let musicStep = 0;
let nextNoteTime = 0;
const STEP_INTERVAL_SEC = 0.275;
const SCHEDULE_AHEAD_SEC = 0.15;
const SCHEDULER_POLL_MS = 50;

/**
 * Schedule one step of chord, arpeggio, and melody at an exact AudioContext timestamp
 * @param {number} step - 0..63 sequence step
 * @param {number} when - AudioContext timestamp in seconds
 */
function scheduleMusicStep(step, when) {
  const bar = (step >> 3) % ROMANTIC_CHORDS.length;
  const stepInBar = step & 7;
  const chord = ROMANTIC_CHORDS[bar];

  if (stepInBar === 0) {
    playWarmPadChord([chord[0], chord[2], chord[3]], 2.4, when);
  }
  const arpNote = chord[ARP_PATTERN[stepInBar]];
  playRomanticNote(arpNote, stepInBar === 0 ? 0.095 : 0.055, 1.45, false, when);

  const melNote = ROMANTIC_MELODY[step % ROMANTIC_MELODY.length];
  if (melNote > 0) {
    playRomanticNote(melNote, 0.135, 1.85, true, when);
  }
}

/**
 * Toggle the romantic piano & music-box melody on/off
 */
function toggleRomanticMusic() {
  if (musicOn) {
    musicOn = false;
    const musicBtn = $('music');
    if (musicBtn) musicBtn.classList.remove('on');
    clearInterval(musicTimer);
    musicTimer = null;
    if (masterGain && actx && audioInitialized) {
      try {
        const now = actx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(masterGain.gain.value, now);
        masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.28);
      } catch (_) {}
    }
    toast(
      lang === 'bn'
        ? '🔇 রোমান্টিক মিউজিক বন্ধ'
        : '🔇 Romantic music off'
    );
    return;
  }

  try {
    initAudioEngine();
    if (actx && actx.state === 'suspended') {
      actx.resume();
    }
    if (masterGain) {
      const now = actx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(0.75, now + 0.18);
    }
    musicOn = true;
    const musicBtn = $('music');
    if (musicBtn) musicBtn.classList.add('on');
    musicStep = 0;
    nextNoteTime = actx.currentTime + 0.04;

    const scheduler = () => {
      if (!musicOn || !actx) return;
      // Catch up cleanly if tab was backgrounded
      if (nextNoteTime < actx.currentTime - STEP_INTERVAL_SEC * 2) {
        nextNoteTime = actx.currentTime + 0.02;
      }
      while (nextNoteTime < actx.currentTime + SCHEDULE_AHEAD_SEC) {
        scheduleMusicStep(musicStep, nextNoteTime);
        nextNoteTime += STEP_INTERVAL_SEC;
        musicStep = (musicStep + 1) % 64;
      }
    };

    scheduler();
    musicTimer = setInterval(scheduler, SCHEDULER_POLL_MS);
    toast(
      lang === 'bn'
        ? '🎵 রোমান্টিক পিয়ানো ও মিউজিক বক্স সুর চালু হয়েছে'
        : '🎵 Romantic Piano & Music-Box melody on'
    );
  } catch (err) {
    console.error('Failed to start music:', err.message);
    toast('⚠ Audio unavailable');
  }
}

/**
 * Clean up audio resources on page unload
 */
window.addEventListener('beforeunload', () => {
  musicOn = false;
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
  if (actx && actx.state !== 'closed') {
    try {
      actx.close();
    } catch (_) {}
  }
  actx = null;
  audioInitialized = false;
});
