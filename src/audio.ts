export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private footLeft = true;

  // Continuous Rocket Boost nodes
  private boostGain: GainNode | null = null;
  private boostNoiseSrc: AudioBufferSourceNode | null = null;
  private boostOsc: OscillatorNode | null = null;
  private boostFilter: BiquadFilterNode | null = null;
  private boosting = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.boosting) {
      this.stopRocketBoost();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.0);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Slightly warm pink-ish/brown blend
      lastOut = (lastOut + 0.08 * white) / 1.08;
      data[i] = Math.max(-1, Math.min(1, white * 0.55 + lastOut * 1.4));
    }
    return buffer;
  }

  public playFootstep(sprint = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const sidePitch = this.footLeft ? 1.0 : 0.9;
    this.footLeft = !this.footLeft;

    // Heel thud
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((sprint ? 128 : 102) * sidePitch, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.08);
    oscGain.gain.setValueAtTime(sprint ? 0.16 : 0.11, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(oscGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);

    // Asphalt grit scuff
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime((sprint ? 950 : 720) * sidePitch, now);
    filter.Q.setValueAtTime(1.1, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(sprint ? 0.08 : 0.05, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(now, Math.random() * 1.2, 0.09);
  }

  public playScooterKick(boost = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // Kick-push scrape
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(boost ? 680 : 520, now);
    filter.frequency.exponentialRampToValueAtTime(1400, now + 0.12);
    filter.Q.setValueAtTime(1.4, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(boost ? 0.12 : 0.09, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now, Math.random() * 0.8, 0.2);

    // Polyurethane wheel roll hum
    const hum = ctx.createOscillator();
    const humGain = ctx.createGain();
    hum.type = 'sine';
    hum.frequency.setValueAtTime(boost ? 140 : 105, now);
    hum.frequency.linearRampToValueAtTime(boost ? 195 : 138, now + 0.24);
    humGain.gain.setValueAtTime(0.04, now);
    humGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    hum.connect(humGain).connect(ctx.destination);
    hum.start(now);
    hum.stop(now + 0.3);
  }

  public playBikeClick(boost = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clicks = boost ? 5 : 3;
    const spacing = boost ? 0.045 : 0.065;

    for (let i = 0; i < clicks; i++) {
      const t = now + i * spacing;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(2150 + i * 70, t);
      osc.frequency.exponentialRampToValueAtTime(800, t + 0.015);
      gain.gain.setValueAtTime(0.025, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.018);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.02);
    }
  }

  public playBikeBell(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const ring = (offset: number): void => {
      const partials = [
        { f: 1568, g: 0.12, d: 0.52 },
        { f: 3136, g: 0.06, d: 0.34 },
        { f: 4210, g: 0.035, d: 0.22 },
      ];
      for (const p of partials) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.f, now + offset);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.linearRampToValueAtTime(p.g, now + offset + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + offset + p.d);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + p.d + 0.02);
      }
    };

    ring(0);
    ring(0.11);
  }

  public playVanCruise(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Groovy retro engine pulse
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(64, now);
    osc.frequency.linearRampToValueAtTime(84, now + 0.14);
    osc.frequency.linearRampToValueAtTime(68, now + 0.28);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playVanHorn(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const honk = (start: number, duration: number): void => {
      // Classic dual-tone brassy van horn (F4 + A4ish minor-ish honk)
      const freqs = [349, 440];
      for (const freq of freqs) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, start);
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(freq * 2.1, start);
        filter.Q.setValueAtTime(1.5, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.095, start + 0.02);
        gain.gain.setValueAtTime(0.08, start + duration - 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.connect(filter).connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration + 0.02);
      }
    };

    honk(now, 0.22);
    honk(now + 0.28, 0.34);
  }

  public startRocketBoost(): void {
    if (this.boosting) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    this.boosting = true;
    const now = ctx.currentTime;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(0.22, now + 0.14);
    masterGain.connect(ctx.destination);

    // Thruster roar noise
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(180, now);
    filter.frequency.exponentialRampToValueAtTime(640, now + 0.35);
    filter.Q.setValueAtTime(0.9, now);

    // Turbine whine
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(72, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.45);
    oscGain.gain.setValueAtTime(0.28, now);

    noise.connect(filter).connect(masterGain);
    osc.connect(oscGain).connect(filter);
    noise.start(now);
    osc.start(now);

    this.boostGain = masterGain;
    this.boostNoiseSrc = noise;
    this.boostOsc = osc;
    this.boostFilter = filter;
  }

  public stopRocketBoost(): void {
    if (!this.boosting) return;
    this.boosting = false;

    const ctx = this.ctx;
    const gain = this.boostGain;
    const noise = this.boostNoiseSrc;
    const osc = this.boostOsc;
    const filter = this.boostFilter;

    this.boostGain = null;
    this.boostNoiseSrc = null;
    this.boostOsc = null;
    this.boostFilter = null;

    if (!ctx || !gain) return;
    const now = ctx.currentTime;
    try {
      filter?.frequency.cancelScheduledValues(now);
      filter?.frequency.exponentialRampToValueAtTime(120, now + 0.22);
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.06);
      window.setTimeout(() => {
        try {
          noise?.stop();
          osc?.stop();
          noise?.disconnect();
          osc?.disconnect();
          filter?.disconnect();
          gain.disconnect();
        } catch {
          // Already stopped.
        }
      }, 300);
    } catch {
      // Ignore teardown errors.
    }
  }

  public playEraWarp(to2010: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    if (to2010) {
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.28);
    } else {
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.28);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  public playTeleportWhoosh(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(1900, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.32);
    filter.Q.setValueAtTime(2.0, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now, 0, 0.36);
  }

  public playLandmarkFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, i) => {
      const t = now + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  public playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.14);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playCrash(intensity = 1): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const vol = Math.min(1, Math.max(0.25, intensity));

    // Metallic crunch burst
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + 0.28);
    filter.Q.setValueAtTime(1.1, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.24 * vol, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(now, Math.random() * 0.6, 0.34);

    // Sub impact thump
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    oGain.gain.setValueAtTime(0.22 * vol, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(oGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playSlowMoWhoosh(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.55);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.65);
  }
}
