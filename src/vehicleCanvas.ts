import type { MapHudState, TraversalModeId } from './types';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  bornAt: number;
  lifeMs: number;
  color: string;
  kind: 'smoke' | 'spark' | 'skid';
}

interface ComicBurst {
  text: string;
  color: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  bornAt: number;
  durationMs: number; // Strictly 600ms so pops NEVER stick on screen!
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

/**
 * Crisp high-DPI HTML5 Canvas rendering:
 * - Lower-center stylized vehicle chase sprites (Walk, Kick Scooter, Cruiser Bike, Giant Rocket Ship Cargo Hippy Van)
 * - Drift tire marks, exhaust smoke, sparks, and Rocket Boost flames
 * - Strictly timestamp-expiring comic pops (never get stuck!)
 */
export class VehicleEffectsCanvas {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 1;
  private height = 1;
  private animPhase = 0;
  private lastBurstAt = 0;
  private particles: Particle[] = [];
  private bursts: ComicBurst[] = [];
  private speedLines: SpeedLine[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas context unavailable');
    this.ctx = context;
    this.resize();
    window.addEventListener('resize', () => this.resize());

    for (let i = 0; i < 38; i++) {
      this.speedLines.push({
        angle: (Math.PI * 2 * i) / 38 + (Math.random() - 0.5) * 0.14,
        radius: 0.3 + Math.random() * 0.55,
        length: 55 + Math.random() * 120,
        width: 1.5 + Math.random() * 3,
        speed: 0.75 + Math.random() * 1.15,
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

  public triggerBurst(text: string, color = '#ffbe0b', normX = 0.5, normY = 0.38): void {
    const now = performance.now();
    // Prevent rapid-spam stacking on held keys
    if (text === 'BOOST!' && now - this.lastBurstAt < 450) return;
    this.lastBurstAt = now;

    // Keep max 2 active bursts so screen stays super crisp
    if (this.bursts.length >= 2) this.bursts.shift();
    this.bursts.push({
      text,
      color,
      x: normX,
      y: normY,
      bornAt: now,
      durationMs: 600,
      angle: (Math.random() - 0.5) * 0.22,
    });
  }

  public render(dtSec: number, mode: TraversalModeId, hud: MapHudState): void {
    const now = performance.now();
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    this.animPhase += dtSec * (3.2 + hud.speedMph * 0.26);

    // Anchor vehicle crisply in lower-center of the tilted 3D map perspective
    const cx = this.width * 0.5;
    const cy = this.height * 0.72;
    const liftPx = hud.jumpHeight * 42;
    const shakeX = hud.isBoosting ? (Math.random() - 0.5) * 4.5 : 0;
    const shakeY = hud.isBoosting ? (Math.random() - 0.5) * 3.5 : 0;

    // Radial speed lines during Rocket Boost or high speed
    const speedIntensity = hud.isBoosting ? 1 : hud.speedMph > 40 ? 0.35 : 0;
    if (speedIntensity > 0.05) {
      this.drawSpeedLines(dtSec, speedIntensity, hud.isBoosting);
    }

    // Spawn drift skidmarks & Rocket Boost exhaust particles
    if (hud.isDrifting && hud.isMoving && (mode === 'van' || mode === 'bike')) {
      const wheelSpread = mode === 'van' ? 24 : 4;
      this.particles.push(
        { x: cx - wheelSpread, y: cy + 28, vx: -hud.steerNormalized * 16, vy: 120, size: mode === 'van' ? 6 : 3, bornAt: now, lifeMs: 420, color: 'rgba(15,18,26,0.52)', kind: 'skid' },
        { x: cx + wheelSpread, y: cy + 28, vx: -hud.steerNormalized * 16, vy: 120, size: mode === 'van' ? 6 : 3, bornAt: now, lifeMs: 420, color: 'rgba(15,18,26,0.52)', kind: 'skid' },
      );
      if (Math.random() < 0.75) {
        this.particles.push({
          x: cx + (Math.random() - 0.5) * 40,
          y: cy + 28,
          vx: (Math.random() - 0.5) * 45,
          vy: 55 + Math.random() * 55,
          size: 8 + Math.random() * 10,
          bornAt: now,
          lifeMs: 480,
          color: 'rgba(241,245,249,0.6)',
          kind: 'smoke',
        });
      }
    }

    if (hud.isBoosting && mode === 'van') {
      for (let i = 0; i < 2; i++) {
        this.particles.push({
          x: cx + (Math.random() - 0.5) * 18,
          y: cy + 38,
          vx: (Math.random() - 0.5) * 40,
          vy: 160 + Math.random() * 120,
          size: 7 + Math.random() * 12,
          bornAt: now,
          lifeMs: 320,
          color: i % 2 === 0 ? '#ffbe0b' : '#ff006e',
          kind: 'spark',
        });
      }
    }

    // Cap particle buffer
    if (this.particles.length > 120) {
      this.particles.splice(0, this.particles.length - 120);
    }

    this.drawParticles(now, dtSec);

    // Draw crisp vehicle sprite
    ctx.save();
    ctx.translate(cx + shakeX, cy + shakeY);

    // Grounded contact shadow stays on road when hopping!
    const shadowScale = Math.max(0.55, 1 - hud.jumpHeight * 0.45);
    ctx.fillStyle = 'rgba(10, 12, 20, 0.36)';
    ctx.beginPath();
    const srX = mode === 'van' ? 42 : mode === 'bike' ? 20 : 18;
    const srY = mode === 'van' ? 56 : mode === 'bike' ? 28 : 16;
    ctx.ellipse(0, 10, srX * shadowScale, srY * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Vehicle body lifted by jumpHeight and tilted cleanly into turns/drifts
    const tiltDeg = hud.steerNormalized * (mode === 'bike' ? 14 : mode === 'scooter' ? 10 : 7) + hud.slipAngleDeg * 0.55;
    ctx.translate(0, -liftPx);
    ctx.rotate((tiltDeg * Math.PI) / 180);

    switch (mode) {
      case 'walk':
        this.drawWalker(ctx, hud);
        break;
      case 'scooter':
        this.drawScooter(ctx, hud);
        break;
      case 'bike':
        this.drawBike(ctx, hud);
        break;
      case 'van':
        this.drawRocketVan(ctx, hud, now);
        break;
    }

    ctx.restore();

    // Strictly time-expiring comic pops (never stay stuck!)
    this.drawBursts(now);
  }

  private drawWalker(ctx: CanvasRenderingContext2D, hud: MapHudState): void {
    const stride = hud.isMoving && !hud.isAirborne ? Math.sin(this.animPhase * 1.5) * 9 : 0;
    const bob = hud.isMoving && !hud.isAirborne ? Math.abs(Math.sin(this.animPhase * 1.5)) * 3 : 0;

    // Shoes / legs
    ctx.fillStyle = '#ff006e';
    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(-7, 2 - stride, 6, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(7, 2 + stride, 6, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Swinging arms
    ctx.fillStyle = '#3a86ff';
    ctx.beginPath();
    ctx.roundRect(-20, -14 + stride * 0.8 - bob, 10, 20, 5);
    ctx.roundRect(10, -14 - stride * 0.8 - bob, 10, 20, 5);
    ctx.fill();
    ctx.stroke();

    // Jacket shoulders + torso
    ctx.fillStyle = '#3a86ff';
    ctx.beginPath();
    ctx.roundRect(-14, -18 - bob, 28, 22, 9);
    ctx.fill();
    ctx.stroke();

    // Yellow arcade backpack
    ctx.fillStyle = '#ffbe0b';
    ctx.beginPath();
    ctx.roundRect(-10, -8 - bob, 20, 17, 5);
    ctx.fill();
    ctx.stroke();

    // Head + red cap facing forward (up!)
    ctx.fillStyle = '#ff006e';
    ctx.beginPath();
    ctx.arc(0, -18 - bob, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Cap brim facing up
    ctx.fillStyle = '#d90429';
    ctx.beginPath();
    ctx.ellipse(0, -28 - bob, 8.5, 5, 0, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
  }

  private drawScooter(ctx: CanvasRenderingContext2D, hud: MapHudState): void {
    const kick = hud.isMoving && !hud.isAirborne ? Math.sin(this.animPhase * 1.4) * 10 : 0;

    // Scooter deck
    ctx.fillStyle = '#ffbe0b';
    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-7, -30, 14, 52, 6);
    ctx.fill();
    ctx.stroke();

    // Front wheel + T-bar
    ctx.fillStyle = '#111827';
    ctx.fillRect(-3, -38, 6, 12);
    ctx.strokeStyle = '#00bbf9';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-18, -24);
    ctx.lineTo(18, -24);
    ctx.stroke();
    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 2;
    ctx.strokeRect(-19, -27, 38, 6);

    // Kick leg
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(7, 0 + kick, 9, 18, 4);
    ctx.fill();
    ctx.stroke();

    // Rider torso & helmet
    ctx.fillStyle = '#00bbf9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-13, -18, 26, 26, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffbe0b';
    ctx.beginPath();
    ctx.arc(0, -10, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private drawBike(ctx: CanvasRenderingContext2D, hud: MapHudState): void {
    const pedal = hud.isMoving ? Math.sin(this.animPhase * 1.5) * 4 : 0;

    // Front & rear tires
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-4.5, -42, 9, 26, 4);
    ctx.roundRect(-4.5, 16, 9, 26, 4);
    ctx.fill();
    ctx.stroke();

    // Red frame & front basket
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-10, -34, 20, 11);
    ctx.strokeRect(-10, -34, 20, 11);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-22, -22);
    ctx.quadraticCurveTo(0, -28, 22, -22);
    ctx.stroke();

    // Rider leaning forward
    ctx.fillStyle = '#ffbe0b';
    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-14, -14 + pedal * 0.4, 28, 28, 11);
    ctx.fill();
    ctx.stroke();

    // Helmet
    ctx.fillStyle = '#ff006e';
    ctx.beginPath();
    ctx.arc(0, -8 + pedal * 0.4, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private drawRocketVan(ctx: CanvasRenderingContext2D, hud: MapHudState, now: number): void {
    const rumble = hud.isMoving ? Math.sin(now * 0.04) * 1.2 : 0;
    ctx.translate(0, rumble);

    // Rocket boost blazing exhaust cone from rear roof rocket!
    if (hud.isBoosting) {
      const flick = 0.85 + Math.sin(now * 0.065) * 0.25;
      ctx.save();
      ctx.fillStyle = '#ff006e';
      ctx.strokeStyle = '#0a0c14';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-16, 40);
      ctx.lineTo(0, 40 + 66 * flick);
      ctx.lineTo(16, 40);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffbe0b';
      ctx.beginPath();
      ctx.moveTo(-9, 40);
      ctx.lineTo(0, 40 + 44 * flick);
      ctx.lineTo(9, 40);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 4 subtle wheel edges peaking out
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-34, -36, 9, 18);
    ctx.fillRect(25, -36, 9, 18);
    ctx.fillRect(-34, 16, 9, 20);
    ctx.fillRect(25, 16, 9, 20);

    // Headlight beams forward onto the Joplin street
    const beamGrad = ctx.createLinearGradient(0, -52, 0, -138);
    beamGrad.addColorStop(0, 'rgba(255, 244, 178, 0.34)');
    beamGrad.addColorStop(1, 'rgba(255, 244, 178, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(-24, -50);
    ctx.lineTo(-48, -135);
    ctx.lineTo(48, -135);
    ctx.lineTo(24, -50);
    ctx.closePath();
    ctx.fill();

    // Main Cargo Hippy Van Body (bold cel-shaded tie-dye!)
    const bodyGrad = ctx.createLinearGradient(-30, -50, 30, 50);
    bodyGrad.addColorStop(0, '#ffbe0b');
    bodyGrad.addColorStop(0.35, '#ff006e');
    bodyGrad.addColorStop(0.7, '#8338ec');
    bodyGrad.addColorStop(1, '#00bbf9');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(-30, -52, 60, 100, 14);
    ctx.fill();
    ctx.stroke();

    // Windshield tint (front)
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-24, -44, 48, 17, 7);
    ctx.fill();
    ctx.strokeStyle = '#00f5d4';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-18, -32);
    ctx.lineTo(-4, -42);
    ctx.moveTo(0, -30);
    ctx.lineTo(14, -41);
    ctx.stroke();

    // Groovy cream roof panel + Peace Sign medallion
    ctx.fillStyle = '#fff8dc';
    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-25, -24, 50, 62, 10);
    ctx.fill();
    ctx.stroke();

    // Rear brake lights glowing bright red/magenta
    ctx.fillStyle = '#ff006e';
    ctx.fillRect(-25, 44, 14, 6);
    ctx.fillRect(11, 44, 14, 6);

    // GIANT SILVER RETRO ROCKET strapped on the roof!
    // Red side fins
    ctx.fillStyle = '#ff006e';
    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-12, 20);
    ctx.lineTo(-27, 42);
    ctx.lineTo(-12, 36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(12, 20);
    ctx.lineTo(27, 42);
    ctx.lineTo(12, 36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Silver rocket fuselage
    const rocketGrad = ctx.createLinearGradient(-13, 0, 13, 0);
    rocketGrad.addColorStop(0, '#64748b');
    rocketGrad.addColorStop(0.35, '#ffffff');
    rocketGrad.addColorStop(0.65, '#cbd5e1');
    rocketGrad.addColorStop(1, '#334155');
    ctx.fillStyle = rocketGrad;
    ctx.beginPath();
    ctx.roundRect(-12, -26, 24, 66, 9);
    ctx.fill();
    ctx.stroke();

    // Bright red retro nosecone pointing forward!
    ctx.fillStyle = '#ff006e';
    ctx.beginPath();
    ctx.moveTo(-12, -24);
    ctx.quadraticCurveTo(0, -64, 12, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Peace sign emblem on the rocket belly
    ctx.strokeStyle = '#0a0c14';
    ctx.fillStyle = '#ffbe0b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 6, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.lineTo(0, 14);
    ctx.moveTo(0, 6);
    ctx.lineTo(-5.5, 11);
    ctx.moveTo(0, 6);
    ctx.lineTo(5.5, 11);
    ctx.stroke();
  }

  private drawParticles(now: number, dtSec: number): void {
    const ctx = this.ctx;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      const age = now - p.bornAt;
      if (age >= p.lifeMs) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      const alpha = 1 - age / p.lifeMs;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? 1 + (1 - alpha) * 1.2 : 1), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawSpeedLines(dtSec: number, intensity: number, boosting: boolean): void {
    const ctx = this.ctx;
    const cx = this.width * 0.5;
    const cy = this.height * 0.45;
    const maxR = Math.hypot(cx, cy);

    ctx.save();
    ctx.globalAlpha = Math.min(0.68, intensity * (boosting ? 0.65 : 0.32));
    for (const line of this.speedLines) {
      line.radius += line.speed * (0.7 + intensity * 1.45) * dtSec;
      if (line.radius > 1.2) {
        line.radius = 0.34 + Math.random() * 0.14;
      }
      const innerR = maxR * line.radius;
      const outerR = innerR + line.length * (0.45 + intensity * 0.8);
      ctx.strokeStyle = boosting ? (line.width > 2.8 ? '#ff006e' : '#ffbe0b') : line.hue;
      ctx.lineWidth = line.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(line.angle) * innerR, cy + Math.sin(line.angle) * innerR);
      ctx.lineTo(cx + Math.cos(line.angle) * outerR, cy + Math.sin(line.angle) * outerR);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBursts(now: number): void {
    const ctx = this.ctx;
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      const elapsed = now - b.bornAt;
      if (elapsed >= b.durationMs) {
        this.bursts.splice(i, 1);
        continue;
      }
      const p = elapsed / b.durationMs;
      const popScale = p < 0.18 ? 0.55 + (p / 0.18) * 0.6 : 1.15 - (p - 0.18) * 0.28;
      const alpha = p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35;

      ctx.save();
      ctx.translate(this.width * b.x, this.height * b.y - p * 32);
      ctx.rotate(b.angle);
      ctx.scale(popScale, popScale);
      ctx.globalAlpha = Math.max(0, alpha);

      const spikes = 12;
      ctx.beginPath();
      for (let s = 0; s < spikes * 2; s++) {
        const r = s % 2 === 0 ? 68 : 42;
        const a = (Math.PI * 2 * s) / (spikes * 2);
        const px = Math.cos(a) * r * 1.25;
        const py = Math.sin(a) * r * 0.72;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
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
