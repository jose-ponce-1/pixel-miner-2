import type { StratumId, ToolId } from '../sim/types';
import { PALETTE, STRATUM_THEMES, type StratumTheme } from './palette';

export const UI_FONT_FAMILY =
  '"Chakra Petch", "Segoe UI", "Trebuchet MS", Verdana, Arial, sans-serif';

function fontSpecForScale(scale: number): { font: string; yOffset: number; pxSize: number } {
  const s = Math.max(1, Math.floor(scale));
  if (s === 1) return { font: `700 10.5px ${UI_FONT_FAMILY}`, yOffset: -1, pxSize: 10.5 };
  if (s === 2) return { font: `700 18.5px ${UI_FONT_FAMILY}`, yOffset: -2, pxSize: 18.5 };
  if (s === 3) return { font: `700 28px ${UI_FONT_FAMILY}`, yOffset: -3, pxSize: 28 };
  return { font: `700 39px ${UI_FONT_FAMILY}`, yOffset: -4, pxSize: 39 };
}

export function drawBitmapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  scale = 1,
  align: 'left' | 'center' | 'right' = 'left'
): void {
  if (!text) return;
  const spec = fontSpecForScale(scale);
  ctx.save();
  ctx.font = spec.font;
  ctx.textBaseline = 'top';
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, Math.round(x), Math.round(y) + spec.yOffset);
  ctx.restore();
}

export function drawBitmapTextShadow(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  scale = 1,
  align: 'left' | 'center' | 'right' = 'left',
  shadowColor: string = PALETTE.SHADOW_INK
): void {
  if (!text) return;
  const s = Math.max(1, Math.floor(scale));
  const spec = fontSpecForScale(s);
  const ix = Math.round(x);
  const iy = Math.round(y) + spec.yOffset;
  ctx.save();
  ctx.font = spec.font;
  ctx.textBaseline = 'top';
  ctx.textAlign = align;
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = s >= 2 ? 3.4 : 2.4;
  ctx.strokeStyle = shadowColor;
  ctx.strokeText(text, ix, iy);
  ctx.fillStyle = shadowColor;
  ctx.fillText(text, ix, iy + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, ix, iy);
  ctx.restore();
}

export function wrapTextByWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
  scale = 1
): string[] {
  const words = text.toUpperCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const spec = fontSpecForScale(scale);
  ctx.save();
  ctx.font = spec.font;
  const lines: string[] = [];
  let current = '';

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  ctx.restore();
  return lines;
}

export function drawPixelStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  coreColor: string = PALETTE.TEXT_LIGHT
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const r = Math.max(1, Math.round(radius));
  ctx.fillStyle = color;
  ctx.fillRect(ix - r, iy, r * 2 + 1, 1);
  ctx.fillRect(ix, iy - r, 1, r * 2 + 1);
  if (r >= 3) {
    ctx.fillRect(ix - 1, iy - 1, 3, 3);
  }
  ctx.fillStyle = coreColor;
  ctx.fillRect(ix, iy, 1, 1);
}

export function measureBitmapText(text: string, scale = 1): number {
  if (text.length === 0) return 0;
  const spec = fontSpecForScale(scale);
  return Math.round(text.length * spec.pxSize * 0.68);
}

function makeCanvas(w: number, h: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function drawRockBase(
  ctx: CanvasRenderingContext2D,
  theme: Pick<StratumTheme, 'rockMain' | 'rockShade' | 'rockLight' | 'rockSpeck'>,
  variant: 0 | 1 | 2 = 0
): void {
  px(ctx, 0, 0, 16, 16, PALETTE.SHADOW_INK);
  px(ctx, 1, 1, 14, 14, theme.rockMain);
  // Biseles brillantes y jugosos
  px(ctx, 1, 1, 14, 1, theme.rockLight);
  px(ctx, 1, 1, 1, 13, theme.rockLight);
  px(ctx, 2, 2, 11, 1, theme.rockLight);
  px(ctx, 2, 2, 2, 1, PALETTE.TEXT_LIGHT);
  px(ctx, 2, 14, 13, 1, theme.rockShade);
  px(ctx, 14, 2, 1, 13, theme.rockShade);
  px(ctx, 3, 13, 11, 1, theme.rockShade);

  // Textura orgánica variada
  if (variant === 0) {
    px(ctx, 4, 5, 3, 1, theme.rockShade);
    px(ctx, 9, 4, 3, 1, theme.rockLight);
    px(ctx, 5, 10, 3, 1, theme.rockSpeck);
    px(ctx, 10, 9, 2, 2, theme.rockShade);
    px(ctx, 7, 7, 1, 1, theme.rockLight);
  } else if (variant === 1) {
    px(ctx, 3, 4, 2, 2, theme.rockLight);
    px(ctx, 8, 6, 4, 1, theme.rockShade);
    px(ctx, 4, 9, 2, 2, theme.rockShade);
    px(ctx, 10, 10, 2, 1, theme.rockSpeck);
    px(ctx, 6, 4, 1, 1, theme.rockSpeck);
  } else {
    px(ctx, 5, 4, 2, 1, theme.rockLight);
    px(ctx, 10, 5, 2, 2, theme.rockSpeck);
    px(ctx, 3, 8, 3, 1, theme.rockLight);
    px(ctx, 8, 10, 3, 2, theme.rockShade);
    px(ctx, 6, 7, 2, 1, theme.rockShade);
  }
}

export class SpriteAtlas {
  readonly rocks: Record<StratumId, [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement]> =
    {} as Record<StratumId, [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement]>;
  readonly ores: Record<StratumId, HTMLCanvasElement> = {} as Record<StratumId, HTMLCanvasElement>;
  readonly volatileFrames: [HTMLCanvasElement, HTMLCanvasElement];
  readonly geode: HTMLCanvasElement;
  readonly unstableFrames: [HTMLCanvasElement, HTMLCanvasElement];
  readonly anchor: HTMLCanvasElement;
  readonly coreFrames: [HTMLCanvasElement, HTMLCanvasElement];
  readonly cracks: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];
  readonly tools: Record<ToolId, HTMLCanvasElement>;
  readonly droneFrames: [HTMLCanvasElement, HTMLCanvasElement];
  readonly charge: HTMLCanvasElement;
  readonly lockIcon: HTMLCanvasElement;
  readonly coinLarge: HTMLCanvasElement;
  readonly coinSmall: HTMLCanvasElement;

  constructor() {
    for (const s of [1, 2, 3, 4, 5] as const) {
      const theme = STRATUM_THEMES[s];

      // 3 variantes de roca base 16x16
      const variants: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement] = [
        makeCanvas(16, 16).c,
        makeCanvas(16, 16).c,
        makeCanvas(16, 16).c,
      ];
      for (const v of [0, 1, 2] as const) {
        const ctx = variants[v].getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        drawRockBase(ctx, theme, v);
      }
      this.rocks[s] = variants;

      // Mena valiosa 16x16 con gemas cristalinas enmarcadas y destellos nítidos
      const o = makeCanvas(16, 16);
      drawRockBase(o.ctx, theme, 0);
      // Veta superior izquierda
      px(o.ctx, 2, 2, 6, 5, PALETTE.SHADOW_INK);
      px(o.ctx, 3, 3, 4, 3, theme.oreShade);
      px(o.ctx, 3, 3, 3, 2, theme.oreMain);
      px(o.ctx, 3, 3, 1, 1, theme.oreLight);
      // Veta superior derecha
      px(o.ctx, 9, 2, 5, 5, PALETTE.SHADOW_INK);
      px(o.ctx, 10, 3, 3, 3, theme.oreShade);
      px(o.ctx, 10, 3, 2, 2, theme.oreMain);
      px(o.ctx, 11, 3, 1, 1, theme.oreLight);
      // Veta inferior central escalonada
      px(o.ctx, 4, 8, 8, 6, PALETTE.SHADOW_INK);
      px(o.ctx, 5, 9, 6, 4, theme.oreShade);
      px(o.ctx, 6, 9, 4, 3, theme.oreMain);
      px(o.ctx, 7, 10, 2, 1, theme.oreLight);
      px(o.ctx, 8, 9, 1, 2, theme.oreLight);
      this.ores[s] = o.c;
    }

    this.volatileFrames = [this.buildVolatileSprite(false), this.buildVolatileSprite(true)];
    this.geode = this.buildGeodeSprite();
    this.unstableFrames = [this.buildUnstableSprite(false), this.buildUnstableSprite(true)];
    this.anchor = this.buildAnchorSprite();
    this.coreFrames = [this.buildCoreSprite(false), this.buildCoreSprite(true)];
    this.cracks = [
      this.buildCrackSprite(1),
      this.buildCrackSprite(2),
      this.buildCrackSprite(3),
    ];
    this.tools = {
      pickaxe: this.buildPickaxeIcon(),
      sweeper: this.buildSweeperIcon(),
      blaster: this.buildBlasterIcon(),
    };
    this.droneFrames = [this.buildDroneSprite(false), this.buildDroneSprite(true)];
    this.charge = this.buildChargeSprite();
    this.lockIcon = this.buildLockIcon();
    this.coinLarge = this.buildCoinLarge();
    this.coinSmall = this.buildCoinSmall();
  }

  private buildVolatileSprite(bright: boolean): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    drawRockBase(ctx, STRATUM_THEMES[4], 1);
    const mid = bright ? PALETTE.GOLD_BRIGHT : PALETTE.AMBER_FLAME;
    const tip = PALETTE.CORAL_BRIGHT;
    const core = bright ? PALETTE.TEXT_LIGHT : PALETTE.GOLD_BRIGHT;
    // Fisura térmica en X profundamente contrastada
    px(ctx, 2, 2, 4, 4, PALETTE.SHADOW_INK);
    px(ctx, 10, 2, 4, 4, PALETTE.SHADOW_INK);
    px(ctx, 2, 10, 4, 4, PALETTE.SHADOW_INK);
    px(ctx, 10, 10, 4, 4, PALETTE.SHADOW_INK);
    px(ctx, 4, 4, 8, 8, PALETTE.SHADOW_INK);

    px(ctx, 3, 3, 2, 2, tip);
    px(ctx, 11, 3, 2, 2, tip);
    px(ctx, 3, 11, 2, 2, tip);
    px(ctx, 11, 11, 2, 2, tip);
    px(ctx, 5, 5, 2, 2, mid);
    px(ctx, 9, 5, 2, 2, mid);
    px(ctx, 5, 9, 2, 2, mid);
    px(ctx, 9, 9, 2, 2, mid);
    px(ctx, 6, 6, 4, 4, core);
    px(ctx, 7, 7, 2, 2, PALETTE.TEXT_LIGHT);
    return c;
  }

  private buildGeodeSprite(): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    drawRockBase(ctx, STRATUM_THEMES[5], 2);
    // Cavidad octogonal biselada inconfundible
    px(ctx, 4, 2, 8, 12, PALETTE.SHADOW_INK);
    px(ctx, 2, 4, 12, 8, PALETTE.SHADOW_INK);
    px(ctx, 3, 3, 10, 10, PALETTE.SHADOW_INK);
    // Bisel iluminado superior izquierdo e inferior derecho
    px(ctx, 4, 2, 6, 1, STRATUM_THEMES[5].rockLight);
    px(ctx, 2, 4, 1, 6, STRATUM_THEMES[5].rockLight);
    px(ctx, 3, 3, 1, 1, PALETTE.TEXT_LIGHT);
    px(ctx, 5, 13, 6, 1, STRATUM_THEMES[5].rockShade);
    px(ctx, 13, 5, 1, 6, STRATUM_THEMES[5].rockShade);
    // Cristales prismáticos escalonados
    px(ctx, 4, 4, 8, 8, PALETTE.AMETHYST_MID);
    px(ctx, 5, 4, 6, 8, PALETTE.AMETHYST_BRIGHT);
    px(ctx, 4, 5, 8, 6, PALETTE.AMETHYST_BRIGHT);
    px(ctx, 5, 5, 3, 4, PALETTE.CORE_ROSE);
    px(ctx, 8, 5, 3, 5, PALETTE.CYAN_BRIGHT);
    px(ctx, 5, 9, 4, 2, PALETTE.GOLD_BRIGHT);
    px(ctx, 6, 6, 1, 2, PALETTE.TEXT_LIGHT);
    px(ctx, 9, 6, 1, 1, PALETTE.TEXT_LIGHT);
    px(ctx, 7, 9, 1, 1, PALETTE.TEXT_LIGHT);
    return c;
  }

  private buildUnstableSprite(pulse: boolean): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    drawRockBase(
      ctx,
      {
        rockMain: PALETTE.CORAL_MID,
        rockShade: PALETTE.CORAL_DEEP,
        rockLight: PALETTE.CORAL_BRIGHT,
        rockSpeck: PALETTE.SHADOW_INK,
      },
      0
    );
    const core = pulse ? PALETTE.GOLD_BRIGHT : PALETTE.LIME_SPARK;
    const corner = pulse ? PALETTE.GOLD_BRIGHT : PALETTE.CORAL_BRIGHT;
    // Escuadras de peligro en las 4 esquinas
    px(ctx, 2, 2, 2, 2, corner);
    px(ctx, 12, 2, 2, 2, corner);
    px(ctx, 2, 12, 2, 2, corner);
    px(ctx, 12, 12, 2, 2, corner);
    // Núcleo romboidal pulsante
    px(ctx, 6, 4, 4, 8, PALETTE.SHADOW_INK);
    px(ctx, 4, 6, 8, 4, PALETTE.SHADOW_INK);
    px(ctx, 5, 5, 6, 6, PALETTE.SHADOW_INK);
    px(ctx, 6, 6, 4, 4, core);
    px(ctx, 7, 5, 2, 6, core);
    px(ctx, 5, 7, 6, 2, core);
    px(ctx, 7, 7, 2, 2, PALETTE.TEXT_LIGHT);
    return c;
  }

  private buildAnchorSprite(): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    px(ctx, 0, 0, 16, 16, PALETTE.SHADOW_INK);
    px(ctx, 1, 1, 14, 14, PALETTE.GOLD_MID);
    px(ctx, 2, 2, 12, 12, PALETTE.AMETHYST_DEEP);
    px(ctx, 4, 4, 8, 8, PALETTE.AMETHYST_BRIGHT);
    px(ctx, 5, 5, 6, 6, PALETTE.CORE_ROSE);
    px(ctx, 6, 6, 4, 4, PALETTE.CYAN_BRIGHT);
    px(ctx, 7, 7, 2, 2, PALETTE.TEXT_LIGHT);
    px(ctx, 2, 2, 2, 2, PALETTE.GOLD_BRIGHT);
    px(ctx, 12, 2, 2, 2, PALETTE.GOLD_BRIGHT);
    px(ctx, 2, 12, 2, 2, PALETTE.GOLD_BRIGHT);
    px(ctx, 12, 12, 2, 2, PALETTE.GOLD_BRIGHT);
    return c;
  }

  private buildCoreSprite(pulse: boolean): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(32, 32);
    px(ctx, 0, 0, 32, 32, PALETTE.SHADOW_INK);
    px(ctx, 2, 2, 28, 28, PALETTE.GOLD_MID);
    px(ctx, 4, 4, 24, 24, PALETTE.CYAN_MID);
    px(ctx, 6, 6, 20, 20, PALETTE.AMETHYST_BRIGHT);
    px(ctx, 9, 9, 14, 14, pulse ? PALETTE.CORE_ROSE : PALETTE.CYAN_BRIGHT);
    px(ctx, 12, 12, 8, 8, PALETTE.GOLD_BRIGHT);
    px(ctx, 2, 15, 28, 2, pulse ? PALETTE.CORE_ROSE : PALETTE.CYAN_BRIGHT);
    px(ctx, 15, 2, 2, 28, pulse ? PALETTE.CORE_ROSE : PALETTE.CYAN_BRIGHT);
    px(ctx, 13, 13, 6, 6, PALETTE.TEXT_LIGHT);
    return c;
  }

  private buildCrackSprite(stage: 1 | 2 | 3): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillRect(7, 2, 1, 4);
    ctx.fillRect(8, 5, 2, 2);
    if (stage >= 2) {
      ctx.fillRect(5, 6, 3, 1);
      ctx.fillRect(4, 7, 2, 4);
      ctx.fillRect(9, 7, 2, 3);
    }
    if (stage >= 3) {
      ctx.fillRect(10, 9, 3, 2);
      ctx.fillRect(6, 10, 3, 4);
      ctx.fillRect(2, 4, 3, 2);
    }
    return c;
  }

  private buildPickaxeIcon(): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    for (let i = 0; i < 9; i++) {
      px(ctx, 3 + i, 12 - i, 2, 2, PALETTE.GOLD_MID);
    }
    px(ctx, 6, 2, 7, 2, PALETTE.CYAN_MID);
    px(ctx, 8, 3, 5, 2, PALETTE.TEXT_LIGHT);
    px(ctx, 12, 4, 2, 5, PALETTE.CYAN_BRIGHT);
    px(ctx, 4, 3, 3, 2, PALETTE.GOLD_BRIGHT);
    return c;
  }

  private buildSweeperIcon(): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    px(ctx, 2, 5, 6, 6, PALETTE.BORDER_STRONG);
    px(ctx, 3, 6, 4, 4, PALETTE.EMERALD_BRIGHT);
    px(ctx, 8, 3, 2, 10, PALETTE.CYAN_MID);
    px(ctx, 10, 4, 2, 8, PALETTE.TEXT_LIGHT);
    px(ctx, 12, 6, 2, 4, PALETTE.GOLD_BRIGHT);
    px(ctx, 14, 7, 1, 2, PALETTE.TEXT_LIGHT);
    return c;
  }

  private buildBlasterIcon(): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    px(ctx, 4, 4, 8, 8, PALETTE.SHADOW_INK);
    px(ctx, 5, 5, 6, 6, PALETTE.CYAN_BRIGHT);
    px(ctx, 6, 3, 4, 2, PALETTE.GOLD_MID);
    px(ctx, 6, 11, 4, 2, PALETTE.GOLD_MID);
    px(ctx, 3, 6, 2, 4, PALETTE.GOLD_MID);
    px(ctx, 11, 6, 2, 4, PALETTE.GOLD_MID);
    px(ctx, 7, 7, 2, 2, PALETTE.GOLD_BRIGHT);
    return c;
  }

  private buildDroneSprite(wingUp: boolean): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    const wy = wingUp ? 3 : 4;
    px(ctx, 2, wy, 4, 2, PALETTE.TEXT_LIGHT);
    px(ctx, 10, wy, 4, 2, PALETTE.TEXT_LIGHT);
    px(ctx, 4, 5, 8, 6, PALETTE.SHADOW_INK);
    px(ctx, 5, 6, 6, 4, PALETTE.CYAN_BRIGHT);
    px(ctx, 6, 7, 4, 2, PALETTE.CYAN_DEEP);
    px(ctx, 7, 7, 2, 2, PALETTE.EMERALD_BRIGHT);
    px(ctx, 7, 11, 2, 2, PALETTE.GOLD_BRIGHT);
    return c;
  }

  private buildChargeSprite(): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    px(ctx, 4, 4, 8, 8, PALETTE.SHADOW_INK);
    px(ctx, 5, 5, 6, 6, PALETTE.CYAN_MID);
    px(ctx, 6, 6, 4, 4, PALETTE.CYAN_BRIGHT);
    px(ctx, 7, 7, 2, 2, PALETTE.GOLD_BRIGHT);
    return c;
  }

  private buildLockIcon(): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(10, 10);
    px(ctx, 3, 1, 4, 1, PALETTE.TEXT_MUTED);
    px(ctx, 2, 2, 1, 3, PALETTE.TEXT_MUTED);
    px(ctx, 7, 2, 1, 3, PALETTE.TEXT_MUTED);
    px(ctx, 1, 5, 8, 4, PALETTE.BORDER_STRONG);
    px(ctx, 4, 6, 2, 2, PALETTE.PANEL_BG);
    return c;
  }

  private drawCoinMatrix(rows: readonly string[], pixelSize: number): HTMLCanvasElement {
    const size = rows.length * pixelSize;
    const { c, ctx } = makeCanvas(size, size);
    const palette: Record<string, string> = {
      K: PALETTE.SHADOW_INK,
      W: PALETTE.TEXT_LIGHT,
      Y: PALETTE.GOLD_BRIGHT,
      G: PALETTE.GOLD_MID,
      M: '#df6f0c',
      D: PALETTE.GOLD_DEEP,
    };
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      for (let col = 0; col < row.length; col++) {
        const fill = palette[row[col]];
        if (fill) {
          px(ctx, col * pixelSize, r * pixelSize, pixelSize, pixelSize, fill);
        }
      }
    }
    return c;
  }

  private buildCoinLarge(): HTMLCanvasElement {
    return this.drawCoinMatrix(
      [
        '..KKKK..',
        '.KYYYGK.',
        'KYWYDGGK',
        'KYGYDGMK',
        'KYGYDGMK',
        'KGGYDMMK',
        '.KGMMDK.',
        '..KKKK..',
      ],
      2
    );
  }

  private buildCoinSmall(): HTMLCanvasElement {
    return this.drawCoinMatrix(
      [
        '...KKKKKK...',
        '..KYYYYGGK..',
        '.KYWWGGGGGK.',
        'KYWGGYDGGGMK',
        'KYGGGYDGGGMK',
        'KYGGGYDGGGMK',
        'KYGGGYDGGGMK',
        'KGGGGYDGGMMK',
        'KGGGGGDGMMMK',
        '.KGGGMMMMDK.',
        '..KGGDDDDK..',
        '...KKKKKK...',
      ],
      1
    );
  }
}
