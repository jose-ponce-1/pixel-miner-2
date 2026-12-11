import { getSanctuaryBounds } from '../sim/board';
import { MAX_GRID_COLS, MAX_GRID_ROWS } from '../sim/catalog';
import type { BlockType, SimEvent, StratumId } from '../sim/types';
import type { GridLayout } from '../ui/layout';
import { ALL_PALETTE_COLORS, PALETTE, SPARKLE_RAINBOW, STRATUM_THEMES } from './palette';
import { drawPixelStar } from './sprites';

type ParticleShape = 'square' | 'star' | 'confetti';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  shape: ParticleShape;
  twinkle: boolean;
  uiSpace: boolean;
}

interface RingWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface TileGlowFlash {
  col: number;
  row: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingText {
  text: string;
  x: number;
  y: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
}

const MAX_PARTICLES = 450;

export class JuiceSystem {
  private particles: Particle[] = [];
  private rings: RingWave[] = [];
  private tileGlows: TileGlowFlash[] = [];
  private texts: FloatingText[] = [];
  private cols = MAX_GRID_COLS;
  private rows = MAX_GRID_ROWS;
  private hitFlashTimers: Float32Array = new Float32Array(MAX_GRID_COLS * MAX_GRID_ROWS);
  private squashTimers: Float32Array = new Float32Array(MAX_GRID_COLS * MAX_GRID_ROWS);
  private hitstopTimer = 0;
  private trauma = 0;
  private coreBlastTimer = 0;
  private elapsedTime = 0;

  constructor() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        color: PALETTE.TEXT_LIGHT,
        life: 0,
        maxLife: 0.3,
        gravity: 160,
        shape: 'square',
        twinkle: false,
        uiSpace: false,
      });
    }
  }

  reset(cols = 10, rows = 10): void {
    this.cols = Math.max(1, cols);
    this.rows = Math.max(1, rows);
    const total = this.cols * this.rows;
    if (this.hitFlashTimers.length !== total) {
      this.hitFlashTimers = new Float32Array(total);
      this.squashTimers = new Float32Array(total);
    } else {
      this.hitFlashTimers.fill(0);
      this.squashTimers.fill(0);
    }
    for (const p of this.particles) {
      if (!p.uiSpace) p.active = false;
    }
    this.rings.length = 0;
    this.tileGlows.length = 0;
    this.texts.length = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.coreBlastTimer = 0;
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    life: number,
    gravity = 180,
    shape: ParticleShape = 'square',
    twinkle = false,
    uiSpace = false
  ): void {
    for (const p of this.particles) {
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.size = size;
        p.color = color;
        p.life = life;
        p.maxLife = life;
        p.gravity = gravity;
        p.shape = shape;
        p.twinkle = twinkle;
        p.uiSpace = uiSpace;
        return;
      }
    }
  }

  private spawnBurst(
    col: number,
    row: number,
    layout: GridLayout,
    colors: readonly string[],
    count: number,
    speed = 75,
    starRatio = 0.3
  ): void {
    const half = layout.tileSize / 2;
    const cx = layout.x + col * layout.tileSize + half;
    const cy = layout.y + row * layout.tileSize + half;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.6;
      const spd = speed * (0.4 + Math.random() * 0.85);
      const color = colors[i % colors.length];
      const isStar = Math.random() < starRatio;
      const shape: ParticleShape = isStar ? 'star' : Math.random() < 0.4 ? 'confetti' : 'square';
      this.spawnParticle(
        cx + (Math.random() - 0.5) * (layout.tileSize * 0.45),
        cy + (Math.random() - 0.5) * (layout.tileSize * 0.45),
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 24,
        isStar ? 3 : Math.random() < 0.45 ? 3 : 2,
        color,
        0.28 + Math.random() * 0.28,
        165,
        shape,
        isStar
      );
    }
  }

  spawnUiBurst(x: number, y: number, colors: readonly string[] = SPARKLE_RAINBOW, count = 24): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.45;
      const spd = 45 + Math.random() * 95;
      const isStar = i % 2 === 0;
      this.spawnParticle(
        x + (Math.random() - 0.5) * 14,
        y + (Math.random() - 0.5) * 10,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 35,
        isStar ? 3 : 2,
        colors[i % colors.length],
        0.4 + Math.random() * 0.35,
        110,
        isStar ? 'star' : 'confetti',
        true,
        true
      );
    }
  }

  private spawnTileGlow(col: number, row: number, color: string, life = 0.16): void {
    if (this.tileGlows.length >= 64) this.tileGlows.shift();
    this.tileGlows.push({ col, row, color, life, maxLife: life });
  }

  private spawnText(
    col: number,
    row: number,
    layout: GridLayout,
    text: string,
    color: string,
    life = 1.35
  ): void {
    if (this.texts.length >= 40) this.texts.shift();
    const halfW = Math.ceil(text.length * 3.8) + 8;
    const rawCx = layout.x + col * layout.tileSize + layout.tileSize / 2 + (Math.random() - 0.5) * 6;
    const cx =
      layout.w <= halfW * 2
        ? layout.x + layout.w / 2
        : Math.max(layout.x + halfW, Math.min(layout.x + layout.w - halfW, rawCx));

    const baseY = Math.max(layout.y + 10, layout.y + row * layout.tileSize + 2);
    let cy = baseY;
    for (let attempt = 0; attempt < 8; attempt++) {
      const collides = this.texts.some((other) => {
        const otherHalfW = Math.ceil(other.text.length * 3.8) + 8;
        return Math.abs(other.x - cx) < halfW + otherHalfW - 4 && Math.abs(other.y - cy) < 13;
      });
      if (!collides) break;
      const nextUp = cy - 13;
      if (nextUp >= layout.y + 10) {
        cy = nextUp;
      } else {
        cy = Math.min(layout.y + layout.h - 14, baseY + (attempt + 1) * 13);
      }
    }

    this.texts.push({
      text,
      x: cx,
      y: cy,
      vy: -15,
      color,
      life,
      maxLife: life,
    });
  }

  private colorForBlock(blockType: BlockType, stratum: StratumId): string {
    const theme = STRATUM_THEMES[stratum];
    switch (blockType) {
      case 'ore':
        return theme.oreMain;
      case 'volatile':
        return PALETTE.AMBER_FLAME;
      case 'geode':
        return PALETTE.AMETHYST_BRIGHT;
      case 'unstable':
        return PALETTE.CORAL_BRIGHT;
      case 'anchor':
      case 'core':
        return PALETTE.CORE_ROSE;
      default:
        return theme.rockLight;
    }
  }

  consumeEvents(events: SimEvent[], stratum: StratumId, layout: GridLayout): void {
    const half = layout.tileSize / 2;
    const theme = STRATUM_THEMES[stratum];
    for (const ev of events) {
      switch (ev.type) {
        case 'hit': {
          const idx = ev.row * this.cols + ev.col;
          if (idx >= 0 && idx < this.hitFlashTimers.length) {
            this.hitFlashTimers[idx] = 0.034;
            this.squashTimers[idx] = 0.11;
          }
          if (ev.crit) {
            // Mantener exactamente igual la agitación de pantalla
            this.hitstopTimer = Math.max(this.hitstopTimer, 0.025);
            this.trauma = Math.min(1, this.trauma + 0.22);
            this.spawnTileGlow(ev.col, ev.row, PALETTE.GOLD_BRIGHT, 0.18);
            this.rings.push({
              x: layout.x + ev.col * layout.tileSize + half,
              y: layout.y + ev.row * layout.tileSize + half,
              radius: 3,
              maxRadius: layout.tileSize * 1.15,
              color: PALETTE.GOLD_BRIGHT,
              life: 0.22,
              maxLife: 0.22,
            });
            this.spawnBurst(
              ev.col,
              ev.row,
              layout,
              [PALETTE.GOLD_BRIGHT, PALETTE.TEXT_LIGHT, PALETTE.AMBER_FLAME, PALETTE.CYAN_BRIGHT],
              9,
              105,
              0.55
            );
            this.spawnText(ev.col, ev.row, layout, `${ev.damage}!`, PALETTE.GOLD_BRIGHT, 1.2);
          } else {
            const hitColors =
              ev.source === 'sweeper'
                ? [PALETTE.EMERALD_BRIGHT, PALETTE.CYAN_BRIGHT, PALETTE.TEXT_LIGHT]
                : ev.source === 'drone'
                ? [PALETTE.CYAN_BRIGHT, PALETTE.EMERALD_BRIGHT]
                : [this.colorForBlock(ev.blockType, stratum), PALETTE.GOLD_BRIGHT, PALETTE.TEXT_LIGHT];
            this.spawnTileGlow(ev.col, ev.row, hitColors[0], 0.09);
            this.spawnBurst(ev.col, ev.row, layout, hitColors, ev.source === 'drone' ? 2 : 3, 55, 0.25);
          }
          break;
        }
        case 'block_break': {
          const color = this.colorForBlock(ev.blockType, stratum);
          const burstColors =
            ev.blockType === 'ore'
              ? [theme.oreMain, PALETTE.GOLD_BRIGHT, PALETTE.TEXT_LIGHT, theme.oreShade]
              : ev.cleanUnstable
              ? [PALETTE.CYAN_BRIGHT, PALETTE.LIME_SPARK, PALETTE.GOLD_BRIGHT]
              : [color, theme.rockLight, PALETTE.GOLD_BRIGHT];
          const count = ev.blockType === 'ore' ? 14 : 8;
          this.spawnTileGlow(ev.col, ev.row, burstColors[0], 0.16);
          this.spawnBurst(ev.col, ev.row, layout, burstColors, count, 90, ev.blockType === 'ore' ? 0.5 : 0.25);

          if (ev.oreCombo >= 2) {
            const rainbowColor = SPARKLE_RAINBOW[(ev.oreCombo - 2) % SPARKLE_RAINBOW.length];
            this.spawnBurst(ev.col, ev.row, layout, SPARKLE_RAINBOW, 8, 105, 0.75);
            if (ev.oreCombo >= 3) {
              this.spawnText(ev.col, ev.row, layout, `¡RACHA x${ev.oreCombo}!`, rainbowColor, 1.55);
            }
          }

          if (ev.value > 0) {
            const txtColor =
              ev.oreCombo >= 2
                ? SPARKLE_RAINBOW[(ev.oreCombo - 2) % SPARKLE_RAINBOW.length]
                : ev.blockType === 'ore' || ev.cleanUnstable
                ? PALETTE.GOLD_BRIGHT
                : PALETTE.TEXT_LIGHT;
            this.spawnText(ev.col, ev.row, layout, `+${ev.value}`, txtColor, 1.35);
          }
          break;
        }
        case 'chain_explosion': {
          const cx = layout.x + ev.col * layout.tileSize + half;
          const cy = layout.y + ev.row * layout.tileSize + half;
          const outerColor =
            ev.source === 'charge'
              ? PALETTE.CYAN_BRIGHT
              : SPARKLE_RAINBOW[(ev.chainStep - 1) % SPARKLE_RAINBOW.length];
          this.rings.push({
            x: cx,
            y: cy,
            radius: 4,
            maxRadius: (ev.radius + 0.85) * layout.tileSize,
            color: outerColor,
            life: 0.26,
            maxLife: 0.26,
          });
          this.rings.push({
            x: cx,
            y: cy,
            radius: 2,
            maxRadius: (ev.radius + 0.35) * layout.tileSize,
            color: PALETTE.TEXT_LIGHT,
            life: 0.18,
            maxLife: 0.18,
          });

          for (let dr = -ev.radius; dr <= ev.radius; dr++) {
            for (let dc = -ev.radius; dc <= ev.radius; dc++) {
              const tc = ev.col + dc;
              const tr = ev.row + dr;
              if (tc >= 0 && tc < this.cols && tr >= 0 && tr < this.rows) {
                this.spawnTileGlow(tc, tr, outerColor, 0.2);
              }
            }
          }

          const expColors =
            ev.source === 'charge'
              ? [PALETTE.CYAN_BRIGHT, PALETTE.GOLD_BRIGHT, PALETTE.TEXT_LIGHT, PALETTE.EMERALD_BRIGHT]
              : [PALETTE.GOLD_BRIGHT, PALETTE.AMBER_FLAME, PALETTE.CORE_ROSE, PALETTE.TEXT_LIGHT];
          this.spawnBurst(ev.col, ev.row, layout, expColors, 16 + Math.min(10, ev.chainStep * 2), 130, 0.55);

          // Mantener exactamente igual la agitación de pantalla
          this.trauma = Math.min(1, this.trauma + 0.3 + Math.min(0.3, ev.chainStep * 0.08));
          if (ev.chainStep >= 2) {
            if (ev.chainStep >= 3) {
              this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
            }
            this.spawnText(
              ev.col,
              ev.row,
              layout,
              `CADENA x${ev.chainStep}`,
              SPARKLE_RAINBOW[(ev.chainStep - 1) % SPARKLE_RAINBOW.length],
              1.7
            );
          }
          break;
        }
        case 'geode': {
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
          this.trauma = Math.min(1, this.trauma + 0.28);
          const cx = layout.x + ev.col * layout.tileSize + half;
          const cy = layout.y + ev.row * layout.tileSize + half;
          this.rings.push({
            x: cx,
            y: cy,
            radius: 4,
            maxRadius: layout.tileSize * 2.2,
            color: PALETTE.AMETHYST_BRIGHT,
            life: 0.34,
            maxLife: 0.34,
          });
          this.rings.push({
            x: cx,
            y: cy,
            radius: 2,
            maxRadius: layout.tileSize * 1.4,
            color: PALETTE.GOLD_BRIGHT,
            life: 0.26,
            maxLife: 0.26,
          });
          this.spawnTileGlow(ev.col, ev.row, PALETTE.AMETHYST_BRIGHT, 0.26);
          this.spawnBurst(ev.col, ev.row, layout, SPARKLE_RAINBOW, 18, 125, 0.75);

          if (ev.effect === 'gems') {
            this.spawnText(ev.col, ev.row, layout, `GEMAS +${ev.amount}`, PALETTE.GOLD_BRIGHT, 1.75);
          } else if (ev.effect === 'air') {
            this.spawnText(ev.col, ev.row, layout, `+${ev.amount} E`, PALETTE.EMERALD_BRIGHT, 1.75);
          } else if (ev.effect === 'frenzy') {
            this.spawnText(ev.col, ev.row, layout, '¡FRENESÍ!', PALETTE.CORE_ROSE, 1.75);
          } else {
            this.spawnText(ev.col, ev.row, layout, 'PULSO 5x5', PALETTE.CYAN_BRIGHT, 1.75);
          }
          break;
        }
        case 'gate_open': {
          for (let c = 0; c < this.cols; c += 2) {
            this.spawnBurst(
              c,
              0,
              layout,
              [PALETTE.EMERALD_BRIGHT, PALETTE.GOLD_BRIGHT, PALETTE.CYAN_BRIGHT],
              4,
              95,
              0.8
            );
          }
          this.spawnText(
            Math.floor(this.cols / 2),
            Math.floor(this.rows / 2),
            layout,
            '¡COMPUERTA ABIERTA!',
            PALETTE.EMERALD_BRIGHT,
            2.1
          );
          break;
        }
        case 'unstable_penalty': {
          this.trauma = Math.min(1, this.trauma + (ev.broken ? 0.4 : 0.16));
          this.spawnTileGlow(ev.col, ev.row, PALETTE.CORAL_BRIGHT, 0.2);
          this.spawnText(
            ev.col,
            ev.row,
            layout,
            `-${Math.round(ev.energyLost)} E`,
            PALETTE.CORAL_BRIGHT,
            1.45
          );
          break;
        }
        case 'core_deflect': {
          this.spawnBurst(ev.col, ev.row, layout, [PALETTE.AMETHYST_BRIGHT, PALETTE.CYAN_BRIGHT], 5, 60, 0.6);
          this.spawnText(
            ev.col,
            ev.row,
            layout,
            ev.reason === 'locked' ? 'REQ. LLAVE' : '¡ESCUDO!',
            PALETTE.AMETHYST_BRIGHT,
            1.4
          );
          break;
        }
        case 'core_pulse': {
          const bounds = getSanctuaryBounds(layout.cols, layout.rows);
          this.trauma = Math.min(1, this.trauma + 0.35);
          this.rings.push({
            x: layout.x + (bounds.coreCol + 1) * layout.tileSize,
            y: layout.y + (bounds.coreRow + 1) * layout.tileSize,
            radius: layout.tileSize,
            maxRadius: Math.max(layout.w, layout.h) * 0.65,
            color: PALETTE.CORE_ROSE,
            life: 0.45,
            maxLife: 0.45,
          });
          break;
        }
        case 'core_break': {
          const bounds = getSanctuaryBounds(layout.cols, layout.rows);
          this.hitstopTimer = 0.25;
          this.trauma = 1.0;
          this.coreBlastTimer = 1.4;
          const cx = layout.x + (bounds.coreCol + 1) * layout.tileSize;
          const cy = layout.y + (bounds.coreRow + 1) * layout.tileSize;
          for (let i = 0; i < SPARKLE_RAINBOW.length; i++) {
            const ang = (Math.PI * 2 * i) / SPARKLE_RAINBOW.length;
            for (let j = 0; j < 6; j++) {
              const spd = 70 + j * 42;
              this.spawnParticle(
                cx,
                cy,
                Math.cos(ang + j * 0.12) * spd,
                Math.sin(ang + j * 0.12) * spd,
                j % 2 === 0 ? 4 : 3,
                SPARKLE_RAINBOW[(i + j) % SPARKLE_RAINBOW.length],
                1.0 + j * 0.15,
                40,
                j % 2 === 0 ? 'star' : 'confetti',
                true
              );
            }
          }
          for (let i = 0; i < ALL_PALETTE_COLORS.length; i += 2) {
            const ang = (Math.PI * 2 * i) / ALL_PALETTE_COLORS.length;
            this.spawnParticle(
              cx,
              cy,
              Math.cos(ang) * 145,
              Math.sin(ang) * 145,
              3,
              ALL_PALETTE_COLORS[i],
              0.9,
              35,
              'star',
              true
            );
          }
          this.rings.push({
            x: cx,
            y: cy,
            radius: 8,
            maxRadius: 240,
            color: PALETTE.TEXT_LIGHT,
            life: 0.85,
            maxLife: 0.85,
          });
          this.rings.push({
            x: cx,
            y: cy,
            radius: 4,
            maxRadius: 190,
            color: PALETTE.GOLD_BRIGHT,
            life: 0.65,
            maxLife: 0.65,
          });
          break;
        }
        default:
          break;
      }
    }
  }

  isFrozen(): boolean {
    return this.hitstopTimer > 0;
  }

  update(dt: number): void {
    this.elapsedTime += dt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    }
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    if (this.coreBlastTimer > 0) {
      this.coreBlastTimer = Math.max(0, this.coreBlastTimer - dt);
    }

    for (let i = 0; i < this.hitFlashTimers.length; i++) {
      if (this.hitFlashTimers[i] > 0) {
        this.hitFlashTimers[i] = Math.max(0, this.hitFlashTimers[i] - dt);
      }
      if (this.squashTimers[i] > 0) {
        this.squashTimers[i] = Math.max(0, this.squashTimers[i] - dt);
      }
    }

    for (let i = this.tileGlows.length - 1; i >= 0; i--) {
      this.tileGlows[i].life -= dt;
      if (this.tileGlows[i].life <= 0) {
        this.tileGlows.splice(i, 1);
      }
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
      } else {
        const t = 1 - r.life / r.maxLife;
        r.radius = 4 + (r.maxRadius - 4) * t;
      }
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const ft = this.texts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.texts.splice(i, 1);
      } else {
        ft.y += ft.vy * dt;
      }
    }
  }

  getShakeOffset(timeSec: number): { dx: number; dy: number } {
    if (this.trauma <= 0.01) return { dx: 0, dy: 0 };
    const mag = this.trauma * this.trauma * 2.6;
    const dx = Math.round(Math.sin(timeSec * 85) * mag);
    const dy = Math.round(Math.cos(timeSec * 97) * mag);
    return { dx, dy };
  }

  getTileVisualState(col: number, row: number): { flash: boolean; sx: number; sy: number } {
    const idx = row * this.cols + col;
    if (idx < 0 || idx >= this.hitFlashTimers.length) {
      return { flash: false, sx: 1, sy: 1 };
    }
    const flash = this.hitFlashTimers[idx] > 0;
    const sq = this.squashTimers[idx];
    if (sq <= 0) return { flash, sx: 1, sy: 1 };
    const k = sq / 0.11;
    return {
      flash,
      sx: 1 + 0.16 * k,
      sy: 1 - 0.14 * k,
    };
  }

  renderTileGlows(
    ctx: CanvasRenderingContext2D,
    layout: GridLayout,
    shake: { dx: number; dy: number }
  ): void {
    const gx = layout.x + shake.dx;
    const gy = layout.y + shake.dy;
    const ts = layout.tileSize;
    for (const g of this.tileGlows) {
      const alpha = Math.min(0.6, (g.life / g.maxLife) * 0.55);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g.color;
      ctx.fillRect(gx + g.col * ts, gy + g.row * ts, ts, ts);
      ctx.restore();
    }
  }

  private drawParticlesFiltered(ctx: CanvasRenderingContext2D, uiOnly: boolean): void {
    const tick = Math.floor(this.elapsedTime * 18);
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active || p.uiSpace !== uiOnly) continue;
      if (p.twinkle && (tick + i) % 3 === 0) {
        drawPixelStar(ctx, p.x, p.y, Math.max(1, p.size - 1), p.color, PALETTE.TEXT_LIGHT);
      } else if (p.shape === 'star') {
        drawPixelStar(ctx, p.x, p.y, p.size, p.color, PALETTE.TEXT_LIGHT);
      } else if (p.shape === 'confetti') {
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size + 1, Math.max(1, p.size - 1));
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
    }
  }

  renderParticlesAndTexts(
    ctx: CanvasRenderingContext2D,
    drawText: (text: string, x: number, y: number, color: string) => void,
    bounds?: { x: number; y: number; w: number; h: number }
  ): void {
    ctx.save();
    if (bounds) {
      ctx.beginPath();
      ctx.rect(bounds.x, bounds.y, bounds.w, bounds.h);
      ctx.clip();
    }

    for (const r of this.rings) {
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 1;
      ctx.strokeRect(
        Math.round(r.x - r.radius),
        Math.round(r.y - r.radius),
        Math.round(r.radius * 2),
        Math.round(r.radius * 2)
      );
    }

    this.drawParticlesFiltered(ctx, false);

    for (const ft of this.texts) {
      let ix = Math.round(ft.x);
      if (bounds) {
        const halfW = Math.ceil(ft.text.length * 3.8) + 8;
        if (bounds.w <= halfW * 2) {
          ix = Math.round(bounds.x + bounds.w / 2);
        } else {
          ix = Math.max(bounds.x + halfW, Math.min(bounds.x + bounds.w - halfW, ix));
        }
      }
      const iy = Math.round(ft.y);
      const alpha = Math.min(1, ft.life / Math.max(0.01, ft.maxLife * 0.25));
      ctx.save();
      ctx.globalAlpha = alpha;
      drawText(ft.text, ix, iy, ft.color);
      ctx.restore();
    }

    ctx.restore();
  }

  renderUiParticles(ctx: CanvasRenderingContext2D): void {
    this.drawParticlesFiltered(ctx, true);
  }
}
