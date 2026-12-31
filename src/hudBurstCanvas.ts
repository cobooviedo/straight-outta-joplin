export interface PopBurst {
  text: string;
  color: string;
  x: number;
  y: number;
  bornAt: number;
  durationMs: number;
  angle: number;
}

/**
 * Lightweight transparent overlay canvas solely for crisp 600ms comic POP bursts
 * (BOOST!, CRASH!, AIR TIME!, HONK!, DING!, 2010!, 2026!, VISIT!) + boost speed lines.
 */
export class HudBurstCanvas {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 1;
  private height = 1;
  private lastBoostPopAt = 0;
  private readonly bursts: PopBurst[] = [];
  private readonly speedLines: Array<{ angle: number; r: number; len: number; w: number; spd: number; color: string }> = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D context unavailable');
    this.ctx = context;
    this.resize();
    window.addEventListener('resize', () => this.resize());

    for (let i = 0; i < 34; i++) {
      this.speedLines.push({
        angle: (Math.PI * 2 * i) / 34 + (Math.random() - 0.5) * 0.14,
        r: 0.34 + Math.random() * 0.52,
        len: 60 + Math.random() * 120,
        w: 1.5 + Math.random() * 2.8,
        spd: 0.8 + Math.random() * 1.1,
        color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#ffbe0b' : '#ff006e',
      });
    }
  }

  public resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public trigger(text: string, color = '#ffbe0b', normX = 0.5, normY = 0.34): void {
    const now = performance.now();
    if (text === 'BOOST!' && now - this.lastBoostPopAt < 500) return;
    if (text === 'BOOST!') this.lastBoostPopAt = now;
    if (this.bursts.length >= 2) this.bursts.shift();
    this.bursts.push({
      text,
      color,
      x: normX,
      y: normY,
      bornAt: now,
      durationMs: 600,
      angle: (Math.random() - 0.5) * 0.2,
    });
  }

  public render(dtSec: number, isBoosting: boolean, isSlowMo: boolean): void {
    const now = performance.now();
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // Subtle slow-motion cinematic letterbox tint edge
    if (isSlowMo) {
      const grad = ctx.createRadialGradient(
        this.width * 0.5, this.height * 0.5, this.height * 0.25,
        this.width * 0.5, this.height * 0.5, Math.max(this.width, this.height) * 0.65,
      );
      grad.addColorStop(0, 'rgba(255,190,11,0)');
      grad.addColorStop(1, 'rgba(255,0,110,0.22)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    if (isBoosting) {
      const cx = this.width * 0.5;
      const cy = this.height * 0.46;
      const maxR = Math.hypot(cx, cy);
      ctx.save();
      ctx.globalAlpha = 0.55;
      for (const l of this.speedLines) {
        l.r += l.spd * 2.1 * dtSec;
        if (l.r > 1.2) l.r = 0.34 + Math.random() * 0.14;
        const r1 = maxR * l.r;
        const r2 = r1 + l.len;
        ctx.strokeStyle = l.color;
        ctx.lineWidth = l.w;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(l.angle) * r1, cy + Math.sin(l.angle) * r1);
        ctx.lineTo(cx + Math.cos(l.angle) * r2, cy + Math.sin(l.angle) * r2);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      const elapsed = now - b.bornAt;
      if (elapsed >= b.durationMs) {
        this.bursts.splice(i, 1);
        continue;
      }
      const p = elapsed / b.durationMs;
      const scale = p < 0.18 ? 0.55 + (p / 0.18) * 0.6 : 1.15 - (p - 0.18) * 0.25;
      const alpha = p < 0.62 ? 1 : 1 - (p - 0.62) / 0.38;

      ctx.save();
      ctx.translate(this.width * b.x, this.height * b.y - p * 30);
      ctx.rotate(b.angle);
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.max(0, alpha);

      const spikes = 12;
      ctx.beginPath();
      for (let s = 0; s < spikes * 2; s++) {
        const r = s % 2 === 0 ? 70 : 44;
        const a = (Math.PI * 2 * s) / (spikes * 2);
        if (s === 0) ctx.moveTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.72);
        else ctx.lineTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.72);
      }
      ctx.closePath();
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0a0c14';
      ctx.stroke();

      ctx.font = '900 26px "Impact", "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#0a0c14';
      ctx.strokeText(b.text, 0, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(b.text, 0, 1);
      ctx.restore();
    }
  }
}
