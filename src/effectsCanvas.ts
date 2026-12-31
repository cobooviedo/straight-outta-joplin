interface ComicBurst {
  text: string;
  color: string;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  angle: number;
}

interface SpeedLine {
  angle: number;
  radius: number;
  length: number;
  width: number;
  speed: number;
  hue: string;
}

export class EffectsCanvas {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 1;
  private height = 1;
  private boosts = 0;
  private speedIntensity = 0;
  private stepImpulse = 0; // Punchy burst triggered on each W forward step
  private isVan = false;
  private readonly bursts: ComicBurst[] = [];
  private readonly speedLines: SpeedLine[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('2D canvas context unavailable');
    }
    this.ctx = context;
    this.resize();
    window.addEventListener('resize', () => this.resize());

    for (let i = 0; i < 46; i++) {
      this.speedLines.push({
        angle: (Math.PI * 2 * i) / 46 + (Math.random() - 0.5) * 0.12,
        radius: 0.3 + Math.random() * 0.56,
        length: 62 + Math.random() * 145,
        width: 1.5 + Math.random() * 3.4,
        speed: 0.72 + Math.random() * 1.15,
        hue: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#00f5d4' : '#ffbe0b',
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

  /** Fires a punchy radial speed-line burst whenever stepping forward between Street View nodes. */
  public triggerStepImpulse(strength = 0.62): void {
    this.stepImpulse = Math.max(this.stepImpulse, strength);
  }

  public triggerBurst(text: string, color = '#ffbe0b', normX = 0.5, normY = 0.32): void {
    this.bursts.push({
      text,
      color,
      x: normX,
      y: normY,
      life: 0,
      maxLife: 0.68,
      angle: (Math.random() - 0.5) * 0.24,
    });
  }

  public render(dtSec: number, boosting: boolean, moving: boolean, isVan: boolean): void {
    this.isVan = isVan;
    this.stepImpulse = Math.max(0, this.stepImpulse - dtSec * 2.2);

    const targetBoost = boosting ? 1 : 0;
    const baseMoveSpeed = moving ? (isVan ? 0.38 : 0.16) : 0;
    const targetSpeed = Math.min(1, Math.max(targetBoost, baseMoveSpeed, this.stepImpulse));

    this.boosts += (targetBoost - this.boosts) * Math.min(1, dtSec * 9);
    this.speedIntensity += (targetSpeed - this.speedIntensity) * Math.min(1, dtSec * 10);

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (this.speedIntensity > 0.04) {
      this.drawSpeedLines(dtSec, this.speedIntensity, boosting);
    }

    if (this.boosts > 0.03 && this.isVan) {
      this.drawEdgeFlames(performance.now() * 0.001, this.boosts);
    }

    this.drawBursts(dtSec);
  }

  private drawSpeedLines(dtSec: number, intensity: number, boosting: boolean): void {
    const ctx = this.ctx;
    const cx = this.width * 0.5;
    const cy = this.height * 0.44;
    const maxR = Math.hypot(cx, cy);

    ctx.save();
    ctx.globalAlpha = Math.min(0.82, intensity * (boosting ? 0.78 : 0.48));

    for (const line of this.speedLines) {
      line.radius += line.speed * (0.65 + intensity * 1.55) * dtSec;
      if (line.radius > 1.2) {
        line.radius = 0.32 + Math.random() * 0.14;
        line.angle += (Math.random() - 0.5) * 0.08;
      }

      const innerR = maxR * line.radius;
      const outerR = innerR + line.length * (0.42 + intensity * 0.85);
      const x1 = cx + Math.cos(line.angle) * innerR;
      const y1 = cy + Math.sin(line.angle) * innerR;
      const x2 = cx + Math.cos(line.angle) * outerR;
      const y2 = cy + Math.sin(line.angle) * outerR;

      ctx.strokeStyle = boosting ? (line.width > 3.2 ? '#ff006e' : '#ffbe0b') : line.hue;
      ctx.lineWidth = line.width * (0.55 + intensity * 0.65);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawEdgeFlames(timeSec: number, strength: number): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const flamesPerSide = 8;

    const drawTongue = (x: number, y: number, len: number, width: number, dirX: number, dirY: number, phase: number): void => {
      const wobble = Math.sin(timeSec * 28 + phase) * 9;
      const tipX = x + dirX * len + dirY * wobble;
      const tipY = y + dirY * len + dirX * wobble;
      const perpX = -dirY * width;
      const perpY = dirX * width;

      ctx.beginPath();
      ctx.moveTo(x - perpX, y - perpY);
      ctx.quadraticCurveTo(x + dirX * len * 0.55 - perpX * 0.6, y + dirY * len * 0.55 - perpY * 0.6, tipX, tipY);
      ctx.quadraticCurveTo(x + dirX * len * 0.55 + perpX * 0.6, y + dirY * len * 0.55 + perpY * 0.6, x + perpX, y + perpY);
      ctx.closePath();
      ctx.fillStyle = Math.floor(phase) % 2 === 0 ? '#ff006e' : '#fb5607';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#111111';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x - perpX * 0.5, y - perpY * 0.5);
      ctx.lineTo(x + dirX * len * 0.6 + dirY * wobble * 0.5, y + dirY * len * 0.6 + dirX * wobble * 0.5);
      ctx.lineTo(x + perpX * 0.5, y + perpY * 0.5);
      ctx.closePath();
      ctx.fillStyle = '#ffbe0b';
      ctx.fill();
    };

    ctx.save();
    ctx.globalAlpha = Math.min(0.92, strength);

    for (let i = 0; i < flamesPerSide; i++) {
      const t = (i + 0.5) / flamesPerSide;
      const flicker = 0.72 + 0.48 * Math.abs(Math.sin(timeSec * 20 + i * 1.9));
      const len = (62 + 58 * strength) * flicker;
      const spread = 22 + 12 * (i % 2);
      drawTongue(-6, h * t, len, spread, 1, 0, i * 1.7);
      drawTongue(w + 6, h * t, len, spread, -1, 0, i * 2.1 + 1);
    }

    const grad = ctx.createRadialGradient(w * 0.5, h * 0.96, 16, w * 0.5, h * 0.96, Math.max(w, h) * 0.48);
    grad.addColorStop(0, `rgba(255, 190, 11, ${0.36 * strength})`);
    grad.addColorStop(0.5, `rgba(255, 0, 110, ${0.18 * strength})`);
    grad.addColorStop(1, 'rgba(255, 0, 110, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();
  }

  private drawBursts(dtSec: number): void {
    const ctx = this.ctx;
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life += dtSec;
      if (b.life >= b.maxLife) {
        this.bursts.splice(i, 1);
        continue;
      }

      const p = b.life / b.maxLife;
      const popScale = p < 0.16 ? 0.55 + (p / 0.16) * 0.65 : 1.2 - (p - 0.16) * 0.25;
      const alpha = p < 0.68 ? 1 : 1 - (p - 0.68) / 0.32;

      ctx.save();
      ctx.translate(this.width * b.x, this.height * b.y - p * 26);
      ctx.rotate(b.angle);
      ctx.scale(popScale, popScale);
      ctx.globalAlpha = Math.max(0, alpha);

      const spikes = 12;
      ctx.beginPath();
      for (let s = 0; s < spikes * 2; s++) {
        const r = s % 2 === 0 ? 72 : 44;
        const a = (Math.PI * 2 * s) / (spikes * 2);
        const px = Math.cos(a) * r * 1.28;
        const py = Math.sin(a) * r * 0.74;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#111111';
      ctx.stroke();

      ctx.font = '900 28px "Impact", "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#111111';
      ctx.strokeText(b.text, 0, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(b.text, 0, 1);

      ctx.restore();
    }
  }
}
