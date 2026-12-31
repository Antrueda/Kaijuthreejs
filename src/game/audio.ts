import { DEFAULT_AUDIO_SETTINGS } from './settingsStore';
import { ArenaId, AudioSettings, KaijuSpecies } from './types';

interface ArenaMusicTheme {
  bpm: number;
  bassNotes: number[];
  leadNotes: number[];
  leadWave: OscillatorType;
}

const ARENA_MUSIC: Record<ArenaId, ArenaMusicTheme> = {
  city: { bpm: 128, bassNotes: [110, 110, 130.8, 98, 110, 110, 146.8, 130.8], leadNotes: [440, 523.3, 493.9, 392, 440, 587.3, 523.3, 493.9], leadWave: 'sawtooth' },
  beach: { bpm: 118, bassNotes: [130.8, 130.8, 146.8, 164.8, 130.8, 196, 174.6, 146.8], leadNotes: [523.3, 659.3, 587.3, 523.3, 784, 659.3, 587.3, 493.9], leadWave: 'triangle' },
  mountains: { bpm: 112, bassNotes: [82.4, 82.4, 98, 110, 82.4, 82.4, 123.5, 98], leadNotes: [329.6, 392, 493.9, 440, 329.6, 392, 523.3, 440], leadWave: 'triangle' },
  farm: { bpm: 122, bassNotes: [146.8, 146.8, 164.8, 196, 146.8, 146.8, 220, 196], leadNotes: [587.3, 659.3, 740, 587.3, 880, 740, 659.3, 587.3], leadWave: 'triangle' },
  volcano: { bpm: 138, bassNotes: [73.4, 73.4, 87.3, 77.8, 73.4, 73.4, 110, 98], leadNotes: [293.7, 349.2, 311.1, 293.7, 440, 415.3, 349.2, 293.7], leadWave: 'sawtooth' },
  harbor: { bpm: 126, bassNotes: [98, 98, 116.5, 130.8, 98, 87.3, 116.5, 110], leadNotes: [392, 466.2, 523.3, 392, 587.3, 523.3, 466.2, 392], leadWave: 'square' },
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicArena: ArenaId = 'city';
  private musicFuryMode = false;
  private musicPlaying = false;
  private activeHitVoices = 0;
  private readonly maxHitVoices = 8;
  public muted = false;
  public mix: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };

  public setAudioSettings(mix: AudioSettings): void {
    this.mix = { ...mix };
  }

  private gainFor(channel: 'combat' | 'events' | 'ui' | 'music', base: number): number {
    return Math.max(0.0001, base * this.mix.master * this.mix[channel]);
  }

  public setMusicState(arenaId: ArenaId, active: boolean, furyIntensity: boolean): void {
    this.musicArena = arenaId;
    this.musicFuryMode = furyIntensity;
    if (!active) {
      this.stopMusic();
      return;
    }
    if (!this.musicPlaying) {
      this.startMusicLoop();
    }
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startMusicLoop(): void {
    if (this.musicPlaying || typeof window === 'undefined') return;
    this.musicPlaying = true;
    const stepFn = () => {
      if (!this.musicPlaying) return;
      const theme = ARENA_MUSIC[this.musicArena] ?? ARENA_MUSIC.city;
      const bpm = this.musicFuryMode ? theme.bpm * 1.18 : theme.bpm;
      const eighthMs = (60 / bpm / 2) * 1000;
      this.playMusicBeat(theme, this.musicStep, this.musicFuryMode);
      this.musicStep = (this.musicStep + 1) % 16;
      this.musicTimer = window.setTimeout(stepFn, eighthMs);
    };
    stepFn();
  }

  private playMusicBeat(theme: ArenaMusicTheme, step: number, fury: boolean): void {
    if (this.muted || this.mix.master <= 0.005 || this.mix.music <= 0.005) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const noteIdx = Math.floor(step / 2) % theme.bassNotes.length;
    const baseGain = this.gainFor('music', fury ? 0.095 : 0.068);

    // Kick drum on even beats
    if (step % 4 === 0 || (fury && step % 4 === 2)) {
      const kick = ctx.createOscillator();
      const kg = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(fury ? 145 : 120, now);
      kick.frequency.exponentialRampToValueAtTime(36, now + 0.11);
      kg.gain.setValueAtTime(baseGain * 1.65, now);
      kg.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      kick.connect(kg).connect(ctx.destination);
      kick.start(now);
      kick.stop(now + 0.14);
    }

    // Driving bass pulse
    const bassFreq = theme.bassNotes[noteIdx] * (fury && step % 2 === 1 ? 2 : 1);
    const bass = ctx.createOscillator();
    const bFilter = ctx.createBiquadFilter();
    const bg = ctx.createGain();
    bass.type = 'sawtooth';
    bass.frequency.setValueAtTime(bassFreq, now);
    bFilter.type = 'lowpass';
    bFilter.frequency.setValueAtTime(fury ? 780 : 420, now);
    bg.gain.setValueAtTime(baseGain * 0.9, now);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    bass.connect(bFilter).connect(bg).connect(ctx.destination);
    bass.start(now);
    bass.stop(now + 0.19);

    // Hi-hat tick
    if (this.noiseBuffer && (step % 2 === 1 || fury)) {
      const hat = ctx.createBufferSource();
      hat.buffer = this.noiseBuffer;
      const hf = ctx.createBiquadFilter();
      hf.type = 'highpass';
      hf.frequency.setValueAtTime(5200, now);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(baseGain * (fury ? 0.34 : 0.2), now);
      hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      hat.connect(hf).connect(hg).connect(ctx.destination);
      hat.start(now);
      hat.stop(now + 0.05);
    }

    // Melodic synth motif (intensifies during Fury mode!)
    if (step % 2 === 0 || (fury && step % 4 === 3)) {
      const lead = ctx.createOscillator();
      const lf = ctx.createBiquadFilter();
      const lg = ctx.createGain();
      lead.type = fury ? 'sawtooth' : theme.leadWave;
      lead.frequency.setValueAtTime(theme.leadNotes[step % theme.leadNotes.length] * (fury ? 1.0 : 1.0), now);
      lf.type = 'lowpass';
      lf.frequency.setValueAtTime(fury ? 2200 : 1350, now);
      lg.gain.setValueAtTime(baseGain * (fury ? 0.56 : 0.34), now);
      lg.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      lead.connect(lf).connect(lg).connect(ctx.destination);
      lead.start(now);
      lead.stop(now + 0.2);
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || this.mix.master <= 0.001) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const length = this.ctx.sampleRate * 0.6;
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.12);
    gain.gain.setValueAtTime(this.gainFor('combat', 0.16), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playDodge(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1200, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.18);
    filter.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(this.gainFor('combat', 0.22), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.22);
  }

  public playFootstep(
    speciesId: KaijuSpecies['speciesId'],
    isSprint: boolean,
    arenaId: ArenaId = 'city'
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;
    const weightBaseFreq =
      speciesId === 'bramble_titan' ? 54 :
      speciesId === 'pyroclast' ? 58 :
      speciesId === 'frost_yeti' ? 62 :
      speciesId === 'mecha_kong' ? 74 :
      speciesId === 'abyss_kraken' ? 64 : 84;
    const surfaceFilterFreq =
      arenaId === 'harbor' ? 1450 :
      arenaId === 'beach' ? 520 :
      arenaId === 'farm' ? 600 :
      arenaId === 'volcano' ? 980 :
      arenaId === 'mountains' ? 1120 : 880;
    const vol = this.gainFor('combat', isSprint ? 0.16 : 0.095);

    const thud = ctx.createOscillator();
    const tg = ctx.createGain();
    thud.type = speciesId === 'mecha_kong' ? 'triangle' : 'sine';
    thud.frequency.setValueAtTime(weightBaseFreq * (isSprint ? 1.18 : 1.0) * jitter, now);
    thud.frequency.exponentialRampToValueAtTime(24, now + (isSprint ? 0.11 : 0.085));
    tg.gain.setValueAtTime(vol * 1.15, now);
    tg.gain.exponentialRampToValueAtTime(0.0008, now + (isSprint ? 0.125 : 0.095));
    thud.connect(tg).connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.14);

    if (this.noiseBuffer) {
      const crunch = ctx.createBufferSource();
      crunch.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = arenaId === 'harbor' ? 'bandpass' : 'lowpass';
      filter.frequency.setValueAtTime(surfaceFilterFreq * jitter, now);
      filter.frequency.exponentialRampToValueAtTime(160, now + 0.08);
      if (arenaId === 'harbor') filter.Q.value = 2.0;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(vol * (isSprint ? 0.72 : 0.45), now);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);
      crunch.connect(filter).connect(ng).connect(ctx.destination);
      crunch.start(now);
      crunch.stop(now + 0.1);
    }
  }

  public playDashWind(speciesId: KaijuSpecies['speciesId'], isAir: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const duration = isAir ? 0.24 : 0.28;
    const baseFreq =
      speciesId === 'cyber_drake' ? 2100 :
      speciesId === 'frost_yeti' ? 1650 :
      speciesId === 'mecha_kong' ? 1400 :
      speciesId === 'abyss_kraken' ? 880 :
      speciesId === 'bramble_titan' ? 980 : 760;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(baseFreq * (isAir ? 1.2 : 1.0), now);
    bp.frequency.exponentialRampToValueAtTime(220, now + duration);
    bp.Q.value = speciesId === 'cyber_drake' ? 2.6 : 1.5;

    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.001, now);
    wg.gain.linearRampToValueAtTime(this.gainFor('combat', isAir ? 0.22 : 0.26), now + 0.035);
    wg.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    src.connect(bp).connect(wg).connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);

    const whoosh = ctx.createOscillator();
    const og = ctx.createGain();
    whoosh.type = speciesId === 'mecha_kong' || speciesId === 'cyber_drake' ? 'sawtooth' : 'triangle';
    whoosh.frequency.setValueAtTime(isAir ? 360 : 210, now);
    whoosh.frequency.exponentialRampToValueAtTime(58, now + duration * 0.85);
    og.gain.setValueAtTime(this.gainFor('combat', speciesId === 'cyber_drake' ? 0.11 : 0.08), now);
    og.gain.exponentialRampToValueAtTime(0.0008, now + duration * 0.9);
    whoosh.connect(og).connect(ctx.destination);
    whoosh.start(now);
    whoosh.stop(now + duration);
  }

  public playAirComboPing(airComboCount: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const semitoneBoost = Math.min(8, Math.max(0, airComboCount - 1));
    const freq = 440 * Math.pow(2, semitoneBoost / 12);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.24, now + 0.11);
    gain.gain.setValueAtTime(this.gainFor('ui', 0.11), now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playEventWarning(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [540, 720].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.85, now + i * 0.11 + 0.09);
      gain.gain.setValueAtTime(this.gainFor('events', 0.16), now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.11 + 0.11);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.12);
    });
  }

  public playTrainHorn(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Two blasts of a three-note chord, the second one longer.
    for (const [at, length] of [[0, 0.35], [0.5, 0.9]]) {
      for (const freq of [311, 370, 466]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + at);
        osc.frequency.linearRampToValueAtTime(freq * 0.97, now + at + length);
        gain.gain.setValueAtTime(0.0008, now + at);
        gain.gain.exponentialRampToValueAtTime(this.gainFor('events', 0.07), now + at + 0.04);
        gain.gain.setValueAtTime(this.gainFor('events', 0.07), now + at + length - 0.1);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + at + length);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + at);
        osc.stop(now + at + length + 0.02);
      }
    }
  }

  public playHit(intensity = 1, comboPitchBoost = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || this.activeHitVoices >= this.maxHitVoices) return;
    this.activeHitVoices += 1;
    const now = ctx.currentTime;
    const vol = this.gainFor('combat', Math.min(0.45, 0.2 + intensity * 0.1));
    const pitch = 1 + comboPitchBoost * 0.16;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime((150 + intensity * 40) * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.18);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain).connect(ctx.destination);
    osc.onended = () => {
      this.activeHitVoices = Math.max(0, this.activeHitVoices - 1);
    };
    osc.start(now);
    osc.stop(now + 0.21);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.exponentialRampToValueAtTime(260, now + 0.12);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(vol * 0.9, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(filter).connect(ng).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.15);
    }
  }

  public playHeavyCharge(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(310, now + 0.22);
    gain.gain.setValueAtTime(this.gainFor('combat', 0.14), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playWallSlam(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.32);
    sg.gain.setValueAtTime(this.gainFor('events', 0.42), now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    sub.connect(sg).connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.36);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(640, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.26);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(this.gainFor('events', 0.32), now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      src.connect(filter).connect(ng).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.3);
    }
  }

  public playProjectileFire(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(135, now + 0.16);
    gain.gain.setValueAtTime(this.gainFor('combat', 0.11), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playParry(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1320, 1975].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.18);
      gain.gain.setValueAtTime(this.gainFor('ui', 0.12 / (i + 1)), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    });
  }

  public playPickup(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523, 659, 784].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(this.gainFor('ui', 0.15), now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.22);
    });
  }

  public playShieldBreak(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [620, 440, 260].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.35, now + i * 0.045 + 0.22);
      gain.gain.setValueAtTime(this.gainFor('ui', 0.18), now + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.25);
    });
  }

  public playExplosion(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.45);
    sg.gain.setValueAtTime(this.gainFor('events', 0.45), now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    sub.connect(sg).connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.5);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(950, now);
      filter.frequency.exponentialRampToValueAtTime(110, now + 0.48);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(this.gainFor('events', 0.32), now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      src.connect(filter).connect(ng).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.55);
    }
  }

  public playKillCam(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bass = ctx.createOscillator();
    const gain = ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(160, now);
    bass.frequency.exponentialRampToValueAtTime(32, now + 0.58);
    gain.gain.setValueAtTime(this.gainFor('events', 0.5), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    bass.connect(gain).connect(ctx.destination);
    bass.start(now);
    bass.stop(now + 0.68);
  }

  public playRingOut(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.55);
    gain.gain.setValueAtTime(this.gainFor('events', 0.28), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.62);
    this.playExplosion();
  }

  public playSpecialBySpecies(speciesId: KaijuSpecies['speciesId']): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (speciesId === 'pyroclast') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(62, now + 0.28);
      gain.gain.setValueAtTime(this.gainFor('combat', 0.2), now);
    } else if (speciesId === 'mecha_kong') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.14);
      gain.gain.setValueAtTime(this.gainFor('combat', 0.14), now);
    } else if (speciesId === 'bramble_titan') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.18);
      gain.gain.setValueAtTime(this.gainFor('combat', 0.18), now);
    } else if (speciesId === 'frost_yeti') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1240, now);
      osc.frequency.exponentialRampToValueAtTime(360, now + 0.22);
      gain.gain.setValueAtTime(this.gainFor('combat', 0.17), now);
    } else if (speciesId === 'abyss_kraken') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(86, now + 0.26);
      gain.gain.setValueAtTime(this.gainFor('combat', 0.18), now);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.11);
      gain.gain.setValueAtTime(this.gainFor('combat', 0.13), now);
    }
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  public playElementalReaction(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [330, 660, 990].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 1 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.03);
      osc.frequency.exponentialRampToValueAtTime(f * 1.45, now + 0.28);
      gain.gain.setValueAtTime(this.gainFor('events', 0.16), now + idx * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.03);
      osc.stop(now + 0.34);
    });
  }

  public playOrbitalBeam(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1420, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.65);
    gain.gain.setValueAtTime(this.gainFor('events', 0.28), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.72);
    this.playExplosion();
  }

  /** A rising hum while the energy gathers. */
  public playBeamCharge(seconds: number): void {
    this.playBeamTone('sine', 90, 620, seconds, 0.2);
  }

  /** The roar of a beam for as long as it can last. */
  public playBeamFire(seconds: number): void {
    this.playBeamTone('sawtooth', 210, 120, seconds, 0.13);
    this.playBeamTone('square', 58, 46, seconds, 0.1);
  }

  private playBeamTone(type: OscillatorType, from: number, to: number, seconds: number, volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(to, now + seconds);
    gain.gain.setValueAtTime(this.gainFor('combat', volume), now);
    gain.gain.setValueAtTime(this.gainFor('combat', volume), now + seconds * 0.85);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  public playStatusTick(kind: 'burn' | 'poison' | 'shock' | 'freeze' | 'ink'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'shock' ? 'square' : kind === 'freeze' ? 'sine' : 'triangle';
    const startFreq =
      kind === 'shock' ? 680 : kind === 'freeze' ? 1120 : kind === 'ink' ? 155 : kind === 'burn' ? 280 : 210;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(kind === 'freeze' ? 620 : 120, now + 0.08);
    gain.gain.setValueAtTime(this.gainFor('combat', 0.06), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playFinisher(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.55);
    sg.gain.setValueAtTime(this.gainFor('events', 0.36), now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    sub.connect(sg).connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.6);

    const chime = ctx.createOscillator();
    const cg = ctx.createGain();
    chime.type = 'triangle';
    chime.frequency.setValueAtTime(520, now);
    chime.frequency.exponentialRampToValueAtTime(1040, now + 0.16);
    cg.gain.setValueAtTime(this.gainFor('ui', 0.22), now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    chime.connect(cg).connect(ctx.destination);
    chime.start(now);
    chime.stop(now + 0.34);
  }

  public playBuildingCollapse(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const rumble = ctx.createOscillator();
    const rg = ctx.createGain();
    rumble.type = 'sawtooth';
    rumble.frequency.setValueAtTime(78, now);
    rumble.frequency.exponentialRampToValueAtTime(22, now + 0.95);
    rg.gain.setValueAtTime(this.gainFor('events', 0.32), now);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    rumble.connect(rg).connect(ctx.destination);
    rumble.start(now);
    rumble.stop(now + 1.02);
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, now);
      filter.frequency.exponentialRampToValueAtTime(95, now + 0.6);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(this.gainFor('events', 0.28), now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      src.connect(filter).connect(ng).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.62);
    }
  }

  public playCountdownTick(isGo: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isGo ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 660 : 420, now);
    if (isGo) osc.frequency.exponentialRampToValueAtTime(880, now + 0.16);
    gain.gain.setValueAtTime(this.gainFor('ui', isGo ? 0.22 : 0.14), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.34 : 0.16));
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isGo ? 0.36 : 0.18));
  }

  public playClash(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [520, 1040, 1560].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + 0.34);
      gain.gain.setValueAtTime(this.gainFor('events', 0.16 / (i + 1)), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    });
    this.playWallSlam();
  }

  public playRoar(speciesId: KaijuSpecies['speciesId'], intensity = 1.0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0.5, Math.min(1.6, intensity));
    const dur = speciesId === 'abyss_kraken' || speciesId === 'bramble_titan' ? 0.72 : 0.58;
    const baseGain = this.gainFor('combat', Math.min(0.32, 0.19 * clamped));

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const formant = ctx.createBiquadFilter();
    const masterGain = ctx.createGain();
    formant.type = 'bandpass';
    formant.Q.value = speciesId === 'mecha_kong' ? 3.2 : speciesId === 'cyber_drake' ? 2.4 : 1.6;

    if (speciesId === 'mecha_kong') {
      // Metallic gorilla turbine roar
      oscA.type = 'sawtooth';
      oscB.type = 'square';
      oscA.frequency.setValueAtTime(165, now);
      oscA.frequency.exponentialRampToValueAtTime(86, now + dur);
      oscB.frequency.setValueAtTime(332, now);
      oscB.frequency.linearRampToValueAtTime(162, now + dur);
      formant.frequency.setValueAtTime(620, now);
      formant.frequency.exponentialRampToValueAtTime(280, now + dur);
    } else if (speciesId === 'cyber_drake') {
      // Piercing plasma-draconic screech
      oscA.type = 'sawtooth';
      oscB.type = 'triangle';
      oscA.frequency.setValueAtTime(480, now);
      oscA.frequency.exponentialRampToValueAtTime(145, now + dur);
      oscB.frequency.setValueAtTime(720, now);
      oscB.frequency.exponentialRampToValueAtTime(260, now + dur);
      formant.frequency.setValueAtTime(1650, now);
      formant.frequency.exponentialRampToValueAtTime(580, now + dur);
    } else if (speciesId === 'bramble_titan') {
      // Deep earthen wooden horn bellow
      oscA.type = 'triangle';
      oscB.type = 'sawtooth';
      oscA.frequency.setValueAtTime(92, now);
      oscA.frequency.linearRampToValueAtTime(56, now + dur);
      oscB.frequency.setValueAtTime(138, now);
      oscB.frequency.linearRampToValueAtTime(78, now + dur);
      formant.frequency.setValueAtTime(340, now);
      formant.frequency.exponentialRampToValueAtTime(165, now + dur);
    } else if (speciesId === 'frost_yeti') {
      // Glacial alpine howl dropping to a heavy growl
      oscA.type = 'sawtooth';
      oscB.type = 'sine';
      oscA.frequency.setValueAtTime(265, now);
      oscA.frequency.exponentialRampToValueAtTime(360, now + dur * 0.25);
      oscA.frequency.exponentialRampToValueAtTime(84, now + dur);
      oscB.frequency.setValueAtTime(520, now);
      oscB.frequency.exponentialRampToValueAtTime(160, now + dur);
      formant.frequency.setValueAtTime(980, now);
      formant.frequency.exponentialRampToValueAtTime(310, now + dur);
    } else if (speciesId === 'abyss_kraken') {
      // Sub-aquatic leviathan horn resonance
      oscA.type = 'triangle';
      oscB.type = 'sawtooth';
      oscA.frequency.setValueAtTime(118, now);
      oscA.frequency.exponentialRampToValueAtTime(44, now + dur);
      oscB.frequency.setValueAtTime(176, now);
      oscB.frequency.exponentialRampToValueAtTime(66, now + dur);
      formant.frequency.setValueAtTime(420, now);
      formant.frequency.exponentialRampToValueAtTime(125, now + dur);
    } else {
      // Pyroclast molten volcanic bellow
      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      oscA.frequency.setValueAtTime(132, now);
      oscA.frequency.exponentialRampToValueAtTime(48, now + dur);
      oscB.frequency.setValueAtTime(196, now);
      oscB.frequency.exponentialRampToValueAtTime(72, now + dur);
      formant.frequency.setValueAtTime(540, now);
      formant.frequency.exponentialRampToValueAtTime(190, now + dur);
    }

    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(baseGain, now + 0.055);
    masterGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    oscA.connect(formant);
    oscB.connect(formant);
    formant.connect(masterGain).connect(ctx.destination);
    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + dur + 0.03);
    oscB.stop(now + dur + 0.03);

    // Subtle sub-bass chest rumble
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(82, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + dur);
    sg.gain.setValueAtTime(baseGain * 0.72, now);
    sg.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    sub.connect(sg).connect(ctx.destination);
    sub.start(now);
    sub.stop(now + dur + 0.03);

    // Breath gravel texture
    if (this.noiseBuffer) {
      const breath = ctx.createBufferSource();
      breath.buffer = this.noiseBuffer;
      const bf = ctx.createBiquadFilter();
      bf.type = 'bandpass';
      bf.frequency.setValueAtTime(speciesId === 'frost_yeti' || speciesId === 'cyber_drake' ? 1400 : 680, now);
      bf.frequency.exponentialRampToValueAtTime(220, now + dur);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(baseGain * 0.52, now);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      breath.connect(bf).connect(ng).connect(ctx.destination);
      breath.start(now);
      breath.stop(now + dur + 0.03);
    }
  }
}
