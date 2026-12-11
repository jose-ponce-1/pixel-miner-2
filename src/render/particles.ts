import { GRID_COLS, GRID_ROWS } from '../sim/catalog';
import type { BlockType, SimEvent } from '../sim/types';
import { GRID_RECT, TILE_SIZE } from '../ui/layout';
import { ALL_PALETTE_COLORS, PALETTE, STRATUM_THEMES } from './palette';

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

interface FloatingText {
  text: string;
  x: number;
  y: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
}

const MAX_PARTICLES = 250;

export class JuiceSystem {
  private particles: Particle[] = [];
  private rings: RingWave[] = [];
  private texts: FloatingText[] = [];
  private hitFlashTimers: Float32Array = new Float32Array(GRID_COLS * GRID_ROWS);
  private squashTimers: Float32Array = new Float32Array(GRID_COLS * GRID_ROWS);
  private hitstopTimer = 0;
  private trauma = 0;
  private coreBlastTimer = 0;

  constructor() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        color: PALETTE.BONE_WHITE,
        life: 0,
        maxLife: 0.3,
        gravity: 160,
      });
    }
  }

  reset(): void {
    for (const p of this.particles) p.active = false;
    this.rings.length = 0;
    this.texts.length = 0;
    this.hitFlashTimers.fill(0);
    this.squashTimers.fill(0);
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
    gravity = 180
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
        return;
      }
    }
  }

  private spawnBurst(col: number, row: number, color: string, count: number, speed = 70): void {
    const cx = GRID_RECT.x + col * TILE_SIZE + 8;
    const cy = GRID_RECT.y + row * TILE_SIZE + 8;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.6;
      const spd = speed * (0.4 + Math.random() * 0.8);
      this.spawnParticle(
        cx + (Math.random() - 0.5) * 6,
        cy + (Math.random() - 0.5) * 6,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 20,
        Math.random() < 0.45 ? 3 : 2,
        color,
        0.25 + Math.random() * 0.25
      );
    }
  }

  private spawnText(col: number, row: number, text: string, color: string, life = 0.65): void {
    if (this.texts.length >= 36) this.texts.shift();
    const cx = GRID_RECT.x + col * TILE_SIZE + 8 + (Math.random() - 0.5) * 6;
    const cy = GRID_RECT.y + row * TILE_SIZE + 2;
    this.texts.push({
      text,
      x: cx,
      y: cy,
      vy: -22,
      color,
      life,
      maxLife: life,
    });
  }

  private colorForBlock(blockType: BlockType, stratum: 1 | 2 | 3 | 4): string {
    const theme = STRATUM_THEMES[stratum];
    switch (blockType) {
      case 'ore':
        return theme.oreMain;
      case 'volatile':
        return PALETTE.VEIN_ORANGE;
      case 'geode':
        return PALETTE.GEODE_VIOLET;
      case 'unstable':
        return PALETTE.ALERT_CRIMSON;
      case 'anchor':
      case 'core':
        return PALETTE.CORE_MAGENTA;
      default:
        return theme.rockLight;
    }
  }

  consumeEvents(events: SimEvent[], stratum: 1 | 2 | 3 | 4): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'hit': {
          const idx = ev.row * GRID_COLS + ev.col;
          if (idx >= 0 && idx < this.hitFlashTimers.length) {
            this.hitFlashTimers[idx] = 0.034; // ~2 frames
            this.squashTimers[idx] = 0.11;   // 110ms
          }
          if (ev.crit) {
            this.hitstopTimer = Math.max(this.hitstopTimer, 0.025);
            this.trauma = Math.min(1, this.trauma + 0.22);
            this.spawnBurst(ev.col, ev.row, PALETTE.SOLAR_AMBER, 6, 90);
            this.spawnText(ev.col, ev.row, `${ev.damage}!`, PALETTE.SOLAR_AMBER, 0.55);
          } else if (ev.source !== 'drone') {
            this.spawnBurst(ev.col, ev.row, this.colorForBlock(ev.blockType, stratum), 2, 45);
          }
          break;
        }
        case 'block_break': {
          const color = this.colorForBlock(ev.blockType, stratum);
          this.spawnBurst(ev.col, ev.row, color, ev.blockType === 'ore' ? 10 : 6, 80);
          if (ev.value > 0) {
            const txtColor =
              ev.blockType === 'ore' || ev.cleanUnstable
                ? PALETTE.SOLAR_AMBER
                : PALETTE.BONE_WHITE;
            this.spawnText(ev.col, ev.row, `+${ev.value}`, txtColor, 0.65);
          }
          break;
        }
        case 'chain_explosion': {
          const cx = GRID_RECT.x + ev.col * TILE_SIZE + 8;
          const cy = GRID_RECT.y + ev.row * TILE_SIZE + 8;
          this.rings.push({
            x: cx,
            y: cy,
            radius: 4,
            maxRadius: (ev.radius + 0.7) * TILE_SIZE,
            color: ev.source === 'charge' ? PALETTE.COBALT_CYAN : PALETTE.VEIN_ORANGE,
            life: 0.24,
            maxLife: 0.24,
          });
          this.spawnBurst(
            ev.col,
            ev.row,
            ev.source === 'charge' ? PALETTE.COBALT_CYAN : PALETTE.SOLAR_AMBER,
            12,
            115
          );
          this.trauma = Math.min(1, this.trauma + 0.3 + Math.min(0.3, ev.chainStep * 0.08));
          if (ev.chainStep >= 3) {
            this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
            this.spawnText(ev.col, ev.row, `CADENA x${ev.chainStep}`, PALETTE.SOLAR_AMBER, 0.8);
          }
          break;
        }
        case 'geode': {
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
          this.trauma = Math.min(1, this.trauma + 0.28);
          const cx = GRID_RECT.x + ev.col * TILE_SIZE + 8;
          const cy = GRID_RECT.y + ev.row * TILE_SIZE + 8;
          this.rings.push({
            x: cx,
            y: cy,
            radius: 4,
            maxRadius: 34,
            color: PALETTE.GEODE_VIOLET,
            life: 0.32,
            maxLife: 0.32,
          });
          if (ev.effect === 'gems') {
            this.spawnText(ev.col, ev.row, `GEMAS +${ev.amount}`, PALETTE.SOLAR_AMBER, 0.9);
          } else if (ev.effect === 'air') {
            this.spawnText(ev.col, ev.row, `+${ev.amount} E`, PALETTE.NEON_EMERALD, 0.9);
          } else if (ev.effect === 'frenzy') {
            this.spawnText(ev.col, ev.row, 'FRENESI!', PALETTE.CORE_MAGENTA, 0.9);
          } else {
            this.spawnText(ev.col, ev.row, 'PULSO 5x5', PALETTE.COBALT_CYAN, 0.9);
          }
          break;
        }
        case 'unstable_penalty': {
          this.trauma = Math.min(1, this.trauma + (ev.broken ? 0.4 : 0.16));
          this.spawnText(
            ev.col,
            ev.row,
            `-${Math.round(ev.energyLost)} E`,
            PALETTE.ALERT_CRIMSON,
            0.7
          );
          break;
        }
        case 'core_deflect': {
          this.spawnText(
            ev.col,
            ev.row,
            ev.reason === 'locked' ? 'REQ LLAVE' : 'ESCUDO!',
            PALETTE.GEODE_VIOLET,
            0.6
          );
          break;
        }
        case 'core_pulse': {
          this.trauma = Math.min(1, this.trauma + 0.35);
          this.rings.push({
            x: GRID_RECT.x + 11 * TILE_SIZE,
            y: GRID_RECT.y + 7 * TILE_SIZE,
            radius: 16,
            maxRadius: 190,
            color: PALETTE.CORE_MAGENTA,
            life: 0.45,
            maxLife: 0.45,
          });
          break;
        }
        case 'core_break': {
          this.hitstopTimer = 0.25;
          this.trauma = 1.0;
          this.coreBlastTimer = 1.4;
          const cx = GRID_RECT.x + 11 * TILE_SIZE;
          const cy = GRID_RECT.y + 7 * TILE_SIZE;
          for (let i = 0; i < ALL_PALETTE_COLORS.length; i++) {
            const ang = (Math.PI * 2 * i) / ALL_PALETTE_COLORS.length;
            for (let j = 0; j < 4; j++) {
              const spd = 65 + j * 45;
              this.spawnParticle(
                cx,
                cy,
                Math.cos(ang + j * 0.1) * spd,
                Math.sin(ang + j * 0.1) * spd,
                3,
                ALL_PALETTE_COLORS[i],
                0.9 + j * 0.15,
                40
              );
            }
          }
          this.rings.push({
            x: cx,
            y: cy,
            radius: 8,
            maxRadius: 220,
            color: PALETTE.BONE_WHITE,
            life: 0.85,
            maxLife: 0.85,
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
    const mag = this.trauma * this.trauma * 4;
    const dx = Math.round(Math.sin(timeSec * 85) * mag);
    const dy = Math.round(Math.cos(timeSec * 97) * mag);
    return { dx, dy };
  }

  getTileVisualState(col: number, row: number): { flash: boolean; sx: number; sy: number } {
    const idx = row * GRID_COLS + col;
    const flash = this.hitFlashTimers[idx] > 0;
    const sq = this.squashTimers[idx];
    if (sq <= 0) return { flash, sx: 1, sy: 1 };
    const k = sq / 0.11;
    return {
      flash,
      sx: 1 + 0.18 * k,
      sy: 1 - 0.16 * k,
    };
  }

  renderParticlesAndTexts(
    ctx: CanvasRenderingContext2D,
    drawText: (text: string, x: number, y: number, color: string) => void
  ): void {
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

    for (const p of this.particles) {
      if (!p.active) continue;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }

    for (const ft of this.texts) {
      const ix = Math.round(ft.x);
      const iy = Math.round(ft.y);
      drawText(ft.text, ix + 1, iy + 1, PALETTE.ABYSS_BLACK);
      drawText(ft.text, ix, iy, ft.color);
    }
  }
}
