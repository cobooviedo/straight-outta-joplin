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
  kind: 'smoke' | 'spark' | 'flame' | 'skid';
}

interface ComicBurst {
  text: string;
  color: string;
  x: number;
  y: number;
  bornAt: number;
  durationMs: number;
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
 * High-DPI HTML5 Canvas rendering all 4 vehicles from a gritty, cinematic
 * LOW REAR 3/4 CHASE-CAM perspective anchored near bottom-center, complete with
 * volumetric billowing exhaust smoke puffs and orange/blue rocket thruster flames.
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

    for (let i = 0; i < 42; i++) {
      this.speedLines.push({
        angle: (Math.PI * 2 * i) / 42 + (Math.random() - 0.5) * 0.14,
        radius: 0.3 + Math.random() * 0.55,
        length: 62 + Math.random() * 130,
        width: 1.5 + Math.random() * 3.2,
        speed: 0.78 + Math.random() * 1.2,
        hue: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#38bdf8' : '#ffbe0b',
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

  public triggerBurst(text: string, color = '#ffbe0b', normX = 0.5, normY = 0.36): void {
    const now = performance.now();
    if (text === 'BOOST!' && now - this.lastBurstAt < 450) return;
    this.lastBurstAt = now;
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

    this.animPhase += dtSec * (3.6 + hud.speedMph * 0.26);

    // Anchor vehicles firmly near bottom-center for dramatic low street-level chase cam!
    const cx = this.width * 0.5;
    const cy = this.height * 0.81;
    const scale = Math.min(1.16, Math.max(0.76, this.width / 1180));
    const liftPx = hud.jumpHeight * 48;
    const shakeX = hud.isBoosting ? (Math.random() - 0.5) * 4.5 : 0;
    const shakeY = hud.isBoosting ? (Math.random() - 0.5) * 3.5 : 0;

    // Speed lines on Rocket Boost or high speed
    const speedIntensity = hud.isBoosting ? 1 : hud.speedMph > 34 ? 0.38 : 0;
    if (speedIntensity > 0.05) {
      this.drawSpeedLines(dtSec, speedIntensity, hud.isBoosting);
    }

    // Spawn volumetric exhaust smoke puffs + flames behind the Hippy Van!
    if (mode === 'van' && (hud.isMoving || hud.isBoosting)) {
      const nozzleL = cx - 20 * scale;
      const nozzleR = cx + 20 * scale;
      const nozzleY = cy - 138 * scale;

      // Ground exhaust pipe puff
      if (Math.random() < (hud.isBoosting ? 0.95 : 0.45)) {
        this.particles.push({
          x: cx - 34 * scale + (Math.random() - 0.5) * 14,
          y: cy + 8 * scale,
          vx: -hud.steerNormalized * 55 + (Math.random() - 0.5) * 40,
          vy: 42 + Math.random() * 55,
          size: (hud.isBoosting ? 14 : 9) + Math.random() * 14,
          bornAt: now,
          lifeMs: hud.isBoosting ? 620 : 480,
          color: hud.isBoosting ? 'rgba(255,220,180,0.68)' : 'rgba(226,232,240,0.48)',
          kind: 'smoke',
        });
      }

      // Billowing rocket smoke & blazing orange/blue plasma sparks
      if (hud.isBoosting) {
        for (const nx of [nozzleL, nozzleR]) {
          this.particles.push({
            x: nx + (Math.random() - 0.5) * 12,
            y: nozzleY - 8 + Math.random() * 8,
            vx: -hud.steerNormalized * 75 + (Math.random() - 0.5) * 65,
            vy: -45 - Math.random() * 55,
            size: 10 + Math.random() * 14,
            bornAt: now,
            lifeMs: 420,
            color: Math.random() < 0.45 ? 'rgba(255,145,45,0.68)' : 'rgba(235,240,248,0.6)',
            kind: 'smoke',
          });
          this.particles.push({
            x: nx + (Math.random() - 0.5) * 14,
            y: nozzleY + (Math.random() - 0.5) * 10,
            vx: (nx < cx ? -1 : 1) * (35 + Math.random() * 55),
            vy: -60 - Math.random() * 80,
            size: 4 + Math.random() * 5,
            bornAt: now,
            lifeMs: 240,
            color: Math.random() < 0.45 ? '#38bdf8' : '#ffbe0b',
            kind: 'spark',
          });
        }
      }
    }

    // Tire drift smoke & skidmarks
    if (hud.isDrifting && hud.isMoving && (mode === 'van' || mode === 'bike')) {
      const spread = mode === 'van' ? 48 * scale : 6;
      this.particles.push(
        { x: cx - spread, y: cy + 20 * scale, vx: -hud.steerNormalized * 20, vy: 110, size: mode === 'van' ? 7 : 3, bornAt: now, lifeMs: 420, color: 'rgba(15,18,26,0.52)', kind: 'skid' },
        { x: cx + spread, y: cy + 20 * scale, vx: -hud.steerNormalized * 20, vy: 110, size: mode === 'van' ? 7 : 3, bornAt: now, lifeMs: 420, color: 'rgba(15,18,26,0.52)', kind: 'skid' },
      );
      if (Math.random() < 0.72) {
        this.particles.push({
          x: cx + (Math.random() - 0.5) * 90 * scale,
          y: cy + 16 * scale,
          vx: (Math.random() - 0.5) * 55,
          vy: 45 + Math.random() * 40,
          size: 14 + Math.random() * 16,
          bornAt: now,
          lifeMs: 560,
          color: 'rgba(241,245,249,0.55)',
          kind: 'smoke',
        });
      }
    }

    if (this.particles.length > 160) {
      this.particles.splice(0, this.particles.length - 160);
    }

    // Draw background tire skids/smoke behind vehicle
    this.drawParticles(now, dtSec, 'skid');
    this.drawParticles(now, dtSec, 'smoke');

    // Draw vehicle sprite (rear 3/4 chase cam!)
    ctx.save();
    ctx.translate(cx + shakeX, cy + shakeY);
    ctx.scale(scale, scale);

    // Wide grounded contact shadow on asphalt
    const shadowScale = Math.max(0.55, 1 - hud.jumpHeight * 0.45);
    ctx.fillStyle = 'rgba(8, 10, 18, 0.48)';
    ctx.beginPath();
    const srX = mode === 'van' ? 78 : mode === 'bike' ? 28 : 26;
    const srY = mode === 'van' ? 22 : 12;
    ctx.ellipse(0, 16, srX * shadowScale, srY * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dynamic lean/roll into turns & drifts
    const rollDeg = hud.steerNormalized * (mode === 'bike' ? 12 : mode === 'scooter' ? 9 : 4.2) + hud.slipAngleDeg * 0.25;
    ctx.translate(0, -liftPx);
    ctx.rotate((rollDeg * Math.PI) / 180);

    switch (mode) {
      case 'walk':
        this.drawWalkerRear(ctx, hud);
        break;
      case 'scooter':
        this.drawScooterRear(ctx, hud);
        break;
      case 'bike':
        this.drawBikeRear(ctx, hud);
        break;
      case 'van':
        this.drawRocketVanRear(ctx, hud, now);
        break;
    }

    ctx.restore();

    // Draw sparks cleanly radiating from nozzles (kept crisp & subtle)
    this.drawParticles(now, dtSec, 'spark');

    // Strictly time-expiring comic pops (never stay stuck!)
    this.drawBursts(now);
  }

  private drawWalkerRear(ctx: CanvasRenderingContext2D, hud: MapHudState): void {
    const stride = hud.isMoving && !hud.isAirborne ? Math.sin(this.animPhase * 1.6) * 8 : 0;
    const bob = hud.isMoving && !hud.isAirborne ? Math.abs(Math.sin(this.animPhase * 1.6)) * 5 : 0;

    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 3.5;

    // Legs & sneaker heels
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-18, -32 + stride - bob, 14, 42, 6);
    ctx.roundRect(4, -32 - stride - bob, 14, 42, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ff006e';
    ctx.beginPath();
    ctx.roundRect(-19, 4 + stride - bob, 16, 12, 4);
    ctx.roundRect(3, 4 - stride - bob, 16, 12, 4);
    ctx.fill();
    ctx.stroke();

    // Arms swinging
    ctx.fillStyle = '#3a86ff';
    ctx.beginPath();
    ctx.roundRect(-34, -84 - stride * 0.7 - bob, 13, 44, 6);
    ctx.roundRect(21, -84 + stride * 0.7 - bob, 13, 44, 6);
    ctx.fill();
    ctx.stroke();

    // Jacket back
    ctx.fillStyle = '#3a86ff';
    ctx.beginPath();
    ctx.roundRect(-24, -88 - bob, 48, 60, 12);
    ctx.fill();
    ctx.stroke();

    // Yellow arcade backpack
    ctx.fillStyle = '#ffbe0b';
    ctx.beginPath();
    ctx.roundRect(-18, -80 - bob, 36, 42, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fb5607';
    ctx.fillRect(-13, -52 - bob, 26, 8);

    // Head & red cap back
    ctx.fillStyle = '#e5b890';
    ctx.beginPath();
    ctx.arc(0, -104 - bob, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ff006e';
    ctx.beginPath();
    ctx.arc(0, -108 - bob, 15.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  private drawScooterRear(ctx: CanvasRenderingContext2D, hud: MapHudState): void {
    const kick = hud.isMoving && !hud.isAirborne ? Math.sin(this.animPhase * 1.45) * 10 : 0;

    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 3.5;

    // Rear tiny wheel & fender
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-8, -14, 16, 28, 7);
    ctx.fill();
    ctx.stroke();

    // Glowing yellow/cyan deck
    ctx.fillStyle = '#ffbe0b';
    ctx.beginPath();
    ctx.roundRect(-18, -18, 36, 14, 5);
    ctx.fill();
    ctx.stroke();

    // T-bar stem & wide grips visible ahead of rider
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(0, -96);
    ctx.stroke();
    ctx.strokeStyle = '#00bbf9';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-36, -94);
    ctx.lineTo(36, -94);
    ctx.stroke();

    // Rider legs (one on deck, one kick-pushing)
    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 3.5;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-14, -52, 13, 38, 6);
    ctx.roundRect(6, -50 + kick, 13, 36, 6);
    ctx.fill();
    ctx.stroke();

    // Rider hoodie back
    ctx.fillStyle = '#00bbf9';
    ctx.beginPath();
    ctx.roundRect(-24, -104, 48, 56, 13);
    ctx.fill();
    ctx.stroke();

    // Helmet
    ctx.fillStyle = '#ffbe0b';
    ctx.beginPath();
    ctx.arc(0, -120, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private drawBikeRear(ctx: CanvasRenderingContext2D, hud: MapHudState): void {
    const pedal = hud.isMoving ? Math.sin(this.animPhase * 1.5) * 6 : 0;

    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 3.5;

    // Rear tire grounded on asphalt
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-10, -40, 20, 56, 9);
    ctx.fill();
    ctx.stroke();

    // Rear red fender & glowing taillight
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.roundRect(-12, -46, 24, 18, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff006e';
    ctx.beginPath();
    ctx.arc(0, -34, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Cruiser chrome handlebars peeking out
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-48, -96);
    ctx.quadraticCurveTo(0, -106, 48, -96);
    ctx.stroke();

    // Saddle & legs pedaling
    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 3.5;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-24, -62 + pedal, 14, 42, 6);
    ctx.roundRect(10, -62 - pedal, 14, 42, 6);
    ctx.fill();
    ctx.stroke();

    // Rider jacket back
    ctx.fillStyle = '#ffbe0b';
    ctx.beginPath();
    ctx.roundRect(-26, -118, 52, 58, 14);
    ctx.fill();
    ctx.stroke();

    // Helmet
    ctx.fillStyle = '#ff006e';
    ctx.beginPath();
    ctx.arc(0, -134, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private drawRocketVanRear(ctx: CanvasRenderingContext2D, hud: MapHudState, now: number): void {
    const rumble = hud.isMoving ? Math.sin(now * 0.045) * 1.6 : 0;
    ctx.translate(0, rumble);

    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 4;

    // 1. Rear chunky tires planted firmly on street
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-68, -28, 28, 44, 8);
    ctx.roundRect(40, -28, 28, 44, 8);
    ctx.fill();
    ctx.stroke();

    // Dark rear axle undercarriage
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-52, -16, 104, 14);

    // 2. Main Tie-Dye Cargo Hippy Van Rear Body (tall boxy rear silhouette!)
    const bodyGrad = ctx.createLinearGradient(-64, -108, 64, -6);
    bodyGrad.addColorStop(0, '#ffbe0b');
    bodyGrad.addColorStop(0.28, '#ff006e');
    bodyGrad.addColorStop(0.62, '#8338ec');
    bodyGrad.addColorStop(1, '#00bbf9');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.roundRect(-64, -106, 128, 96, 16);
    ctx.fill();
    ctx.stroke();

    // Roof cap bevel
    ctx.fillStyle = '#fff7ed';
    ctx.beginPath();
    ctx.roundRect(-58, -116, 116, 18, 9);
    ctx.fill();
    ctx.stroke();

    // Split cargo barn-door center seam
    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, -102);
    ctx.lineTo(0, -12);
    ctx.stroke();

    // Twin rear windshield glass panels reflecting sky
    const glassGrad = ctx.createLinearGradient(0, -96, 0, -64);
    glassGrad.addColorStop(0, '#38bdf8');
    glassGrad.addColorStop(0.55, '#0f172a');
    glassGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = glassGrad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-50, -96, 44, 34, 6);
    ctx.roundRect(6, -96, 44, 34, 6);
    ctx.fill();
    ctx.stroke();

    // Peace sign sticker on left door & Route 66 badge on right door
    ctx.fillStyle = '#ffbe0b';
    ctx.beginPath();
    ctx.arc(-28, -44, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-28, -57);
    ctx.lineTo(-28, -31);
    ctx.moveTo(-28, -44);
    ctx.lineTo(-37, -35);
    ctx.moveTo(-28, -44);
    ctx.lineTo(-19, -35);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(15, -56, 26, 24, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff006e';
    ctx.font = '900 13px "Impact", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('66', 28, -43);

    // 3. Glowing Twin Taillights casting red road glow!
    const tlColor = hud.isBoosting ? '#fff3b0' : '#ff006e';
    ctx.save();
    ctx.shadowColor = '#ff006e';
    ctx.shadowBlur = hud.isBoosting ? 24 : 14;
    ctx.fillStyle = tlColor;
    ctx.beginPath();
    ctx.roundRect(-58, -48, 16, 26, 5);
    ctx.roundRect(42, -48, 16, 26, 5);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#0a0c14';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-58, -48, 16, 26);
    ctx.strokeRect(42, -48, 16, 26);

    // 4. Chrome Rear Bumper + JOPLIN License Plate
    const bumpGrad = ctx.createLinearGradient(0, -18, 0, 2);
    bumpGrad.addColorStop(0, '#f8fafc');
    bumpGrad.addColorStop(0.5, '#94a3b8');
    bumpGrad.addColorStop(1, '#334155');
    ctx.fillStyle = bumpGrad;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(-70, -16, 140, 18, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffbe0b';
    ctx.fillRect(-19, -13, 38, 12);
    ctx.strokeRect(-19, -13, 38, 12);
    ctx.fillStyle = '#0a0c14';
    ctx.font = '900 8px monospace';
    ctx.fillText('JPLN MO', 0, -6.5);

    // 5. Roof Rack + GIANT TWIN-NOZZLE SILVER ROCKET facing straight at camera!
    ctx.fillStyle = '#475569';
    ctx.fillRect(-48, -124, 96, 8);
    ctx.strokeRect(-48, -124, 96, 8);

    // Red retro rocket fins sweeping out
    ctx.fillStyle = '#ff006e';
    ctx.beginPath();
    ctx.moveTo(-22, -148);
    ctx.lineTo(-56, -120);
    ctx.lineTo(-22, -124);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(22, -148);
    ctx.lineTo(56, -120);
    ctx.lineTo(22, -124);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Central dorsal fin
    ctx.beginPath();
    ctx.moveTo(-4, -152);
    ctx.lineTo(0, -184);
    ctx.lineTo(4, -152);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Silver twin rocket pods
    const podGrad = ctx.createLinearGradient(-34, -160, 34, -118);
    podGrad.addColorStop(0, '#475569');
    podGrad.addColorStop(0.32, '#f8fafc');
    podGrad.addColorStop(0.65, '#cbd5e1');
    podGrad.addColorStop(1, '#334155');
    ctx.fillStyle = podGrad;
    ctx.beginPath();
    ctx.arc(-20, -138, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(20, -138, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Thruster nozzle dark throats
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(-20, -138, 12.5, 0, Math.PI * 2);
    ctx.arc(20, -138, 12.5, 0, Math.PI * 2);
    ctx.fill();

    // Active orange/blue plasma thruster cores bursting toward camera!
    if (hud.isBoosting || hud.isMoving) {
      const power = hud.isBoosting ? 1.0 : 0.42;
      const flick = 0.85 + Math.sin(now * 0.08) * 0.25;
      for (const nx of [-20, 20]) {
        ctx.save();
        ctx.shadowColor = hud.isBoosting ? '#ffbe0b' : '#38bdf8';
        ctx.shadowBlur = hud.isBoosting ? 30 : 12;

        // Outer fiery orange halo
        ctx.fillStyle = hud.isBoosting ? 'rgba(251, 86, 7, 0.92)' : 'rgba(56, 189, 248, 0.72)';
        ctx.beginPath();
        ctx.arc(nx, -138, 11.5 * power * flick + (hud.isBoosting ? 6 : 2), 0, Math.PI * 2);
        ctx.fill();

        // Electric blue plasma ring
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(nx, -138, 8.5 * power * flick + 2, 0, Math.PI * 2);
        ctx.fill();

        // Blinding white-yellow hot core
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(nx, -138, 5.2 * power * flick + 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private drawParticles(now: number, dtSec: number, kindFilter: Particle['kind']): void {
    const ctx = this.ctx;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (p.kind !== kindFilter) continue;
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
      const grow = p.kind === 'smoke' ? 1 + (1 - alpha) * 1.45 : 1;
      ctx.arc(p.x, p.y, p.size * grow, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawSpeedLines(dtSec: number, intensity: number, boosting: boolean): void {
    const ctx = this.ctx;
    const cx = this.width * 0.5;
    const cy = this.height * 0.44;
    const maxR = Math.hypot(cx, cy);

    ctx.save();
    ctx.globalAlpha = Math.min(0.68, intensity * (boosting ? 0.65 : 0.32));
    for (const line of this.speedLines) {
      line.radius += line.speed * (0.7 + intensity * 1.45) * dtSec;
      if (line.radius > 1.2) line.radius = 0.34 + Math.random() * 0.14;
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
