interface ComicBurst {
  text: string;
  color: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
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
  private boosts = 0; // smoothed 0..1
  private speedIntensity = 0; // smoothed 0..1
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

    for (let i = 0; i < 42; i++) {
      this.speedLines.push({
        angle: (Math.PI * 2 * i) / 42 + (Math.random() - 0.5) * 0.12,
        radius: 0.28 + Math.random() * 0.55,
        length: 60 + Math.random() * 140,
        width: 1.5 + Math.random() * 3.5,
        speed: 0.65 + Math.random() * 1.1,
        hue: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#ffbe0b' : '#ff006e',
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

  public triggerBurst(text: string, color = '#ffbe0b', normX = 0.5, normY = 0.34): void {
    this.bursts.push({
      text,
      color,
      x: normX,
      y: normY,
      life: 0,
      maxLife: 0.72,
      angle: (Math.random() - 0.5) * 0.26,
    });
  }

  public render(dtSec: number, boosting: boolean, moving: boolean, isVan: boolean): void {
    this.isVan = isVan;
    const targetBoost = boosting ? 1 : 0;
    const targetSpeed = boosting ? 1 : moving ? (isVan ? 0.42 : 0.16) : 0;

    this.boosts += (targetBoost - this.boosts) * Math.min(1, dtSec * 8);
    this.speedIntensity += (targetSpeed - this.speedIntensity) * Math.min(1, dtSec * 6);

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (this.speedIntensity > 0.04) {
      this.drawSpeedLines(dtSec, this.speedIntensity);
    }

    if (this.boosts > 0.03 && this.isVan) {
      this.drawEdgeFlames(performance.now() * 0.001, this.boosts);
    }

    this.drawBursts(dtSec);
  }

  private drawSpeedLines(dtSec: number, intensity: number): void {
    const ctx = this.ctx;
    const cx = this.width * 0.5;
    const cy = this.height * 0.46;
    const maxR = Math.hypot(cx, cy);

    ctx.save();
    ctx.globalAlpha = Math.min(0.85, intensity * 0.72);

    for (const line of this.speedLines) {
      line.radius += line.speed * (0.55 + intensity * 1.45) * dtSec;
      if (line.radius > 1.18) {
        line.radius = 0.26 + Math.random() * 0.14;
        line.angle += (Math.random() - 0.5) * 0.08;
      }

      const innerR = maxR * line.radius;
      const outerR = innerR + line.length * (0.4 + intensity * 0.9);
      const x1 = cx + Math.cos(line.angle) * innerR;
      const y1 = cy + Math.sin(line.angle) * innerR;
      const x2 = cx + Math.cos(line.angle) * outerR;
      const y2 = cy + Math.sin(line.angle) * outerR;

      ctx.strokeStyle = intensity > 0.65 ? line.hue : '#ffffff';
      ctx.lineWidth = line.width * (0.65 + intensity * 0.7);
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
    const flamesPerSide = 9;

    const drawTongue = (x: number, y: number, len: number, width: number, dirX: number, dirY: number, phase: number): void => {
      const wobble = Math.sin(timeSec * 28 + phase) * 10;
      const tipX = x + dirX * len + dirY * wobble;
      const tipY = y + dirY * len + dirX * wobble;
      const perpX = -dirY * width;
      const perpY = dirX * width;

      // Outer ink-outlined flame
      ctx.beginPath();
      ctx.moveTo(x - perpX, y - perpY);
      ctx.quadraticCurveTo(x + dirX * len * 0.55 - perpX * 0.6, y + dirY * len * 0.55 - perpY * 0.6, tipX, tipY);
      ctx.quadraticCurveTo(x + dirX * len * 0.55 + perpX * 0.6, y + dirY * len * 0.55 + perpY * 0.6, x + perpX, y + perpY);
      ctx.closePath();
      ctx.fillStyle = phase % 2 === 0 ? '#ff006e' : '#fb5607';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#111111';
      ctx.stroke();

      // Inner bright core
      ctx.beginPath();
      ctx.moveTo(x - perpX * 0.52, y - perpY * 0.52);
      ctx.lineTo(x + dirX * len * 0.62 + dirY * wobble * 0.5, y + dirY * len * 0.62 + dirX * wobble * 0.5);
      ctx.lineTo(x + perpX * 0.52, y + perpY * 0.52);
      ctx.closePath();
      ctx.fillStyle = '#ffbe0b';
      ctx.fill();
    };

    ctx.save();
    ctx.globalAlpha = Math.min(0.95, strength);

    for (let i = 0; i < flamesPerSide; i++) {
      const t = (i + 0.5) / flamesPerSide;
      const flicker = 0.72 + 0.48 * Math.abs(Math.sin(timeSec * 19 + i * 1.9));
      const len = (72 + 65 * strength) * flicker;
      const spread = 24 + 14 * (i % 2);
      // Left edge flames
      drawTongue(-6, h * t, len, spread, 1, 0, i * 1.7);
      // Right edge flames
      drawTongue(w + 6, h * t, len, spread, -1, 0, i * 2.1 + 1);
    }

    // Bottom booster glow
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.96, 20, w * 0.5, h * 0.96, Math.max(w, h) * 0.55);
    grad.addColorStop(0, `rgba(255, 190, 11, ${0.42 * strength})`);
    grad.addColorStop(0.45, `rgba(255, 0, 110, ${0.22 * strength})`);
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
      const popScale = p < 0.18 ? 0.55 + (p / 0.18) * 0.65 : 1.2 - (p - 0.18) * 0.25;
      const alpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;

      ctx.save();
      ctx.translate(this.width * b.x, this.height * b.y - p * 26);
      ctx.rotate(b.angle);
      ctx.scale(popScale, popScale);
      ctx.globalAlpha = Math.max(0, alpha);

      // Jagged comic starburst polygon
      const spikes = 12;
      ctx.beginPath();
      for (let s = 0; s < spikes * 2; s++) {
        const r = s % 2 === 0 ? 74 : 46;
        const a = (Math.PI * 2 * s) / (spikes * 2);
        const px = Math.cos(a) * r * 1.28;
        const py = Math.sin(a) * r * 0.76;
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
