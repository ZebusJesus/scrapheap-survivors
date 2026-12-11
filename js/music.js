// Chiptune music, made live in the browser. There are no audio files: every
// note is synthesised with the Web Audio API, the same way 1980s consoles
// and home computers did it, using a few simple waves:
//   lead     a "pulse" wave (a square wave that's on for only 25% of each cycle)
//   arpeggio a thinner 12.5% pulse, rattling through each chord's notes
//   bass     a triangle wave
//   drums    bursts of white noise (snare, hi-hat) and a falling sine (kick)
//
// THE SONG IS DATA (see song.js). This file is the "sound chip" plus a
// SEQUENCER that reads the song one 16th-note step at a time.
//
// Timing trick ("look-ahead scheduling"): JavaScript timers are a bit
// wobbly, but the audio clock is exact. So every 25 ms a timer wakes up and
// books any notes due in the next ~0.15 seconds at their EXACT audio-clock
// time. The timer can be late; the notes never are.

import { SONG } from "./song.js";

const LOOK_AHEAD = 0.15; // seconds of music to book in advance
const TIMER_MS = 25;     // how often the scheduler wakes up

export const SOUND_EFFECTS = Object.freeze([
  "card", "move", "push", "belt", "gear", "laser", "damage",
  "charge", "collect", "purchase", "destroy", "respawn", "repair", "win",
]);

export class ChipTune {
  constructor() {
    this.ctx = null;      // the AudioContext, made on the first click
    this.volume = 0.5;    // 0 to 1
    this.muted = false;
    this.step = 0;        // which 16th note of the song plays next
    this.nextTime = 0;    // when (on the audio clock) it plays
    this.timer = null;
  }

  // Browsers only allow sound after the player has tapped, clicked or
  // pressed a key, so main.js calls this from those handlers. It is safe to
  // call again and again: it only does the work still left to do.
  start() {
    if (!this.ctx) this.setUp();
    // iPad/iPhone: the context starts "suspended", and iOS also "interrupts"
    // it when you switch apps or lock the screen. resume() only works from
    // inside a tap, which is why main.js keeps calling start() on taps.
    if (this.ctx.state !== "running") {
      this.ctx.resume?.().catch(() => {});
      this.playSilence();
    }
    if (this.timer) return;
    this.nextTime = this.ctx.currentTime + 0.05;
    this.timer = setInterval(() => this.schedule(), TIMER_MS);
  }

  setVolume(volume) {
    this.volume = volume;
    this.applyVolume();
  }

  setMuted(muted) {
    this.muted = muted;
    this.applyVolume();
  }

  // Short, autoplay-safe interface sounds. Calling this when the browser
  // has not created an AudioContext (before any interaction) is deliberately
  // silent; the first pointer/key handler starts the context.
  effect(name) {
    if (!this.ctx || this.ctx.state !== "running" || this.muted || this.volume <= 0) return;
    const time = this.ctx.currentTime;
    const pulse = this.pulse25;

    switch (name) {
      case "card":
        this.tone(pulse, 320, time, 0.045, 0.09);
        this.tone(pulse, 480, time + 0.055, 0.055, 0.07);
        break;
      case "move":
        this.tone("triangle", 110, time, 0.075, 0.08);
        break;
      case "push":
        this.noiseHit(time, 0.09, 0.12, "bandpass", 480);
        break;
      case "belt":
        this.noiseHit(time, 0.12, 0.10, "bandpass", 850);
        this.noiseHit(time + 0.09, 0.08, 0.08, "bandpass", 650);
        break;
      case "gear":
        this.tone("square", 72, time, 0.10, 0.10);
        this.tone("square", 54, time + 0.09, 0.12, 0.08);
        break;
      case "laser":
        this.tone("sawtooth", 620, time, 0.12, 0.09);
        this.tone("sawtooth", 260, time + 0.08, 0.16, 0.07);
        break;
      case "damage":
        this.noiseHit(time, 0.13, 0.16, "lowpass", 900);
        this.tone("square", 95, time, 0.16, 0.11);
        break;
      case "charge":
        [220, 330, 440].forEach((freq, i) =>
          this.tone(pulse, freq, time + i * 0.055, 0.09, 0.055));
        break;
      case "collect":
        [392, 523, 659].forEach((freq, i) =>
          this.tone(pulse, freq, time + i * 0.07, 0.12, 0.07));
        break;
      case "purchase":
        this.tone(pulse, 880, time, 0.06, 0.07);
        this.tone(pulse, 1320, time + 0.08, 0.12, 0.06);
        break;
      case "destroy":
        this.noiseHit(time, 0.20, 0.18, "lowpass", 700);
        this.tone("sawtooth", 150, time, 0.22, 0.10);
        break;
      case "respawn":
        [110, 165, 220].forEach((freq, i) =>
          this.tone("triangle", freq, time + i * 0.08, 0.13, 0.055));
        break;
      case "repair":
        [330, 440, 554].forEach((freq, i) =>
          this.tone("triangle", freq, time + i * 0.06, 0.1, 0.05));
        break;
      case "crush":
        this.noiseHit(time, 0.18, 0.2, "lowpass", 400);
        this.tone("square", 60, time, 0.18, 0.12);
        break;
      case "zap":
        this.tone("sawtooth", 1200, time, 0.05, 0.06);
        this.noiseHit(time + 0.03, 0.12, 0.12, "highpass", 2500);
        break;
      case "teleport":
        [880, 660, 440, 880].forEach((freq, i) =>
          this.tone("sine", freq, time + i * 0.045, 0.07, 0.06));
        break;
      case "acid":
        this.noiseHit(time, 0.25, 0.09, "bandpass", 1800);
        break;
      case "win":
        [392, 523, 659, 784].forEach((freq, i) =>
          this.tone(pulse, freq, time + i * 0.11, 0.18, 0.075));
        break;
    }
  }

  // --- Behind the scenes ---------------------------------------------------

  // True once the browser is really letting the game make sound.
  get running() {
    return this.ctx?.state === "running";
  }

  setUp() {
    // iOS treats web sound as "ambient" by default, which the silent switch
    // (or Silent Mode in Control Center) mutes. "playback" makes it behave
    // like a video: it plays with silent mode on. Safari 17+ only; the game's
    // own mute button still works everywhere.
    if (navigator.audioSession) navigator.audioSession.type = "playback";

    // Older iPads (iOS 14.4 and earlier) only know the prefixed name.
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new AudioCtx());
    // Everything plays into one master volume control.
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.applyVolume();

    // Pulse waves of different widths sound brighter or thinner. A
    // PeriodicWave builds one from its harmonics (a Fourier series).
    this.pulse25 = pulseWave(ctx, 0.25);
    this.pulse12 = pulseWave(ctx, 0.125);

    // One second of random numbers = white noise, for the drums.
    const length = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  }

  // Older iOS only "unlocks" sound once something actually plays inside a
  // tap, so play one sample of silence.
  playSilence() {
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    src.connect(ctx.destination);
    src.start(0);
  }

  applyVolume() {
    if (!this.master) return;
    // Ears hear loudness roughly logarithmically, so squaring the slider
    // value makes it feel even from quiet to loud.
    const level = this.muted ? 0 : this.volume * this.volume * 0.6;
    // Glide to the new level over 50 ms, so there's no click.
    this.master.gain.setTargetAtTime(level, this.ctx.currentTime, 0.05);
  }

  // Book every step that falls inside the look-ahead window.
  schedule() {
    const now = this.ctx.currentTime;
    // If the timer was asleep (tab in the background), skip ahead rather
    // than playing a pile of missed notes all at once.
    if (this.nextTime < now - 0.1) this.nextTime = now + 0.05;

    const stepLength = 60 / SONG.tempo / 4; // a 16th note, in seconds
    while (this.nextTime < now + LOOK_AHEAD) {
      this.playStep(this.step, this.nextTime, stepLength);
      this.nextTime += stepLength;
      this.step = (this.step + 1) % SONG.steps;
    }
  }

  playStep(step, time, stepLength) {
    const { lead, bass, arp, drums } = SONG.tracks;

    const leadNote = lead[step];
    if (leadNote) this.tone(this.pulse25, leadNote.freq, time, leadNote.length * stepLength, 0.13);

    const bassNote = bass[step];
    if (bassNote) this.tone("triangle", bassNote.freq, time, bassNote.length * stepLength, 0.32);

    const arpNote = arp[step];
    if (arpNote) this.tone(this.pulse12, arpNote.freq, time, stepLength * 0.9, 0.035);

    const hits = drums[step];
    if (hits.includes("k")) this.kick(time);
    if (hits.includes("s")) this.noiseHit(time, 0.16, 0.22, "bandpass", 1800);
    if (hits.includes("h")) this.noiseHit(time, 0.035, 0.06, "highpass", 7000);
  }

  // One note: an oscillator through a volume "envelope" (quick fade in,
  // hold, fade out) so notes don't start and stop with a click.
  tone(wave, freq, time, length, loudness) {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    if (typeof wave === "string") osc.type = wave;
    else osc.setPeriodicWave(wave);
    osc.frequency.setValueAtTime(freq, time);

    const env = ctx.createGain();
    const end = time + length;
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(loudness, time + 0.005);
    env.gain.setValueAtTime(loudness * 0.75, time + Math.min(0.06, length * 0.5));
    env.gain.setValueAtTime(loudness * 0.75, Math.max(time + 0.01, end - 0.02));
    env.gain.linearRampToValueAtTime(0, end);

    osc.connect(env).connect(this.master);
    osc.start(time);
    osc.stop(end + 0.02);
  }

  // A kick drum: a sine wave that drops quickly from high to low.
  kick(time) {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(160, time);
    osc.frequency.exponentialRampToValueAtTime(40, time + 0.12);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.55, time);
    env.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
    osc.connect(env).connect(this.master);
    osc.start(time);
    osc.stop(time + 0.16);
  }

  // Snare and hi-hat: a short burst of filtered noise.
  noiseHit(time, length, loudness, filterType, frequency) {
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    const env = ctx.createGain();
    env.gain.setValueAtTime(loudness, time);
    env.gain.exponentialRampToValueAtTime(0.001, time + length);
    src.connect(filter).connect(env).connect(this.master);
    src.start(time, Math.random() * 0.5); // start somewhere random in the noise
    src.stop(time + length + 0.01);
  }
}

// A pulse wave that is "on" for `duty` of each cycle (0.5 = square wave).
// Its recipe as a sum of harmonics: harmonic n has strength sin(n·π·duty)/n.
function pulseWave(ctx, duty) {
  const harmonics = 64;
  const real = new Float32Array(harmonics);
  const imag = new Float32Array(harmonics); // all zero
  for (let n = 1; n < harmonics; n++) {
    real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
  }
  return ctx.createPeriodicWave(real, imag);
}
