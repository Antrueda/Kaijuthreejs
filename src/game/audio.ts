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

  public playRoar(speciesId: KaijuSpecies['speciesId']): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (speciesId === 'mecha_kong') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.linearRampToValueAtTime(92, now + 0.38);
    } else if (speciesId === 'cyber_drake') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.42);
    } else if (speciesId === 'bramble_titan') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(105, now);
      osc.frequency.linearRampToValueAtTime(64, now + 0.48);
    } else if (speciesId === 'frost_yeti') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(72, now + 0.5);
    } else if (speciesId === 'abyss_kraken') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(132, now);
      osc.frequency.linearRampToValueAtTime(52, now + 0.52);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.46);
    }
    gain.gain.setValueAtTime(this.gainFor('combat', 0.2), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.54);
  }
}
