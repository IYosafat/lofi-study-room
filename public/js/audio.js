// Web Audio engine: synth lofi + 6 lapisan suara alam + DSP (filter, bitcrusher) + FFT
import { state, content } from './state.js';

let audioCtx = null;
let masterGain = null;
let lofiGain = null;
let biquadFilter = null;
let bitcrusherNode = null;
let analyserNode = null;
const ambientGains = {};
let chordTimer = null;
let chordStep = 0;
const MULTIPLIERS = { hujan: 0.45, api: 0.55, angin: 0.5, burung: 0.35, ombak: 0.5, jangkrik: 0.25 };

export function initAudioEngine() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return;
  }

  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  audioCtx = new AudioContextClass();

  // Master Chain: [Sources] -> BiquadFilterNode -> Bitcrusher (ScriptProcessor) -> MasterGain -> AnalyserNode -> Destination
  biquadFilter = audioCtx.createBiquadFilter();
  biquadFilter.type = state.filterType;
  biquadFilter.frequency.setValueAtTime(state.filterCutoff, audioCtx.currentTime);
  biquadFilter.Q.setValueAtTime(0.8, audioCtx.currentTime);

  // Bitcrusher & Sample Rate Reducer untuk Efek Lofi (Modul 1 Proposal)
  const bufferSize = 2048;
  bitcrusherNode = audioCtx.createScriptProcessor(bufferSize, 1, 1);
  let phaser = 0;
  let lastSample = 0;

  bitcrusherNode.onaudioprocess = (e) => {
    const input = e.inputBuffer.getChannelData(0);
    const output = e.outputBuffer.getChannelData(0);
    const srRatio = Math.max(1, Math.round(audioCtx.sampleRate / state.sampleRateSim));
    const step = Math.pow(0.5, state.bitDepthSim - 1);

    for (let i = 0; i < bufferSize; i++) {
      phaser++;
      if (phaser >= srRatio) {
        phaser = 0;
        if (state.bitDepthSim < 16) {
          lastSample = step * Math.floor(input[i] / step + 0.5);
        } else {
          lastSample = input[i];
        }
      }
      output[i] = lastSample;
    }
  };

  masterGain = audioCtx.createGain();
  masterGain.gain.setValueAtTime(0.85, audioCtx.currentTime);

  analyserNode = audioCtx.createAnalyser();
  analyserNode.fftSize = 2048;
  analyserNode.smoothingTimeConstant = 0.82;

  biquadFilter.connect(bitcrusherNode);
  bitcrusherNode.connect(masterGain);
  masterGain.connect(analyserNode);
  analyserNode.connect(audioCtx.destination);

  // Gain khusus musik Lofi
  lofiGain = audioCtx.createGain();
  lofiGain.gain.setValueAtTime(state.lofiVolume * 0.45, audioCtx.currentTime);
  lofiGain.connect(biquadFilter);

  // Bangun 6 Generator Suara Alam Prosedural
  setupAmbientGenerators();
  const badge = document.getElementById('dsp-status-badge');
  if (badge) badge.textContent = `Aktif (${audioCtx.sampleRate} Hz)`;
}

// Membuat buffer noise (white/pink/brown) untuk suara alam
function createNoiseBuffer(type = 'pink', seconds = 3) {
  const length = audioCtx.sampleRate * seconds;
  const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);

  if (type === 'white') {
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  } else if (type === 'pink') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    }
  } else {
    // Brown noise (ombak / api dalam)
    let lastOut = 0.0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.8;
    }
  }
  return buffer;
}

function setupAmbientGenerators() {
  const pinkBuf = createNoiseBuffer('pink', 4);
  const brownBuf = createNoiseBuffer('brown', 4);
  const whiteBuf = createNoiseBuffer('white', 3);

  // 1. Hujan: Pink noise + bandpass/lowpass halus
  const rainSrc = audioCtx.createBufferSource();
  rainSrc.buffer = pinkBuf;
  rainSrc.loop = true;
  const rainFilter = audioCtx.createBiquadFilter();
  rainFilter.type = 'lowpass';
  rainFilter.frequency.value = 1800;
  const rainGain = audioCtx.createGain();
  rainGain.gain.value = state.ambient.hujan * 0.45;
  rainSrc.connect(rainFilter);
  rainFilter.connect(rainGain);
  rainGain.connect(biquadFilter);
  rainSrc.start();
  ambientGains.hujan = rainGain;

  // 2. Api Unggun: Brown noise hangat + crackle acak
  const fireSrc = audioCtx.createBufferSource();
  fireSrc.buffer = brownBuf;
  fireSrc.loop = true;
  const fireFilter = audioCtx.createBiquadFilter();
  fireFilter.type = 'bandpass';
  fireFilter.frequency.value = 320;
  const fireGain = audioCtx.createGain();
  fireGain.gain.value = state.ambient.api * 0.55;
  fireSrc.connect(fireFilter);
  fireFilter.connect(fireGain);
  fireGain.connect(biquadFilter);
  fireSrc.start();
  ambientGains.api = fireGain;

  // 3. Angin: Pink noise + Bandpass yang dimodulasi LFO pelan
  const windSrc = audioCtx.createBufferSource();
  windSrc.buffer = pinkBuf;
  windSrc.loop = true;
  const windFilter = audioCtx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 480;
  windFilter.Q.value = 3.5;
  const windLfo = audioCtx.createOscillator();
  windLfo.frequency.value = 0.14;
  const windLfoGain = audioCtx.createGain();
  windLfoGain.gain.value = 240;
  windLfo.connect(windLfoGain);
  windLfoGain.connect(windFilter.frequency);
  const windGain = audioCtx.createGain();
  windGain.gain.value = state.ambient.angin * 0.5;
  windSrc.connect(windFilter);
  windFilter.connect(windGain);
  windGain.connect(biquadFilter);
  windSrc.start();
  windLfo.start();
  ambientGains.angin = windGain;

  // 4. Ombak: Brown noise dengan LFO amplitudo lambat (pasang surut)
  const waveSrc = audioCtx.createBufferSource();
  waveSrc.buffer = brownBuf;
  waveSrc.loop = true;
  const waveFilter = audioCtx.createBiquadFilter();
  waveFilter.type = 'lowpass';
  waveFilter.frequency.value = 650;
  const waveLfo = audioCtx.createOscillator();
  waveLfo.frequency.value = 0.11;
  const waveLfoGain = audioCtx.createGain();
  waveLfoGain.gain.value = 0.22;
  const waveGain = audioCtx.createGain();
  waveGain.gain.value = state.ambient.ombak * 0.5;
  waveLfo.connect(waveLfoGain);
  waveLfoGain.connect(waveGain.gain);
  waveSrc.connect(waveFilter);
  waveFilter.connect(waveGain);
  waveGain.connect(biquadFilter);
  waveSrc.start();
  waveLfo.start();
  ambientGains.ombak = waveGain;

  // 5. Burung & 6. Jangkrik (Event-driven FM/Chirp Synthesis)
  const birdGain = audioCtx.createGain();
  birdGain.gain.value = state.ambient.burung * 0.35;
  birdGain.connect(biquadFilter);
  ambientGains.burung = birdGain;

  const cricketGain = audioCtx.createGain();
  cricketGain.gain.value = state.ambient.jangkrik * 0.25;
  cricketGain.connect(biquadFilter);
  ambientGains.jangkrik = cricketGain;

  // Vinyl crackle lembut untuk musik Lofi
  const vinylSrc = audioCtx.createBufferSource();
  vinylSrc.buffer = whiteBuf;
  vinylSrc.loop = true;
  const vinylFilter = audioCtx.createBiquadFilter();
  vinylFilter.type = 'highpass';
  vinylFilter.frequency.value = 3500;
  const vinylGain = audioCtx.createGain();
  vinylGain.gain.value = 0.012;
  vinylSrc.connect(vinylFilter);
  vinylFilter.connect(vinylGain);
  vinylGain.connect(lofiGain);
  vinylSrc.start();

  // Scheduler suara burung & jangkrik berkala
  setInterval(() => {
    if (!state.isPlaying || !audioCtx) return;
    const now = audioCtx.currentTime;

    // Kicau burung acak
    if (state.ambient.burung > 0.02 && Math.random() < 0.45) {
      const osc = audioCtx.createOscillator();
      const env = audioCtx.createGain();
      osc.type = 'sine';
      const baseFreq = 2100 + Math.random() * 1100;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.35, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.9, now + 0.18);
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.15, now + 0.04);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(env);
      env.connect(ambientGains.burung);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    // Suara jangkrik malam
    if (state.ambient.jangkrik > 0.02 && Math.random() < 0.65) {
      for (let p = 0; p < 3; p++) {
        const t = now + p * 0.07;
        const osc = audioCtx.createOscillator();
        const env = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(4200, t);
        env.gain.setValueAtTime(0.001, t);
        env.gain.linearRampToValueAtTime(0.12, t + 0.015);
        env.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
        osc.connect(env);
        env.connect(ambientGains.jangkrik);
        osc.start(t);
        osc.stop(t + 0.06);
      }
    }
  }, 1200);
}

// Synthesizer Chord Rhodes Hangat + Beat Lofi Pelan
function playLofiChordAndBeat() {
  if (!state.isPlaying || !audioCtx) return;
  const track = content.tracks[state.trackIdx];
  const chord = track.chords[chordStep % track.chords.length];
  const now = audioCtx.currentTime;
  const beatDur = 60 / track.tempo;
  const barDur = beatDur * 4;

  // 1. Mainkan Chord Electric Piano (Triangle + Sine detuned hangat)
  chord.forEach((freq, idx) => {
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const noteGain = audioCtx.createGain();
    const noteFilter = audioCtx.createBiquadFilter();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now + idx * 0.03);
    osc2.frequency.setValueAtTime(freq * 1.003, now + idx * 0.03); // sedikit detune hangat

    noteFilter.type = 'lowpass';
    noteFilter.frequency.setValueAtTime(1150, now);

    noteGain.gain.setValueAtTime(0.001, now + idx * 0.03);
    noteGain.gain.linearRampToValueAtTime(0.11, now + idx * 0.03 + 0.12);
    noteGain.gain.exponentialRampToValueAtTime(0.001, now + barDur * 0.95);

    osc1.connect(noteFilter);
    osc2.connect(noteFilter);
    noteFilter.connect(noteGain);
    noteGain.connect(lofiGain);

    osc1.start(now + idx * 0.03);
    osc2.start(now + idx * 0.03);
    osc1.stop(now + barDur);
    osc2.stop(now + barDur);
  });

  // 2. Kick Lofi lembut di ketukan 1 & 3
  [0, beatDur * 2].forEach((offset) => {
    const kickOsc = audioCtx.createOscillator();
    const kickGain = audioCtx.createGain();
    kickOsc.type = 'sine';
    kickOsc.frequency.setValueAtTime(115, now + offset);
    kickOsc.frequency.exponentialRampToValueAtTime(42, now + offset + 0.14);

    kickGain.gain.setValueAtTime(0.24, now + offset);
    kickGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.22);

    kickOsc.connect(kickGain);
    kickGain.connect(lofiGain);
    kickOsc.start(now + offset);
    kickOsc.stop(now + offset + 0.24);
  });

  chordStep++;
}

function startLofiSequencer() {
  if (chordTimer) clearInterval(chordTimer);
  playLofiChordAndBeat();
  const track = content.tracks[state.trackIdx];
  const barMs = (60 / track.tempo) * 4 * 1000;
  chordTimer = setInterval(playLofiChordAndBeat, barMs);
}

export const getAnalyser = () => analyserNode;
export const getSampleRate = () => audioCtx?.sampleRate;

export async function play() {
  initAudioEngine();
  await audioCtx.resume();
  state.isPlaying = true;
  masterGain.gain.setTargetAtTime(0.85, audioCtx.currentTime, 0.08);
  startLofiSequencer();
}

export function pause() {
  state.isPlaying = false;
  clearInterval(chordTimer);
  masterGain?.gain.setTargetAtTime(0, audioCtx.currentTime, 0.08);
}

export function restartSequencer() {
  if (state.isPlaying) startLofiSequencer();
}

export function applyVolumes() {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  lofiGain.gain.setTargetAtTime(state.lofiVolume * 0.45, now, 0.05);
  for (const [key, gain] of Object.entries(ambientGains)) {
    gain.gain.setTargetAtTime(state.ambient[key] * MULTIPLIERS[key], now, 0.08);
  }
}

export function applyFilter() {
  if (!biquadFilter) return;
  biquadFilter.type = state.filterType;
  biquadFilter.frequency.setTargetAtTime(state.filterCutoff, audioCtx.currentTime, 0.04);
}

export function playBell() {
  initAudioEngine();
  audioCtx.resume();
  const now = audioCtx.currentTime;
  [523.25, 659.25, 783.99].forEach((freq, i) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const t = now + i * 0.18;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.18, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 1.5);
  });
}
