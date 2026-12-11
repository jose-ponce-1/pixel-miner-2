import type { StratumId, ToolId } from '../sim/types';
import { PALETTE, STRATUM_THEMES } from './palette';

// Fuente bitmap 5x7 (7 filas de 5 bits cada una)
const FONT_5X7: Record<string, number[]> = {
  ' ': [0, 0, 0, 0, 0, 0, 0],
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 6, 8, 16, 31],
  '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [14, 16, 30, 17, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 1, 14],
  '+': [0, 4, 4, 31, 4, 4, 0],
  '-': [0, 0, 0, 31, 0, 0, 0],
  '*': [0, 21, 14, 31, 14, 21, 0],
  '×': [0, 17, 10, 4, 10, 17, 0],
  '/': [1, 2, 2, 4, 8, 8, 16],
  '(': [2, 4, 8, 8, 8, 4, 2],
  ')': [8, 4, 2, 2, 2, 4, 8],
  '[': [14, 8, 8, 8, 8, 8, 14],
  ']': [14, 2, 2, 2, 2, 2, 14],
  '%': [24, 25, 2, 4, 8, 19, 3],
  '.': [0, 0, 0, 0, 0, 12, 12],
  ',': [0, 0, 0, 0, 0, 4, 8],
  ':': [0, 12, 12, 0, 12, 12, 0],
  ';': [0, 12, 12, 0, 12, 4, 8],
  '!': [4, 4, 4, 4, 4, 0, 4],
  '?': [14, 17, 2, 4, 4, 0, 4],
  "'": [4, 4, 8, 0, 0, 0, 0],
  '"': [10, 10, 0, 0, 0, 0, 0],
  '=': [0, 0, 31, 0, 31, 0, 0],
  '>': [8, 4, 2, 1, 2, 4, 8],
  '<': [2, 4, 8, 16, 8, 4, 2],
  '→': [0, 4, 2, 31, 2, 4, 0],
  '—': [0, 0, 0, 31, 0, 0, 0],
  _: [0, 0, 0, 0, 0, 0, 31],
};

function normalizeChar(ch: string): string {
  const upper = ch.toUpperCase();
  const map: Record<string, string> = {
    Á: 'A',
    É: 'E',
    Í: 'I',
    Ó: 'O',
    Ú: 'U',
    Ü: 'U',
    Ñ: 'N',
    '¡': '!',
    '¿': '?',
  };
  return map[upper] ?? upper;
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
  const s = Math.max(1, Math.floor(scale));
  const charStep = 6 * s;
  const totalW = Math.max(0, text.length * charStep - s);
  let startX = Math.floor(x);
  if (align === 'center') startX = Math.floor(x - totalW / 2);
  else if (align === 'right') startX = Math.floor(x - totalW);
  const startY = Math.floor(y);

  ctx.fillStyle = color;
  for (let i = 0; i < text.length; i++) {
    const ch = normalizeChar(text[i]);
    const rows = FONT_5X7[ch] ?? FONT_5X7[' '];
    const cx = startX + i * charStep;
    for (let r = 0; r < 7; r++) {
      const bits = rows[r];
      if (bits === 0) continue;
      for (let c = 0; c < 5; c++) {
        if ((bits & (16 >> c)) !== 0) {
          ctx.fillRect(cx + c * s, startY + r * s, s, s);
        }
      }
    }
  }
}

export function measureBitmapText(text: string, scale = 1): number {
  if (text.length === 0) return 0;
  const s = Math.max(1, Math.floor(scale));
  return text.length * 6 * s - s;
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

function drawRockBase(ctx: CanvasRenderingContext2D, main: string, shade: string, light: string): void {
  px(ctx, 0, 0, 16, 16, PALETTE.ABYSS_BLACK);
  px(ctx, 1, 1, 14, 14, main);
  // Biseles superior/izquierdo
  px(ctx, 1, 1, 14, 2, light);
  px(ctx, 1, 1, 2, 13, light);
  // Sombra inferior/derecha
  px(ctx, 2, 13, 13, 2, shade);
  px(ctx, 13, 2, 2, 13, shade);
  // Textura rocosa pixel-art
  px(ctx, 4, 5, 2, 1, shade);
  px(ctx, 9, 4, 3, 1, light);
  px(ctx, 5, 10, 3, 1, shade);
  px(ctx, 10, 9, 2, 2, shade);
  px(ctx, 7, 7, 1, 1, light);
}

export class SpriteAtlas {
  readonly rocks: Record<StratumId, HTMLCanvasElement> = {} as Record<StratumId, HTMLCanvasElement>;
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

  constructor() {
    for (const s of [1, 2, 3, 4] as const) {
      const theme = STRATUM_THEMES[s];

      // Roca base 16x16
      const r = makeCanvas(16, 16);
      drawRockBase(r.ctx, theme.rockMain, theme.rockShade, theme.rockLight);
      this.rocks[s] = r.c;

      // Mena valiosa 16x16
      const o = makeCanvas(16, 16);
      drawRockBase(o.ctx, theme.rockMain, theme.rockShade, theme.rockLight);
      // Incrustaciones de mineral de alto contraste
      px(o.ctx, 3, 4, 4, 3, theme.oreShade);
      px(o.ctx, 3, 4, 3, 2, theme.oreMain);
      px(o.ctx, 4, 4, 1, 1, theme.oreLight);
      px(o.ctx, 9, 3, 4, 4, theme.oreShade);
      px(o.ctx, 9, 3, 3, 3, theme.oreMain);
      px(o.ctx, 10, 4, 1, 1, theme.oreLight);
      px(o.ctx, 5, 9, 5, 4, theme.oreShade);
      px(o.ctx, 6, 9, 3, 3, theme.oreMain);
      px(o.ctx, 7, 10, 1, 1, theme.oreLight);
      this.ores[s] = o.c;
    }

    // Veta explosiva (2 frames)
    const v0 = this.buildVolatileSprite(false);
    const v1 = this.buildVolatileSprite(true);
    this.volatileFrames = [v0, v1];

    // Geoda
    this.geode = this.buildGeodeSprite();

    // Roca Inestable (2 frames)
    this.unstableFrames = [this.buildUnstableSprite(false), this.buildUnstableSprite(true)];

    // Anclaje rúnico
    this.anchor = this.buildAnchorSprite();

    // Núcleo Cero 32x32 (2 frames)
    this.coreFrames = [this.buildCoreSprite(false), this.buildCoreSprite(true)];

    // 3 niveles de grietas
    this.cracks = [
      this.buildCrackSprite(1),
      this.buildCrackSprite(2),
      this.buildCrackSprite(3),
    ];

    // 3 herramientas
    this.tools = {
      pickaxe: this.buildPickaxeIcon(),
      sweeper: this.buildSweeperIcon(),
      blaster: this.buildBlasterIcon(),
    };

    // Dron 16x16 (2 frames)
    this.droneFrames = [this.buildDroneSprite(false), this.buildDroneSprite(true)];

    // Carga sísmica 16x16
    this.charge = this.buildChargeSprite();
  }

  private buildVolatileSprite(bright: boolean): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    drawRockBase(ctx, PALETTE.BASALT, PALETTE.ABYSS_BLACK, PALETTE.SHALE);
    const outer = bright ? PALETTE.SOLAR_AMBER : PALETTE.VEIN_ORANGE;
    const inner = bright ? PALETTE.BONE_WHITE : PALETTE.SOLAR_AMBER;
    // Grietas incandescentes diagonales
    px(ctx, 3, 3, 2, 2, PALETTE.ALERT_CRIMSON);
    px(ctx, 5, 5, 2, 2, outer);
    px(ctx, 7, 7, 2, 2, inner);
    px(ctx, 9, 9, 2, 2, outer);
    px(ctx, 11, 11, 2, 2, PALETTE.ALERT_CRIMSON);
    px(ctx, 10, 4, 2, 2, outer);
    px(ctx, 4, 10, 2, 2, outer);
    return c;
  }

  private buildGeodeSprite(): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    drawRockBase(ctx, PALETTE.BASALT, PALETTE.ABYSS_BLACK, PALETTE.SHALE);
    // Cavidad cristalina central
    px(ctx, 3, 3, 10, 10, PALETTE.ABYSS_BLACK);
    px(ctx, 4, 4, 8, 8, PALETTE.GEODE_VIOLET);
    px(ctx, 5, 5, 3, 5, PALETTE.CORE_MAGENTA);
    px(ctx, 8, 6, 3, 4, PALETTE.COBALT_CYAN);
    px(ctx, 6, 6, 1, 2, PALETTE.BONE_WHITE);
    px(ctx, 9, 7, 1, 1, PALETTE.BONE_WHITE);
    return c;
  }

  private buildUnstableSprite(pulse: boolean): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    drawRockBase(ctx, PALETTE.DEEP_WINE, PALETTE.ABYSS_BLACK, PALETTE.ALERT_CRIMSON);
    const core = pulse ? PALETTE.SOLAR_AMBER : PALETTE.ALERT_CRIMSON;
    // Símbolo de fractura y núcleo rojo parpadeante
    px(ctx, 6, 4, 4, 8, PALETTE.ABYSS_BLACK);
    px(ctx, 4, 6, 8, 4, PALETTE.ABYSS_BLACK);
    px(ctx, 6, 6, 4, 4, core);
    px(ctx, 7, 7, 2, 2, PALETTE.BONE_WHITE);
    return c;
  }

  private buildAnchorSprite(): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    px(ctx, 0, 0, 16, 16, PALETTE.ABYSS_BLACK);
    px(ctx, 1, 1, 14, 14, PALETTE.SHALE);
    px(ctx, 2, 2, 12, 12, PALETTE.BASALT);
    px(ctx, 4, 4, 8, 8, PALETTE.GEODE_VIOLET);
    px(ctx, 6, 6, 4, 4, PALETTE.CORE_MAGENTA);
    px(ctx, 7, 7, 2, 2, PALETTE.BONE_WHITE);
    // Remaches esquinas
    px(ctx, 2, 2, 2, 2, PALETTE.SILVER);
    px(ctx, 12, 2, 2, 2, PALETTE.SILVER);
    px(ctx, 2, 12, 2, 2, PALETTE.SILVER);
    px(ctx, 12, 12, 2, 2, PALETTE.SILVER);
    return c;
  }

  private buildCoreSprite(pulse: boolean): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(32, 32);
    px(ctx, 0, 0, 32, 32, PALETTE.ABYSS_BLACK);
    px(ctx, 2, 2, 28, 28, PALETTE.BASALT);
    px(ctx, 4, 4, 24, 24, PALETTE.DEEP_BLUE);
    px(ctx, 6, 6, 20, 20, PALETTE.GEODE_VIOLET);
    px(ctx, 9, 9, 14, 14, pulse ? PALETTE.CORE_MAGENTA : PALETTE.COBALT_CYAN);
    px(ctx, 12, 12, 8, 8, PALETTE.BONE_WHITE);
    // Conducciones hacia las 4 esquinas
    px(ctx, 2, 15, 28, 2, pulse ? PALETTE.CORE_MAGENTA : PALETTE.GEODE_VIOLET);
    px(ctx, 15, 2, 2, 28, pulse ? PALETTE.CORE_MAGENTA : PALETTE.GEODE_VIOLET);
    px(ctx, 13, 13, 6, 6, PALETTE.BONE_WHITE);
    return c;
  }

  private buildCrackSprite(stage: 1 | 2 | 3): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    ctx.fillStyle = PALETTE.ABYSS_BLACK;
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
    // Mango diagonal
    for (let i = 0; i < 9; i++) {
      px(ctx, 3 + i, 12 - i, 2, 2, PALETTE.VEIN_ORANGE);
    }
    // Cabeza metálica
    px(ctx, 6, 2, 7, 2, PALETTE.SILVER);
    px(ctx, 8, 3, 5, 2, PALETTE.BONE_WHITE);
    px(ctx, 12, 4, 2, 5, PALETTE.COBALT_CYAN);
    px(ctx, 4, 3, 3, 2, PALETTE.SOLAR_AMBER);
    return c;
  }

  private buildSweeperIcon(): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    // Cuerpo taladro
    px(ctx, 2, 5, 6, 6, PALETTE.SHALE);
    px(ctx, 3, 6, 4, 4, PALETTE.NEON_EMERALD);
    // Broca ancha en V
    px(ctx, 8, 3, 2, 10, PALETTE.SILVER);
    px(ctx, 10, 4, 2, 8, PALETTE.BONE_WHITE);
    px(ctx, 12, 6, 2, 4, PALETTE.SOLAR_AMBER);
    px(ctx, 14, 7, 1, 2, PALETTE.BONE_WHITE);
    return c;
  }

  private buildBlasterIcon(): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    // Cápsula sísmica
    px(ctx, 4, 4, 8, 8, PALETTE.ABYSS_BLACK);
    px(ctx, 5, 5, 6, 6, PALETTE.COBALT_CYAN);
    px(ctx, 6, 3, 4, 2, PALETTE.SILVER);
    px(ctx, 6, 11, 4, 2, PALETTE.SILVER);
    px(ctx, 3, 6, 2, 4, PALETTE.SILVER);
    px(ctx, 11, 6, 2, 4, PALETTE.SILVER);
    px(ctx, 7, 7, 2, 2, PALETTE.SOLAR_AMBER);
    return c;
  }

  private buildDroneSprite(wingUp: boolean): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    // Hélices
    const wy = wingUp ? 3 : 4;
    px(ctx, 2, wy, 4, 2, PALETTE.BONE_WHITE);
    px(ctx, 10, wy, 4, 2, PALETTE.BONE_WHITE);
    // Chasis
    px(ctx, 4, 5, 8, 6, PALETTE.ABYSS_BLACK);
    px(ctx, 5, 6, 6, 4, PALETTE.COBALT_CYAN);
    px(ctx, 6, 7, 4, 2, PALETTE.DARK_JADE);
    // Ojo / láser
    px(ctx, 7, 7, 2, 2, PALETTE.NEON_EMERALD);
    px(ctx, 7, 11, 2, 2, PALETTE.SOLAR_AMBER);
    return c;
  }

  private buildChargeSprite(): HTMLCanvasElement {
    const { c, ctx } = makeCanvas(16, 16);
    px(ctx, 4, 4, 8, 8, PALETTE.ABYSS_BLACK);
    px(ctx, 5, 5, 6, 6, PALETTE.DEEP_BLUE);
    px(ctx, 6, 6, 4, 4, PALETTE.COBALT_CYAN);
    px(ctx, 7, 7, 2, 2, PALETTE.BONE_WHITE);
    return c;
  }
}
