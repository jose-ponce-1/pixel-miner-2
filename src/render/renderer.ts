import { getSanctuaryBounds } from '../sim/board';
import {
  CORE_PULSE_INTERVAL,
  GRID_TIERS,
  MAX_ACTIVE_CHARGES,
  NODE_IDS,
  STRATA,
  TOOLS,
  UPGRADE_NODES,
  getSubLevelModifier,
} from '../sim/catalog';
import {
  blasterRadius,
  canBuyNode,
  descentMultiplier,
  droneStats,
  fromDepthIndex,
  getGridDimensionsForState,
  getMaxUnlockedSubLevelForStratum,
  getNodeCost,
  getUpgradeStatPreview,
  isNodeUnlocked,
  isToolUnlocked,
  passiveDrain,
  salvageFactor,
  toDepthIndex,
} from '../sim/economy';
import type {
  NodeId,
  PersistentState,
  RunState,
  RunSummary,
  StratumId,
  SubLevel,
  ToolId,
} from '../sim/types';
import {
  AUTO_MINE_BTN_RECT,
  BOARD_FRAME_RECT,
  BOARD_INNER_RECT,
  BUY_NODE_BTN_RECT,
  DESCEND_BTN_RECT,
  DOCK_RECT,
  DRONE_STATUS_RECT,
  EXPANSION_TIER_RECTS,
  EXPORT_BTN_RECT,
  EXTRACT_BTN_RECT,
  FULLSCREEN_BTN_RECT,
  HUD_RECT,
  IMPORT_BTN_RECT,
  INSPECTOR_PANEL_RECT,
  MUSIC_BTN_RECT,
  MUTE_BTN_RECT,
  NODE_POSITIONS,
  OVERDRIVE_BTN_RECT,
  PAUSE_EXTRACT_BTN_RECT,
  PAUSE_MODAL_RECT,
  PAUSE_MUSIC_DEC_RECT,
  PAUSE_MUSIC_INC_RECT,
  PAUSE_RESUME_BTN_RECT,
  PAUSE_SFX_DEC_RECT,
  PAUSE_SFX_INC_RECT,
  RESET_BTN_RECT,
  SIDE_PANEL_RECT,
  START_RUN_BTN_RECT,
  STRATUM_SEAL_RECTS,
  STRATUM_SELECT_RECTS,
  SUBLEVEL_SELECT_RECTS,
  SUMMARY_CLOSE_BTN_RECT,
  SUMMARY_MODAL_RECT,
  TITLE_NEW_BTN_RECT,
  TOOL_BTN_RECTS,
  TREE_PANEL_RECT,
  VICTORY_CONTINUE_BTN_RECT,
  VICTORY_OVERDRIVE_BTN_RECT,
  computeGridLayout,
  getTitlePlayBtnRect,
  pointInRect,
  type GridLayout,
  type Rect,
} from '../ui/layout';
import { JuiceSystem } from './particles';
import { PALETTE, SPARKLE_RAINBOW, STRATUM_THEMES, type StratumTheme } from './palette';
import {
  SpriteAtlas,
  UI_FONT_FAMILY,
  drawBitmapText,
  drawBitmapTextShadow,
  drawPixelStar,
  wrapTextByWidth,
} from './sprites';
import { LOGICAL_H, LOGICAL_W } from './viewport';

const ROMAN_TIERS: Record<1 | 2 | 3 | 4, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
};

const EXPANSION_NEXT_HINTS: Record<1 | 2 | 3 | 4, string> = {
  1: 'SIG. II: TALADRO [N06]',
  2: 'SIG. III: CADENA NV2 / CARGAS',
  3: 'SIG. IV: CARGAS + DRONES NV2',
  4: 'EXPANSIÓN MÁXIMA ACTIVA',
};

const EXPANSION_REQS: Record<1 | 2 | 3 | 4, string> = {
  1: 'INICIAL · ACTIVO',
  2: 'REQ: TALADRO [N06]',
  3: 'REQ: CADENA NV2 O CARGAS [N08]',
  4: 'REQ: CARGAS [N08] + DRONES NV2',
};

interface TooltipLine {
  text: string;
  color: string;
}

export type ScreenMode = 'title' | 'mining' | 'workshop' | 'victory';

export interface RenderContextState {
  screen: ScreenMode;
  persistent: PersistentState;
  run: RunState | null;
  selectedNode: NodeId;
  pointerX: number;
  pointerY: number;
  pointerDown: boolean;
  pointerCol: number | null;
  pointerRow: number | null;
  timeSec: number;
  renderScale: number;
  isFullscreen: boolean;
  resetArmed: boolean;
  paused: boolean;
  extractArmed: boolean;
  displayedBank: number;
  displayedBag: number;
  musicMuted: boolean;
  musicVolume: number;
  sfxVolume: number;
  gateFlash: number;
  transitionAlpha: number;
  descentBanner: { zone: string; mod: string; progress: number } | null;
  summaryOverlay: RunSummary | null;
  toastText: string | null;
}

function formatNumber(n: number): string {
  const num = Math.floor(n);
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 10_000) return `${(num / 1000).toFixed(1)}K`;
  return String(num);
}

function formatDuration(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export class PixelRenderer {
  private readonly sprites = new SpriteAtlas();
  private pointerDown = false;

  private drawStageBackdrop(ctx: CanvasRenderingContext2D): void {
    const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
    grad.addColorStop(0, '#e3c598');
    grad.addColorStop(1, '#cfa670');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    ctx.fillStyle = 'rgba(156, 120, 82, 0.14)';
    for (let y = 10; y < LOGICAL_H; y += 20) {
      for (let x = 10; x < LOGICAL_W; x += 20) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }

  private fillPanelInterior(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    bg: string
  ): void {
    let creamTop: string | null = null;
    let creamBottom: string | null = null;
    if (bg === PALETTE.PANEL_BG) {
      creamTop = '#fffdf8';
      creamBottom = '#fff5e1';
    } else if (bg === PALETTE.PANEL_INNER) {
      creamTop = '#f4dfc2';
      creamBottom = '#e7c89a';
    } else if (bg === PALETTE.PANEL_RAISED) {
      creamTop = '#ffffff';
      creamBottom = '#fbf3e4';
    }

    if (creamTop && creamBottom) {
      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, creamTop);
      grad.addColorStop(1, creamBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);
    } else {
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, w, h);
      const sheen = ctx.createLinearGradient(0, y, 0, y + h);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
      sheen.addColorStop(0.55, 'rgba(255, 255, 255, 0.03)');
      sheen.addColorStop(1, 'rgba(0, 0, 0, 0.06)');
      ctx.fillStyle = sheen;
      ctx.fillRect(x, y, w, h);
    }
    if (h >= 24) {
      ctx.fillStyle = 'rgba(36, 18, 12, 0.12)';
      ctx.fillRect(x, y + h - 2, w, 2);
    }
  }

  private drawCornerRivets(ctx: CanvasRenderingContext2D, r: Rect, border: string): void {
    if (r.w < 28 || r.h < 28) return;
    const pts: Array<[number, number]> = [
      [r.x + 6, r.y + 6],
      [r.x + r.w - 9, r.y + 6],
      [r.x + 6, r.y + r.h - 9],
      [r.x + r.w - 9, r.y + r.h - 9],
    ];
    for (const [rx, ry] of pts) {
      ctx.fillStyle = border;
      ctx.fillRect(rx, ry, 3, 3);
      ctx.fillStyle = PALETTE.TEXT_LIGHT;
      ctx.fillRect(rx, ry, 1, 1);
      ctx.fillStyle = PALETTE.SHADOW_INK;
      ctx.fillRect(rx + 2, ry + 2, 1, 1);
    }
  }

  private drawPanel(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    bg: string,
    border: string,
    innerBevel?: string,
    rivets = false,
    dropShadow = false
  ): void {
    if (dropShadow) {
      ctx.fillStyle = 'rgba(36, 18, 12, 0.18)';
      ctx.fillRect(r.x + 4, r.y + 4, r.w, r.h);
      ctx.fillStyle = PALETTE.PANEL_SHADOW;
      ctx.fillRect(r.x + 2, r.y + 2, r.w, r.h);
    }
    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = border;
    ctx.fillRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
    this.fillPanelInterior(ctx, r.x + 4, r.y + 4, r.w - 8, r.h - 8, bg);
    if (innerBevel) {
      ctx.fillStyle = innerBevel;
      ctx.fillRect(r.x + 4, r.y + 4, r.w - 8, 2);
    }
    if (rivets) {
      this.drawCornerRivets(ctx, r, border);
    }
  }

  private drawButton(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    label: string,
    opts: {
      bg: string;
      border: string;
      textColor: string;
      disabled?: boolean;
      hovered?: boolean;
      subLabel?: string;
      subColor?: string;
      shadowText?: boolean;
    }
  ): void {
    const bg = opts.disabled ? PALETTE.PANEL_INNER : opts.bg;
    const border = opts.disabled
      ? PALETTE.BORDER_MUTED
      : opts.hovered
      ? PALETTE.GOLD_BRIGHT
      : opts.border;
    const textColor = opts.disabled ? PALETTE.TEXT_MUTED : opts.textColor;
    const pressed = !opts.disabled && Boolean(opts.hovered) && this.pointerDown;
    const ry = pressed ? r.y + 1 : r.y;

    if (!opts.disabled && !pressed) {
      ctx.fillStyle = 'rgba(36, 18, 12, 0.22)';
      ctx.fillRect(r.x + 2, ry + 2, r.w, r.h);
    }

    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillRect(r.x, ry, r.w, r.h);
    ctx.fillStyle = border;
    ctx.fillRect(r.x + 2, ry + 2, r.w - 4, r.h - 4);
    ctx.fillStyle = bg;
    ctx.fillRect(r.x + 4, ry + 4, r.w - 8, r.h - 8);

    if (!opts.disabled) {
      ctx.fillStyle = opts.hovered ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(r.x + 4, ry + 4, r.w - 8, Math.max(2, Math.floor((r.h - 8) / 2)));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.fillRect(r.x + 4, ry + 4, r.w - 8, pressed ? 1 : 2);
      ctx.fillStyle = 'rgba(36, 18, 12, 0.36)';
      ctx.fillRect(r.x + 4, ry + r.h - (pressed ? 5 : 7), r.w - 8, pressed ? 1 : 3);
      if (opts.hovered) {
        ctx.strokeStyle = PALETTE.GOLD_BRIGHT;
        ctx.lineWidth = 1;
        ctx.strokeRect(r.x + 4.5, ry + 4.5, r.w - 9, r.h - 9);
      }
    } else {
      ctx.fillStyle = 'rgba(36, 18, 12, 0.13)';
      ctx.fillRect(r.x + 4, ry + 4, r.w - 8, 2);
    }

    if (!label && !opts.subLabel) return;

    const useShadow = opts.shadowText !== false && !opts.disabled;
    const drawLabel = (txt: string, x: number, y: number, col: string) => {
      if (useShadow) {
        drawBitmapTextShadow(ctx, txt, x, y, col, 1, 'center');
      } else {
        drawBitmapText(ctx, txt, x, y, col, 1, 'center');
      }
    };

    if (opts.subLabel) {
      drawLabel(label, r.x + r.w / 2, ry + 10, textColor);
      const subCol = opts.disabled ? PALETTE.TEXT_MUTED : opts.subColor ?? PALETTE.GOLD_BRIGHT;
      if (useShadow) {
        drawBitmapTextShadow(ctx, opts.subLabel, r.x + r.w / 2, ry + 25, subCol, 1, 'center');
      } else {
        drawBitmapText(ctx, opts.subLabel, r.x + r.w / 2, ry + 25, subCol, 1, 'center');
      }
    } else {
      drawLabel(label, r.x + r.w / 2, ry + Math.floor((r.h - 10) / 2), textColor);
    }
  }

  private drawProgressBar(
    ctx: CanvasRenderingContext2D,
    opts: {
      x: number;
      y: number;
      w: number;
      h: number;
      ratio: number;
      fillColor: string;
      highlightColor: string;
      shimmerTime?: number;
      ticks?: number[];
      troughColor?: string;
    }
  ): void {
    const clamped = Math.max(0, Math.min(1, opts.ratio));
    const innerW = Math.max(0, opts.w - 4);
    const innerH = Math.max(0, opts.h - 4);
    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillRect(opts.x, opts.y, opts.w, opts.h);
    ctx.fillStyle = opts.troughColor ?? PALETTE.BAR_TROUGH;
    ctx.fillRect(opts.x + 2, opts.y + 2, innerW, innerH);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(opts.x + 2, opts.y + 2, innerW, 2);

    const fillW = Math.round(innerW * clamped);
    if (fillW > 0 && innerH > 0) {
      ctx.fillStyle = opts.fillColor;
      ctx.fillRect(opts.x + 2, opts.y + 2, fillW, innerH);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(opts.x + 2, opts.y + 2, fillW, Math.max(2, Math.floor(innerH * 0.45)));
      ctx.fillStyle = opts.highlightColor;
      ctx.fillRect(opts.x + 2, opts.y + 2, fillW, Math.min(3, innerH));
      if (innerH >= 6) {
        ctx.fillStyle = 'rgba(36, 18, 12, 0.25)';
        ctx.fillRect(opts.x + 2, opts.y + opts.h - 4, fillW, 2);
      }
      if (opts.shimmerTime !== undefined) {
        this.drawBarShimmer(ctx, opts.x + 2, opts.y + 2, fillW, innerH, opts.shimmerTime);
      }
    }

    if (opts.ticks) {
      ctx.fillStyle = PALETTE.SHADOW_INK;
      const notchH = Math.min(4, Math.max(2, Math.floor(innerH * 0.28)));
      for (const frac of opts.ticks) {
        const tx = opts.x + 2 + Math.round(innerW * frac);
        ctx.fillRect(tx, opts.y + 2, 2, notchH);
        ctx.fillRect(tx, opts.y + 2 + innerH - notchH, 2, notchH);
      }
    }
  }

  private drawMiniDroneIcon(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    wingUp: boolean
  ): void {
    const wy = wingUp ? y : y + 1;
    ctx.fillStyle = PALETTE.TEXT_LIGHT;
    ctx.fillRect(x, wy, 3, 2);
    ctx.fillRect(x + 7, wy, 3, 2);
    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillRect(x + 2, y + 1, 6, 5);
    ctx.fillStyle = PALETTE.CYAN_BRIGHT;
    ctx.fillRect(x + 3, y + 2, 4, 3);
    ctx.fillStyle = PALETTE.EMERALD_BRIGHT;
    ctx.fillRect(x + 4, y + 3, 2, 1);
    ctx.fillStyle = PALETTE.GOLD_BRIGHT;
    ctx.fillRect(x + 4, y + 6, 2, 2);
  }

  private drawSegmentedBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    level: number,
    maxLevel: number,
    maxed: boolean,
    unlocked: boolean,
    shimmerTime?: number
  ): void {
    const segCount = Math.max(1, maxLevel);
    const innerW = Math.max(2, w - 2);
    const innerH = Math.max(2, h - 2);

    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = maxed
      ? PALETTE.EMERALD_DEEP
      : unlocked
      ? PALETTE.BAR_TROUGH
      : PALETTE.BORDER_MUTED;
    ctx.fillRect(x + 1, y + 1, innerW, innerH);

    const filledW =
      level >= segCount ? innerW : Math.round((innerW * Math.max(0, level)) / segCount);
    if (filledW > 0) {
      ctx.fillStyle = maxed ? PALETTE.GOLD_BRIGHT : PALETTE.EMERALD_MID;
      ctx.fillRect(x + 1, y + 1, filledW, innerH);
      ctx.fillStyle = maxed ? PALETTE.TEXT_LIGHT : PALETTE.EMERALD_BRIGHT;
      ctx.fillRect(x + 1, y + 1, filledW, 1);
      if (maxed && shimmerTime !== undefined && filledW >= 14) {
        this.drawBarShimmer(ctx, x + 1, y + 1, filledW, innerH + 2, shimmerTime);
      }
    }

    ctx.fillStyle = PALETTE.SHADOW_INK;
    for (let i = 1; i < segCount; i++) {
      const divX = x + 1 + Math.round((innerW * i) / segCount);
      ctx.fillRect(divX, y + 1, 1, innerH);
    }
  }

  private drawCoinIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (r >= 7) {
      ctx.drawImage(this.sprites.coinLarge, Math.round(cx - 8), Math.round(cy - 8));
    } else {
      ctx.drawImage(this.sprites.coinSmall, Math.round(cx - 6), Math.round(cy - 6));
    }
    ctx.restore();
  }

  private drawBoltIcon(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + 4, y);
    ctx.lineTo(x, y + 5);
    ctx.lineTo(x + 3, y + 5);
    ctx.lineTo(x + 2, y + 10);
    ctx.lineTo(x + 7, y + 4);
    ctx.lineTo(x + 4, y + 4);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  private drawDiamondRule(
    ctx: CanvasRenderingContext2D,
    cx: number,
    y: number,
    halfW: number,
    lineColor: string,
    gemColor: string
  ): void {
    ctx.fillStyle = lineColor;
    ctx.fillRect(cx - halfW, y, halfW * 2, 2);
    const drawDiamond = (dx: number, dy: number, s: number, fill: string) => {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = PALETTE.SHADOW_INK;
      ctx.fillRect(-s - 1, -s - 1, (s + 1) * 2, (s + 1) * 2);
      ctx.fillStyle = fill;
      ctx.fillRect(-s, -s, s * 2, s * 2);
      ctx.restore();
    };
    drawDiamond(cx - halfW, y + 1, 2.5, gemColor);
    drawDiamond(cx, y + 1, 3.2, gemColor);
    drawDiamond(cx + halfW, y + 1, 2.5, gemColor);
  }

  private drawBankPill(ctx: CanvasRenderingContext2D, r: Rect, credits: number): void {
    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = PALETTE.GOLD_MID;
    ctx.fillRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);

    const grad = ctx.createLinearGradient(0, r.y + 4, 0, r.y + r.h - 4);
    grad.addColorStop(0, '#f6e4c8');
    grad.addColorStop(1, '#e9cb9e');
    ctx.fillStyle = grad;
    ctx.fillRect(r.x + 4, r.y + 4, r.w - 8, r.h - 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fillRect(r.x + 4, r.y + 4, r.w - 8, 1);

    this.drawCoinIcon(ctx, r.x + 16, r.y + Math.floor(r.h / 2), 8);

    ctx.save();
    ctx.font = `700 8px ${UI_FONT_FAMILY}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.TEXT_MUTED;
    ctx.fillText('BANCO', r.x + 29, r.y + 5);

    const valText = `${formatNumber(credits)} CR`;
    const maxValW = Math.max(48, r.w - 64);
    const vx = r.x + r.w - 9;
    const vy = r.y + r.h - 5;
    ctx.font = `700 16px ${UI_FONT_FAMILY}`;
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'right';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.SHADOW_INK;
    ctx.strokeText(valText, vx, vy, maxValW);
    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillText(valText, vx, vy + 1, maxValW);
    ctx.fillStyle = PALETTE.GOLD_MID;
    ctx.fillText(valText, vx, vy, maxValW);
    ctx.restore();
  }

  private drawTooltip(
    ctx: CanvasRenderingContext2D,
    anchorX: number,
    anchorY: number,
    lines: TooltipLine[]
  ): void {
    if (lines.length === 0) return;
    ctx.save();
    ctx.font = `700 10px ${UI_FONT_FAMILY}`;
    let maxW = 0;
    for (const line of lines) {
      maxW = Math.max(maxW, Math.ceil(ctx.measureText(line.text).width));
    }
    const padX = 9;
    const padY = 6;
    const lineH = 13;
    const w = maxW + padX * 2 + 4;
    const h = lines.length * lineH + padY * 2 + 2;

    const x = Math.max(8, Math.min(LOGICAL_W - w - 8, Math.round(anchorX - w / 2)));
    let y = Math.round(anchorY - h - 8);
    if (y < 8) {
      y = Math.min(LOGICAL_H - h - 8, Math.round(anchorY + 12));
    }

    ctx.fillStyle = 'rgba(36, 18, 12, 0.28)';
    ctx.fillRect(x + 3, y + 3, w, h);
    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = PALETTE.GOLD_MID;
    ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    this.fillPanelInterior(ctx, x + 3, y + 3, w - 6, h - 6, PALETTE.PANEL_BG);

    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    for (let i = 0; i < lines.length; i++) {
      ctx.fillStyle = lines[i].color;
      ctx.fillText(lines[i].text, x + padX + 2, y + padY + 1 + i * lineH);
    }
    ctx.restore();
  }

  private drawBoardBackdrop(
    ctx: CanvasRenderingContext2D,
    gx: number,
    gy: number,
    w: number,
    h: number,
    stratum: StratumId,
    theme: StratumTheme,
    cols: number,
    rows: number,
    ts: number
  ): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(gx, gy, w, h);
    ctx.clip();

    ctx.fillStyle = theme.backdrop;
    ctx.fillRect(gx, gy, w, h);

    if (stratum === 1) {
      // Corteza de Ámbar: estratos sedimentarios y pequeños fósiles en diamante
      ctx.fillStyle = theme.backdropDot;
      ctx.globalAlpha = 0.2;
      for (let y = gy + ts; y < gy + h; y += ts * 2) {
        ctx.fillRect(gx, y, w, 2);
      }
      ctx.fillStyle = theme.rockLight;
      ctx.globalAlpha = 0.14;
      for (let r = 1; r < rows; r += 3) {
        for (let c = (r % 2) + 1; c < cols; c += 4) {
          const cx = gx + c * ts + Math.floor(ts / 2);
          const cy = gy + r * ts + Math.floor(ts / 2);
          ctx.fillRect(cx - 2, cy, 4, 1);
          ctx.fillRect(cx, cy - 2, 1, 4);
        }
      }
    } else if (stratum === 2) {
      // Grutas de Cobalto: vetas diagonales cristalinas y rombos tenues
      ctx.strokeStyle = theme.rockLight;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.13;
      for (let offset = -h; offset < w + h; offset += ts * 2) {
        ctx.beginPath();
        ctx.moveTo(gx + offset, gy);
        ctx.lineTo(gx + offset + h, gy + h);
        ctx.stroke();
      }
      ctx.fillStyle = theme.oreMain;
      ctx.globalAlpha = 0.12;
      for (let r = 1; r < rows; r += 3) {
        for (let c = 2; c < cols; c += 4) {
          ctx.fillRect(gx + c * ts + 4, gy + r * ts + 4, 3, 3);
        }
      }
    } else if (stratum === 3) {
      // Jungla de Jade: tramas ortogonales de raíces y nodos orgánicos
      ctx.fillStyle = theme.backdropDot;
      ctx.globalAlpha = 0.22;
      for (let r = 1; r < rows; r += 3) {
        ctx.fillRect(gx, gy + r * ts + 2, w, 2);
      }
      for (let c = 2; c < cols; c += 4) {
        ctx.fillRect(gx + c * ts + 2, gy, 2, h);
      }
      ctx.fillStyle = theme.oreMain;
      ctx.globalAlpha = 0.16;
      for (let r = 1; r < rows; r += 3) {
        for (let c = 2; c < cols; c += 4) {
          ctx.fillRect(gx + c * ts + 1, gy + r * ts + 1, 4, 4);
        }
      }
    } else if (stratum === 4) {
      // Falla Carmesí: fisuras tectónicas escalonadas sutiles
      ctx.fillStyle = theme.rockShade;
      ctx.globalAlpha = 0.26;
      for (let r = 2; r < rows; r += 4) {
        for (let c = 0; c < cols; c++) {
          const stepY = gy + r * ts + ((c % 3) - 1) * 3;
          ctx.fillRect(gx + c * ts, stepY, ts, 2);
        }
      }
      ctx.fillStyle = theme.oreMain;
      ctx.globalAlpha = 0.12;
      for (let r = 2; r < rows; r += 4) {
        for (let c = 1; c < cols; c += 3) {
          ctx.fillRect(gx + c * ts + Math.floor(ts / 2), gy + r * ts - 1, 2, 2);
        }
      }
    } else {
      // Santuario del Núcleo: anillos concéntricos y ejes del Reloj Geológico
      const bounds = getSanctuaryBounds(cols, rows);
      const cx = gx + (bounds.coreCol + 1) * ts;
      const cy = gy + (bounds.coreRow + 1) * ts;
      ctx.strokeStyle = theme.oreMain;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.16;
      for (let rad = ts * 2; rad < Math.max(w, h) * 0.72; rad += ts * 2) {
        ctx.strokeRect(cx - rad, cy - rad, rad * 2, rad * 2);
      }
      ctx.fillStyle = theme.backdropDot;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(cx - 1, gy, 2, h);
      ctx.fillRect(gx, cy - 1, w, 2);
    }

    // Viñeta radial suave en las esquinas (sin cortes horizontales)
    ctx.globalAlpha = 1;
    const cxMid = gx + w / 2;
    const cyMid = gy + h / 2;
    const maxR = Math.hypot(w / 2, h / 2);
    const vig = ctx.createRadialGradient(cxMid, cyMid, maxR * 0.35, cxMid, cyMid, maxR);
    vig.addColorStop(0, 'rgba(18, 10, 12, 0)');
    vig.addColorStop(1, 'rgba(18, 10, 12, 0.16)');
    ctx.fillStyle = vig;
    ctx.fillRect(gx, gy, w, h);

    // Sombra interior de cavidad
    ctx.fillStyle = 'rgba(36, 18, 12, 0.28)';
    ctx.fillRect(gx, gy, w, 4);
    ctx.fillRect(gx, gy, 4, h);
    ctx.restore();
  }

  private drawAmbientSparkles(
    ctx: CanvasRenderingContext2D,
    timeSec: number,
    colors: readonly string[],
    count: number
  ): void {
    for (let i = 0; i < count; i++) {
      const seedX = (i * 197 + 43) % LOGICAL_W;
      const seedY = (i * 131 + 29) % LOGICAL_H;
      const driftY = (seedY - timeSec * (8 + (i % 5) * 3)) % LOGICAL_H;
      const y = driftY < 0 ? driftY + LOGICAL_H : driftY;
      const x = Math.round(seedX + Math.sin(timeSec * 1.4 + i) * 6);
      const phase = Math.floor(timeSec * 4 + i * 1.7) % 6;
      const color = colors[i % colors.length];
      if (phase === 0) {
        drawPixelStar(ctx, x, y, 2, color, PALETTE.TEXT_LIGHT);
      } else if (phase <= 2) {
        drawPixelStar(ctx, x, y, 1, color, PALETTE.TEXT_LIGHT);
      } else {
        ctx.fillStyle = color;
        ctx.fillRect(x, Math.round(y), 2, 2);
      }
    }
  }

  private drawBarShimmer(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    fillW: number,
    h: number,
    timeSec: number
  ): void {
    if (fillW < 14) return;
    const sweep = ((timeSec * 70) % (fillW + 24)) - 12;
    const sx = Math.max(x, Math.round(x + sweep));
    const sw = Math.min(x + fillW - sx, 8);
    if (sw > 1) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = PALETTE.TEXT_LIGHT;
      ctx.fillRect(sx, y + 3, sw, Math.max(2, h - 6));
      ctx.restore();
    }
  }

  private drawGlobalControls(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
    const musicHover = pointInRect(state.pointerX, state.pointerY, MUSIC_BTN_RECT);
    const muteHover = pointInRect(state.pointerX, state.pointerY, MUTE_BTN_RECT);
    const fsHover = pointInRect(state.pointerX, state.pointerY, FULLSCREEN_BTN_RECT);

    const musicOff = state.musicMuted || state.persistent.muted;
    this.drawButton(ctx, MUSIC_BTN_RECT, '', {
      bg: musicOff ? PALETTE.CORAL_MID : PALETTE.PANEL_INNER,
      border: musicOff ? PALETTE.CORAL_DEEP : PALETTE.BORDER_STRONG,
      textColor: musicOff ? PALETTE.TEXT_LIGHT : PALETTE.TEXT_DARK,
      hovered: musicHover,
      shadowText: musicOff,
    });

    // Icono de nota musical (corchea doble) o aspa
    const ux = MUSIC_BTN_RECT.x + Math.floor(MUSIC_BTN_RECT.w / 2);
    const uy = MUSIC_BTN_RECT.y + Math.floor(MUSIC_BTN_RECT.h / 2);
    const noteCol = musicOff ? PALETTE.TEXT_LIGHT : PALETTE.TEXT_DARK;
    const noteOffsetY = !musicHover || !this.pointerDown ? 0 : 1;
    ctx.save();
    ctx.fillStyle = noteCol;
    ctx.fillRect(ux - 5, uy + 2 + noteOffsetY, 4, 3);
    ctx.fillRect(ux + 1, uy + 1 + noteOffsetY, 4, 3);
    ctx.fillRect(ux - 2, uy - 5 + noteOffsetY, 1.8, 8);
    ctx.fillRect(ux + 3.5, uy - 6 + noteOffsetY, 1.8, 8);
    ctx.beginPath();
    ctx.moveTo(ux - 2, uy - 5 + noteOffsetY);
    ctx.lineTo(ux + 5.3, uy - 6 + noteOffsetY);
    ctx.lineTo(ux + 5.3, uy - 3.8 + noteOffsetY);
    ctx.lineTo(ux - 2, uy - 2.8 + noteOffsetY);
    ctx.closePath();
    ctx.fill();
    if (musicOff) {
      ctx.strokeStyle = PALETTE.GOLD_BRIGHT;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ux - 6, uy - 5 + noteOffsetY);
      ctx.lineTo(ux + 6, uy + 5 + noteOffsetY);
      ctx.stroke();
    }
    ctx.restore();

    this.drawButton(ctx, MUTE_BTN_RECT, '', {
      bg: state.persistent.muted ? PALETTE.CORAL_MID : PALETTE.PANEL_INNER,
      border: state.persistent.muted ? PALETTE.CORAL_DEEP : PALETTE.BORDER_STRONG,
      textColor: state.persistent.muted ? PALETTE.TEXT_LIGHT : PALETTE.TEXT_DARK,
      hovered: muteHover,
      shadowText: state.persistent.muted,
    });

    // Altavoz geométrico + ondas o aspa de silencio
    const mx = MUTE_BTN_RECT.x + Math.floor(MUTE_BTN_RECT.w / 2);
    const muteOffsetY = !muteHover || !this.pointerDown ? 0 : 1;
    const my = MUTE_BTN_RECT.y + Math.floor(MUTE_BTN_RECT.h / 2) + muteOffsetY;
    const speakerCol = state.persistent.muted ? PALETTE.TEXT_LIGHT : PALETTE.TEXT_DARK;
    ctx.save();
    ctx.fillStyle = speakerCol;
    ctx.beginPath();
    ctx.moveTo(mx - 7, my - 2);
    ctx.lineTo(mx - 4, my - 2);
    ctx.lineTo(mx, my - 5);
    ctx.lineTo(mx, my + 5);
    ctx.lineTo(mx - 4, my + 2);
    ctx.lineTo(mx - 7, my + 2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = speakerCol;
    ctx.lineCap = 'round';
    if (state.persistent.muted) {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mx + 2, my - 3);
      ctx.lineTo(mx + 7, my + 3);
      ctx.moveTo(mx + 7, my - 3);
      ctx.lineTo(mx + 2, my + 3);
      ctx.stroke();
    } else {
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx + 1, my, 3.2, -0.8, 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(mx + 1.5, my, 5.8, -0.85, 0.85);
      ctx.stroke();
    }
    ctx.restore();

    this.drawButton(ctx, FULLSCREEN_BTN_RECT, '', {
      bg: PALETTE.PANEL_INNER,
      border: PALETTE.BORDER_STRONG,
      textColor: PALETTE.CYAN_DEEP,
      hovered: fsHover,
      shadowText: false,
    });

    // Icono de pantalla completa (4 escuadras hacia fuera o dentro)
    const fx = FULLSCREEN_BTN_RECT.x + Math.floor(FULLSCREEN_BTN_RECT.w / 2);
    const fsOffsetY = !fsHover || !this.pointerDown ? 0 : 1;
    const fy = FULLSCREEN_BTN_RECT.y + Math.floor(FULLSCREEN_BTN_RECT.h / 2) + fsOffsetY;
    ctx.save();
    ctx.strokeStyle = PALETTE.CYAN_DEEP;
    ctx.lineWidth = 2;
    ctx.lineCap = 'square';
    const d = 6;
    const arm = 3.5;
    if (!state.isFullscreen) {
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(fx + sx * (d - arm), fy + sy * d);
          ctx.lineTo(fx + sx * d, fy + sy * d);
          ctx.lineTo(fx + sx * d, fy + sy * (d - arm));
          ctx.stroke();
        }
      }
    } else {
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(fx + sx * 2, fy + sy * (2 + arm));
          ctx.lineTo(fx + sx * 2, fy + sy * 2);
          ctx.lineTo(fx + sx * (2 + arm), fy + sy * 2);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  render(ctx: CanvasRenderingContext2D, state: RenderContextState, juice: JuiceSystem): void {
    this.pointerDown = state.pointerDown;
    ctx.setTransform(state.renderScale, 0, 0, state.renderScale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    this.drawStageBackdrop(ctx);

    if (state.screen === 'title') {
      this.renderTitle(ctx, state);
    } else if (state.screen === 'mining' && state.run) {
      this.renderMining(ctx, state, state.run, juice);
    } else if (state.screen === 'workshop') {
      this.renderWorkshop(ctx, state, juice);
    } else if (state.screen === 'victory') {
      this.renderVictory(ctx, state);
    }

    if (state.transitionAlpha > 0.005) {
      ctx.save();
      ctx.fillStyle = `rgba(36, 18, 12, ${(state.transitionAlpha * 0.42).toFixed(3)})`;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      ctx.restore();
    }

    if (state.toastText) {
      const box: Rect = { x: 196, y: 404, w: 408, h: 32 };
      this.drawPanel(ctx, box, PALETTE.GOLD_MID, PALETTE.TEXT_LIGHT, PALETTE.GOLD_BRIGHT, false, true);
      drawPixelStar(ctx, 212, 420, 2, PALETTE.GOLD_BRIGHT, PALETTE.TEXT_LIGHT);
      drawPixelStar(ctx, 588, 420, 2, PALETTE.GOLD_BRIGHT, PALETTE.TEXT_LIGHT);
      drawBitmapTextShadow(ctx, state.toastText, 400, 415, PALETTE.TEXT_LIGHT, 1, 'center');
    }
  }

  private renderTitle(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
    for (let row = 0; row < 29; row++) {
      for (let col = 0; col < 50; col++) {
        const s = Math.min(5, Math.floor(row / 6) + 1) as StratumId;
        const hash = (col * 37 + row * 17) % 19;
        const v = ((col * 7 + row * 13) % 3) as 0 | 1 | 2;
        if (hash < 4) {
          ctx.drawImage(this.sprites.ores[s], col * 16, row * 16);
        } else {
          ctx.drawImage(this.sprites.rocks[s][v], col * 16, row * 16);
        }
      }
    }

    ctx.fillStyle = 'rgba(255, 250, 240, 0.36)';
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    this.drawAmbientSparkles(ctx, state.timeSec, SPARKLE_RAINBOW, 28);

    this.drawPanel(
      ctx,
      { x: 110, y: 42, w: 580, h: 366 },
      PALETTE.PANEL_BG,
      PALETTE.BORDER_STRONG,
      PALETTE.TEXT_LIGHT,
      true,
      true
    );

    const pulse = Math.floor(state.timeSec * 3) % 2;
    ctx.save();
    const halo = ctx.createRadialGradient(400, 74, 4, 400, 74, 28);
    halo.addColorStop(0, 'rgba(255, 223, 56, 0.58)');
    halo.addColorStop(0.55, 'rgba(78, 242, 255, 0.22)');
    halo.addColorStop(1, 'rgba(255, 223, 56, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(372, 46, 56, 56);
    ctx.restore();

    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillRect(378, 52, 44, 44);
    ctx.fillStyle = pulse === 0 ? PALETTE.GOLD_BRIGHT : PALETTE.CYAN_BRIGHT;
    ctx.fillRect(380, 54, 40, 40);
    ctx.drawImage(this.sprites.coreFrames[pulse], 384, 58);
    drawPixelStar(ctx, 364, 74, pulse === 0 ? 3 : 2, PALETTE.GOLD_MID, PALETTE.GOLD_BRIGHT);
    drawPixelStar(ctx, 436, 74, pulse === 1 ? 3 : 2, PALETTE.CYAN_MID, PALETTE.CYAN_BRIGHT);

    drawBitmapTextShadow(ctx, 'ZERO CORE', 400, 102, PALETTE.GOLD_MID, 4, 'center', PALETTE.SHADOW_INK);
    drawBitmapText(
      ctx,
      'EXCAVA EL ABISMO. DESPIERTA EL LATIDO.',
      400,
      140,
      PALETTE.CYAN_DEEP,
      1,
      'center'
    );
    this.drawDiamondRule(ctx, 400, 156, 190, PALETTE.BORDER_MUTED, PALETTE.GOLD_MID);

    this.drawPanel(ctx, { x: 146, y: 164, w: 508, h: 118 }, PALETTE.PANEL_INNER, PALETTE.BORDER_MUTED);
    drawBitmapText(ctx, 'GUÍA DE EXPEDICIÓN', 400, 174, PALETTE.GOLD_DEEP, 1, 'center');
    drawBitmapText(
      ctx,
      'MANTÉN PULSADO Y ARRASTRA SOBRE EL TABLERO PARA EXCAVAR',
      400,
      192,
      PALETTE.TEXT_DARK,
      1,
      'center'
    );

    // Fila de teclas estilo keycaps medidas dinámicamente
    const rawKeys: Array<{ cap: string; desc: string }> = [
      { cap: '1/2/3', desc: 'HERR.' },
      { cap: 'RUEDA', desc: 'CAMBIAR' },
      { cap: 'A', desc: 'AUTO' },
      { cap: 'E', desc: 'EXTRAER' },
      { cap: 'D', desc: 'BAJAR' },
    ];
    ctx.save();
    ctx.font = `700 10px ${UI_FONT_FAMILY}`;
    const measuredKeys = rawKeys.map((k) => {
      const capW = Math.ceil(ctx.measureText(k.cap).width) + 12;
      const descW = Math.ceil(ctx.measureText(k.desc).width) + 12;
      return { ...k, capW, descW, totalW: capW + 1 + descW + 2 };
    });
    const chipGap = 7;
    const totalKeysW =
      measuredKeys.reduce((acc, k) => acc + k.totalW, 0) + (measuredKeys.length - 1) * chipGap;
    let kx = Math.floor(400 - totalKeysW / 2);
    const ky = 209;
    const kh = 19;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    for (const k of measuredKeys) {
      ctx.fillStyle = PALETTE.SHADOW_INK;
      ctx.fillRect(kx, ky, k.totalW, kh);
      ctx.fillStyle = PALETTE.GOLD_MID;
      ctx.fillRect(kx + 1, ky + 1, k.capW, kh - 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(kx + 1, ky + 1, k.capW, 2);
      ctx.fillStyle = PALETTE.SHADOW_INK;
      ctx.fillRect(kx + 1 + k.capW, ky + 1, 1, kh - 2);
      ctx.fillStyle = PALETTE.PANEL_RAISED;
      ctx.fillRect(kx + 2 + k.capW, ky + 1, k.descW, kh - 2);

      const capCx = kx + 1 + k.capW / 2;
      const textCy = ky + kh / 2 + 0.5;
      ctx.lineWidth = 2;
      ctx.strokeStyle = PALETTE.SHADOW_INK;
      ctx.strokeText(k.cap, capCx, textCy);
      ctx.fillStyle = PALETTE.TEXT_LIGHT;
      ctx.fillText(k.cap, capCx, textCy);

      ctx.fillStyle = PALETTE.TEXT_DARK;
      ctx.fillText(k.desc, kx + 2 + k.capW + k.descW / 2, textCy);
      kx += k.totalW + chipGap;
    }
    ctx.restore();

    drawBitmapText(
      ctx,
      'TABLERO ESCALABLE: DE 10x10 CON PICO HASTA 22x14 CON TALADROS Y DRONES',
      400,
      237,
      PALETTE.EMERALD_DEEP,
      1,
      'center'
    );
    drawBitmapText(
      ctx,
      'ROCA INESTABLE: EVÍTALA CON EL PICO, USA CARGAS SÍSMICAS O DRONES',
      400,
      257,
      PALETTE.CORAL_DEEP,
      1,
      'center'
    );

    const hasSave = state.persistent.stats.runsCompleted > 0 || state.persistent.credits > 0;
    const playLabel = hasSave ? 'CONTINUAR EXPEDICIÓN' : 'INICIAR EXCAVACIÓN';
    const playBtnRect = getTitlePlayBtnRect(hasSave);
    this.drawButton(ctx, playBtnRect, playLabel, {
      bg: PALETTE.EMERALD_MID,
      border: PALETTE.EMERALD_DEEP,
      textColor: PALETTE.TEXT_LIGHT,
      hovered: pointInRect(state.pointerX, state.pointerY, playBtnRect),
    });

    if (hasSave) {
      this.drawButton(
        ctx,
        TITLE_NEW_BTN_RECT,
        state.resetArmed ? 'PULSA OTRA VEZ: BORRAR' : 'BORRAR PARTIDA',
        {
          bg: state.resetArmed ? PALETTE.CORAL_MID : PALETTE.PANEL_INNER,
          border: state.resetArmed ? PALETTE.CORAL_DEEP : PALETTE.BORDER_STRONG,
          textColor: state.resetArmed ? PALETTE.TEXT_LIGHT : PALETTE.TEXT_DARK,
          hovered: pointInRect(state.pointerX, state.pointerY, TITLE_NEW_BTN_RECT),
          shadowText: state.resetArmed,
        }
      );
    }

    drawBitmapText(
      ctx,
      '800x450 HD PIXEL · PROGRESIÓN TÁCTICA · AUDIO 8-BIT',
      400,
      392,
      PALETTE.TEXT_MUTED,
      1,
      'center'
    );
    this.drawGlobalControls(ctx, state);
  }

  private renderMining(
    ctx: CanvasRenderingContext2D,
    state: RenderContextState,
    run: RunState,
    juice: JuiceSystem
  ): void {
    const stratumDef = STRATA[run.stratum];
    const theme = STRATUM_THEMES[run.stratum];
    const layout = computeGridLayout(run.cols, run.rows);

    this.drawAmbientSparkles(
      ctx,
      state.timeSec,
      [theme.oreMain, PALETTE.GOLD_BRIGHT, PALETTE.CYAN_BRIGHT],
      14
    );

    // 1. HUD Superior crema grueso (0..800 x 0..44)
    this.drawPanel(ctx, HUD_RECT, PALETTE.PANEL_BG, PALETTE.BORDER_STRONG, PALETTE.TEXT_LIGHT);

    // Barra de Estabilidad gruesa y segmentada
    const eRatio = run.maxStability > 0 ? Math.max(0, Math.min(1, run.stability / run.maxStability)) : 0;
    const lowE = eRatio < 0.2;
    const eBarColor = lowE
      ? Math.floor(state.timeSec * 8) % 2 === 0
        ? PALETTE.CORAL_MID
        : PALETTE.AMBER_FLAME
      : PALETTE.EMERALD_MID;
    const eBarTop = lowE ? PALETTE.GOLD_BRIGHT : PALETTE.EMERALD_BRIGHT;

    this.drawBoltIcon(ctx, 16, 6, lowE ? PALETTE.CORAL_MID : PALETTE.GOLD_MID);
    drawBitmapText(ctx, 'ESTABILIDAD', 26, 7, PALETTE.TEXT_MUTED, 1);
    drawBitmapText(
      ctx,
      `-${passiveDrain(run.stratum, run.subLevel).toFixed(1)}/S`,
      238,
      7,
      PALETTE.CORAL_DEEP,
      1,
      'right'
    );
    this.drawProgressBar(ctx, {
      x: 16,
      y: 18,
      w: 222,
      h: 18,
      ratio: eRatio,
      fillColor: eBarColor,
      highlightColor: eBarTop,
      shimmerTime: state.timeSec,
      ticks: [0.25, 0.5, 0.75],
    });
    drawBitmapTextShadow(
      ctx,
      `${Math.ceil(run.stability)} / ${run.maxStability}`,
      127,
      23,
      PALETTE.TEXT_LIGHT,
      1,
      'center'
    );

    // Separador vertical del HUD
    ctx.fillStyle = PALETTE.BORDER_MUTED;
    ctx.fillRect(247, 8, 2, 28);

    // Zona, subnivel y mineral (sin tamaño de grid)
    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillRect(256, 8, 44, 28);
    ctx.fillStyle = theme.frameAccent;
    ctx.fillRect(258, 10, 40, 24);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(258, 10, 40, 2);
    drawBitmapTextShadow(ctx, `E${run.stratum}-${run.subLevel}`, 278, 17, PALETTE.TEXT_LIGHT, 1, 'center');

    drawBitmapText(ctx, stratumDef.name.toUpperCase(), 308, 9, theme.oreInk, 1);
    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillRect(308, 25, 7, 7);
    ctx.fillStyle = theme.oreMain;
    ctx.fillRect(309, 26, 5, 5);
    drawBitmapText(ctx, `MINERAL: ${stratumDef.oreName.toUpperCase()}`, 319, 24, PALETTE.TEXT_MUTED, 1);

    // Banco dorado (unificado con el Taller)
    this.drawBankPill(ctx, { x: 504, y: 6, w: 182, h: 32 }, state.displayedBank);

    this.drawGlobalControls(ctx, state);

    // 2. Cuadrícula dinámica centrada con marco grueso y shake entero
    const shake = juice.getShakeOffset(state.timeSec);
    const frameRect: Rect = {
      x: BOARD_FRAME_RECT.x + shake.dx,
      y: BOARD_FRAME_RECT.y + shake.dy,
      w: BOARD_FRAME_RECT.w,
      h: BOARD_FRAME_RECT.h,
    };
    const frenzyBorder =
      run.frenzyTimer > 0
        ? SPARKLE_RAINBOW[Math.floor(state.timeSec * 12) % SPARKLE_RAINBOW.length]
        : run.gateOpen
        ? Math.floor(state.timeSec * 6) % 2 === 0
          ? PALETTE.EMERALD_MID
          : PALETTE.GOLD_MID
        : theme.frameAccent;
    this.drawPanel(ctx, frameRect, PALETTE.PANEL_BG, frenzyBorder, PALETTE.TEXT_LIGHT, true, true);

    const gx = layout.x + shake.dx;
    const gy = layout.y + shake.dy;

    // Foso vainilla cálido alrededor del tablero activo (sin cortar remaches ni puntos asimétricos)
    ctx.fillStyle = PALETTE.PANEL_INNER;
    ctx.fillRect(
      BOARD_INNER_RECT.x + shake.dx - 2,
      BOARD_INNER_RECT.y + shake.dy - 2,
      BOARD_INNER_RECT.w + 4,
      BOARD_INNER_RECT.h + 4
    );
    const leftGap = layout.x - 4 - BOARD_INNER_RECT.x;
    const rightGap = BOARD_INNER_RECT.x + BOARD_INNER_RECT.w - (layout.x + layout.w + 4);
    const topGap = layout.y - 4 - BOARD_INNER_RECT.y;
    const bottomGap = BOARD_INNER_RECT.y + BOARD_INNER_RECT.h - (layout.y + layout.h + 4);
    ctx.fillStyle = PALETTE.BORDER_MUTED;
    for (let ry = BOARD_INNER_RECT.y + 8; ry < BOARD_INNER_RECT.y + BOARD_INNER_RECT.h; ry += 16) {
      for (let rx = BOARD_INNER_RECT.x + 8; rx < BOARD_INNER_RECT.x + BOARD_INNER_RECT.w; rx += 16) {
        const showLeft = leftGap >= 12 && rx < layout.x - 6;
        const showRight = rightGap >= 12 && rx > layout.x + layout.w + 6;
        const showTop = topGap >= 12 && ry < layout.y - 6;
        const showBottom = bottomGap >= 12 && ry > layout.y + layout.h + 6;
        if (showLeft || showRight || showTop || showBottom) {
          ctx.fillRect(rx + shake.dx, ry + shake.dy, 2, 2);
        }
      }
    }
    this.drawCornerRivets(ctx, frameRect, frenzyBorder);

    const ts = layout.tileSize;
    // Marco y fondo temático del bioma
    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillRect(gx - 4, gy - 4, layout.w + 8, layout.h + 8);
    ctx.fillStyle = PALETTE.BORDER_STRONG;
    ctx.fillRect(gx - 2, gy - 2, layout.w + 4, layout.h + 4);
    this.drawBoardBackdrop(ctx, gx, gy, layout.w, layout.h, run.stratum, theme, run.cols, run.rows, ts);

    const animFrame = Math.floor(state.timeSec * 4) % 2;
    const sparklePhase = Math.floor(state.timeSec * 5);
    const bounds = getSanctuaryBounds(run.cols, run.rows);
    let coreDrawn = false;

    for (let row = 0; row < run.rows; row++) {
      for (let col = 0; col < run.cols; col++) {
        const tile = run.tiles[row * run.cols + col];
        const px = gx + col * ts;
        const py = gy + row * ts;

        if (tile.type === 'empty') {
          if ((col + row) % 2 === 0) {
            ctx.save();
            ctx.globalAlpha = 0.55;
            ctx.fillStyle = theme.backdropDot;
            ctx.fillRect(px + Math.floor(ts / 2) - 1, py + Math.floor(ts / 2) - 1, 2, 2);
            ctx.restore();
          }
          continue;
        }

        if (tile.type === 'core') {
          if (!coreDrawn && col === bounds.coreCol && row === bounds.coreRow) {
            coreDrawn = true;
            const pulseFast = run.corePulseTimer < 0.7 ? 1 : animFrame;
            ctx.drawImage(this.sprites.coreFrames[pulseFast], px, py, ts * 2, ts * 2);
            if (run.anchorsAlive > 0) {
              ctx.strokeStyle = PALETTE.CYAN_BRIGHT;
              ctx.lineWidth = 2;
              ctx.strokeRect(px - 1, py - 1, ts * 2 + 2, ts * 2 + 2);
              ctx.lineWidth = 1;
            }
            if (sparklePhase % 2 === 0) {
              drawPixelStar(ctx, px + ts, py + 4, 2, PALETTE.GOLD_BRIGHT);
            }
          }
          continue;
        }

        const vis = juice.getTileVisualState(col, row);
        const w = Math.max(10, Math.round(ts * vis.sx));
        const h = Math.max(10, Math.round(ts * vis.sy));
        let ox = Math.round((ts - w) / 2);
        let oy = Math.round((ts - h) / 2);

        if (
          tile.type === 'unstable' &&
          state.pointerCol !== null &&
          state.pointerRow !== null &&
          Math.abs(state.pointerCol - col) <= 1 &&
          Math.abs(state.pointerRow - row) <= 1
        ) {
          ox += Math.round(Math.sin(state.timeSec * 45 + col) * 1);
          oy += Math.round(Math.cos(state.timeSec * 52 + row) * 1);
        }

        if (vis.flash) {
          ctx.fillStyle = PALETTE.TEXT_LIGHT;
          ctx.fillRect(px + ox, py + oy, w, h);
        } else {
          let sprite: HTMLCanvasElement;
          if (tile.type === 'rock') sprite = this.sprites.rocks[run.stratum][tile.variant];
          else if (tile.type === 'ore') sprite = this.sprites.ores[run.stratum];
          else if (tile.type === 'volatile') sprite = this.sprites.volatileFrames[animFrame];
          else if (tile.type === 'geode') sprite = this.sprites.geode;
          else if (tile.type === 'unstable') sprite = this.sprites.unstableFrames[animFrame];
          else sprite = this.sprites.anchor;

          ctx.drawImage(sprite, px + ox, py + oy, w, h);

          const dmgRatio = 1 - tile.hp / Math.max(1, tile.maxHp);
          if (dmgRatio > 0.66) ctx.drawImage(this.sprites.cracks[2], px + ox, py + oy, w, h);
          else if (dmgRatio > 0.33) ctx.drawImage(this.sprites.cracks[1], px + ox, py + oy, w, h);
          else if (dmgRatio > 0.05) ctx.drawImage(this.sprites.cracks[0], px + ox, py + oy, w, h);
        }

        if ((tile.type === 'ore' || tile.type === 'geode') && (sparklePhase + col * 5 + row * 3) % 9 === 0) {
          const starCol = tile.type === 'geode' ? PALETTE.CYAN_BRIGHT : PALETTE.TEXT_LIGHT;
          drawPixelStar(ctx, px + ts - 5, py + 5, 2, starCol);
        }

        if (tile.sweetSpot) {
          // Resaltado amarillo suave (~1s más lento que el parpadeo anterior)
          const ssWave = 0.5 + 0.5 * Math.sin((state.timeSec * Math.PI * 2) / 1.35 + col * 0.65);
          ctx.save();
          ctx.globalAlpha = 0.2 + ssWave * 0.78;
          ctx.strokeStyle = PALETTE.GOLD_BRIGHT;
          ctx.lineWidth = 2;
          ctx.strokeRect(px + 1, py + 1, ts - 2, ts - 2);
          ctx.globalAlpha = 0.06 + ssWave * 0.14;
          ctx.fillStyle = PALETTE.GOLD_BRIGHT;
          ctx.fillRect(px + 2, py + 2, ts - 4, ts - 4);
          ctx.restore();
          drawPixelStar(
            ctx,
            px + 6,
            py + 6,
            ssWave > 0.58 ? 3 : 2,
            PALETTE.GOLD_BRIGHT,
            PALETTE.TEXT_LIGHT
          );
        }
      }
    }

    juice.renderTileGlows(ctx, layout, shake);

    // Cargas sísmicas activas
    for (const c of run.charges) {
      const cx = gx + c.col * ts;
      const cy = gy + c.row * ts;
      ctx.drawImage(this.sprites.charge, cx, cy, ts, ts);
      const fuseRatio = Math.max(0, Math.min(1, c.timer / Math.max(0.01, c.maxTimer)));
      const blink = Math.floor((1 - fuseRatio) * 8) % 2 === 0;
      ctx.strokeStyle = blink ? PALETTE.GOLD_BRIGHT : PALETTE.CYAN_BRIGHT;
      ctx.lineWidth = 2;
      ctx.strokeRect(cx + 1, cy + 1, ts - 2, ts - 2);
      ctx.lineWidth = 1;
      ctx.fillStyle = PALETTE.SHADOW_INK;
      ctx.fillRect(cx + 3, cy + ts - 5, ts - 6, 3);
      ctx.fillStyle = blink ? PALETTE.GOLD_BRIGHT : PALETTE.CORAL_BRIGHT;
      ctx.fillRect(cx + 4, cy + ts - 4, Math.max(1, Math.round((ts - 8) * fuseRatio)), 1);
    }

    // Rayos láser de Drones y sprites de Drones
    for (const d of run.drones) {
      const dcx = Math.round(gx + d.x * ts);
      const dcy = Math.round(gy + d.y * ts);
      if (d.targetCol >= 0 && d.targetRow >= 0 && d.attackCooldown > 0.16) {
        const tx = Math.round(gx + (d.targetCol + 0.5) * ts);
        const ty = Math.round(gy + (d.targetRow + 0.5) * ts);
        ctx.strokeStyle = PALETTE.CYAN_BRIGHT;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(dcx, dcy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.strokeStyle = PALETTE.TEXT_LIGHT;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(dcx, dcy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        drawPixelStar(ctx, tx, ty, 3, PALETTE.GOLD_BRIGHT, PALETTE.TEXT_LIGHT);
      }
      ctx.fillStyle = 'rgba(20, 10, 8, 0.34)';
      ctx.fillRect(dcx - 6, dcy + 7, 12, 3);
      ctx.drawImage(this.sprites.droneFrames[animFrame], dcx - 8, dcy - 8);
    }
    ctx.lineWidth = 1;

    // Previsualización de área bajo cursor
    if (!state.paused && state.pointerCol !== null && state.pointerRow !== null) {
      this.drawTargetPreview(ctx, state, run, layout, gx, gy, state.pointerCol, state.pointerRow);
    }

    // Partículas y textos flotantes en bold con contorno oscuro y recorte interior
    juice.renderParticlesAndTexts(
      ctx,
      (txt, x, y, color) => {
        drawBitmapTextShadow(ctx, txt, x, y, color, 1, 'center');
      },
      {
        x: frameRect.x + 4,
        y: frameRect.y + 4,
        w: frameRect.w - 8,
        h: frameRect.h - 8,
      }
    );

    if (state.descentBanner) {
      const banner = state.descentBanner;
      const prog = banner.progress;
      const alpha =
        prog < 0.16 ? prog / 0.16 : prog > 0.72 ? Math.max(0, (1 - prog) / 0.28) : 1;
      if (alpha > 0.01) {
        const cx = frameRect.x + Math.floor(frameRect.w / 2);
        const slideOffset = Math.round((1 - Math.min(1, prog / 0.2)) * 8);
        const cy = frameRect.y + Math.floor(frameRect.h / 2) + slideOffset;
        ctx.save();
        ctx.globalAlpha = alpha;
        this.drawPanel(
          ctx,
          { x: cx - 148, y: cy - 28, w: 296, h: 56 },
          PALETTE.PANEL_BG,
          theme.frameAccent,
          PALETTE.TEXT_LIGHT,
          true,
          true
        );
        drawBitmapTextShadow(
          ctx,
          `${banner.zone} · ${stratumDef.name.toUpperCase()}`,
          cx,
          cy - 17,
          theme.oreInk,
          1,
          'center'
        );
        drawBitmapText(
          ctx,
          `MOD: ${banner.mod.toUpperCase()}`,
          cx,
          cy + 3,
          PALETTE.GOLD_DEEP,
          1,
          'center'
        );
        ctx.restore();
      }
    }

    // 3. Dock Inferior crema grueso (Herramientas + Drones)
    this.drawPanel(ctx, DOCK_RECT, PALETTE.PANEL_BG, PALETTE.BORDER_STRONG, PALETTE.TEXT_LIGHT, false, true);
    const toolOrder: ToolId[] = ['pickaxe', 'sweeper', 'blaster'];
    const rad = blasterRadius(state.persistent.upgrades.N07);
    const toolTags: Record<ToolId, string> = {
      pickaxe: '1x1 CRIT',
      sweeper: state.persistent.upgrades.N07 >= 2 ? 'CRUZ 5x' : 'ARCO 3x',
      blaster: `${rad * 2 + 1}x${rad * 2 + 1} EXP`,
    };

    for (const tid of toolOrder) {
      const r = TOOL_BTN_RECTS[tid];
      const unlocked = isToolUnlocked(tid, state.persistent);
      const selected = run.activeTool === tid;
      const hover = !state.paused && pointInRect(state.pointerX, state.pointerY, r);
      const def = TOOLS[tid];

      this.drawPanel(
        ctx,
        r,
        selected ? PALETTE.PANEL_RAISED : PALETTE.PANEL_INNER,
        selected ? PALETTE.GOLD_MID : hover && unlocked ? PALETTE.BORDER_STRONG : PALETTE.BORDER_MUTED,
        selected ? PALETTE.TEXT_LIGHT : undefined
      );
      if (selected) {
        ctx.fillStyle = PALETTE.GOLD_BRIGHT;
        ctx.fillRect(r.x + 4, r.y + 4, r.w - 8, 3);
        ctx.fillStyle = 'rgba(255, 223, 56, 0.22)';
        ctx.fillRect(r.x + 4, r.y + 10, 18, 18);
      }
      if (unlocked) {
        ctx.drawImage(this.sprites.tools[tid], r.x + 5, r.y + 11);
        drawBitmapText(ctx, `[${def.key}] ${def.shortName}`, r.x + 23, r.y + 8, PALETTE.TEXT_DARK, 1);
        drawBitmapText(
          ctx,
          toolTags[tid],
          r.x + 23,
          r.y + 21,
          selected ? PALETTE.GOLD_DEEP : PALETTE.CYAN_DEEP,
          1
        );
      } else {
        ctx.drawImage(this.sprites.lockIcon, r.x + 6, r.y + 14);
        drawBitmapText(ctx, `[${def.key}] ${def.shortName}`, r.x + 20, r.y + 8, PALETTE.TEXT_MUTED, 1);
        drawBitmapText(ctx, 'BLOQ.', r.x + 20, r.y + 21, PALETTE.TEXT_MUTED, 1);
      }
    }

    // Botón [A] AUTO-EXCAVACIÓN
    const autoUnlocked = state.persistent.upgrades.N15 >= 1;
    const autoOn = autoUnlocked && state.persistent.autoMineEnabled;
    const autoHover = !state.paused && pointInRect(state.pointerX, state.pointerY, AUTO_MINE_BTN_RECT);
    const autoCx = AUTO_MINE_BTN_RECT.x + AUTO_MINE_BTN_RECT.w / 2;
    this.drawPanel(
      ctx,
      AUTO_MINE_BTN_RECT,
      autoOn ? PALETTE.EMERALD_MID : autoUnlocked ? PALETTE.PANEL_RAISED : PALETTE.PANEL_INNER,
      autoOn
        ? PALETTE.EMERALD_DEEP
        : autoHover && autoUnlocked
        ? PALETTE.BORDER_STRONG
        : PALETTE.BORDER_MUTED
    );
    if (autoUnlocked) {
      const statusText = autoOn ? 'ON' : 'OFF';
      ctx.save();
      ctx.font = `700 10.5px ${UI_FONT_FAMILY}`;
      const statusW = Math.ceil(ctx.measureText(statusText).width);
      ctx.restore();
      const groupW = 6 + 4 + statusW;
      const ledX = Math.round(autoCx - groupW / 2);
      const ledY = AUTO_MINE_BTN_RECT.y + 23;
      const labelCx = ledX + 10 + statusW / 2;
      if (autoOn) {
        drawBitmapTextShadow(ctx, '[A] AUTO', autoCx, AUTO_MINE_BTN_RECT.y + 8, PALETTE.TEXT_LIGHT, 1, 'center');
        ctx.fillStyle = PALETTE.SHADOW_INK;
        ctx.fillRect(ledX, ledY, 6, 6);
        ctx.fillStyle = PALETTE.LIME_SPARK;
        ctx.fillRect(ledX + 1, ledY + 1, 4, 4);
        ctx.fillStyle = PALETTE.TEXT_LIGHT;
        ctx.fillRect(ledX + 1, ledY + 1, 1, 1);
        drawBitmapTextShadow(ctx, 'ON', labelCx, AUTO_MINE_BTN_RECT.y + 21, PALETTE.GOLD_BRIGHT, 1, 'center');
      } else {
        drawBitmapText(ctx, '[A] AUTO', autoCx, AUTO_MINE_BTN_RECT.y + 8, PALETTE.TEXT_DARK, 1, 'center');
        ctx.fillStyle = PALETTE.SHADOW_INK;
        ctx.fillRect(ledX, ledY, 6, 6);
        ctx.fillStyle = PALETTE.BORDER_MUTED;
        ctx.fillRect(ledX + 1, ledY + 1, 4, 4);
        drawBitmapText(ctx, 'OFF', labelCx, AUTO_MINE_BTN_RECT.y + 21, PALETTE.TEXT_MUTED, 1, 'center');
      }
    } else {
      drawBitmapText(ctx, '[A] AUTO', autoCx, AUTO_MINE_BTN_RECT.y + 8, PALETTE.TEXT_MUTED, 1, 'center');
      drawBitmapText(ctx, 'BLOQ.', autoCx, AUTO_MINE_BTN_RECT.y + 21, PALETTE.TEXT_MUTED, 1, 'center');
    }

    // Estado de Drones
    const dStats = droneStats(state.persistent);
    const droneCx = DRONE_STATUS_RECT.x + DRONE_STATUS_RECT.w / 2;
    this.drawPanel(ctx, DRONE_STATUS_RECT, PALETTE.PANEL_INNER, PALETTE.BORDER_MUTED);
    drawBitmapText(ctx, 'DRONES', droneCx, DRONE_STATUS_RECT.y + 8, PALETTE.TEXT_MUTED, 1, 'center');
    const droneCountText = `${dStats.count}/4`;
    ctx.save();
    ctx.font = `700 10.5px ${UI_FONT_FAMILY}`;
    const dTextW = Math.ceil(ctx.measureText(droneCountText).width);
    ctx.restore();
    const dGroupW = 10 + 4 + dTextW;
    const dStartX = Math.round(droneCx - dGroupW / 2);
    this.drawMiniDroneIcon(ctx, dStartX, DRONE_STATUS_RECT.y + 22, animFrame === 0);
    drawBitmapText(
      ctx,
      droneCountText,
      dStartX + 14 + dTextW / 2,
      DRONE_STATUS_RECT.y + 21,
      dStats.count > 0 ? PALETTE.CYAN_DEEP : PALETTE.TEXT_MUTED,
      1,
      'center'
    );

    // 4. Panel Táctico Derecho crema grueso (504..786)
    this.drawPanel(ctx, SIDE_PANEL_RECT, PALETTE.PANEL_BG, PALETTE.BORDER_STRONG, PALETTE.TEXT_LIGHT, true, true);

    // Card 1: Compuerta (cuota del subnivel)
    const mod = getSubLevelModifier(run.stratum, run.subLevel);
    const quotaPctTarget = Math.round(mod.gateQuota * 100);
    const gateCardRect: Rect = { x: 516, y: 62, w: 258, h: 52 };
    this.drawPanel(ctx, gateCardRect, PALETTE.PANEL_INNER, PALETTE.BORDER_MUTED);
    if (state.gateFlash > 0) {
      ctx.save();
      ctx.globalAlpha = state.gateFlash * 0.42;
      ctx.fillStyle = PALETTE.EMERALD_BRIGHT;
      ctx.fillRect(gateCardRect.x + 2, gateCardRect.y + 2, gateCardRect.w - 4, gateCardRect.h - 4);
      ctx.globalAlpha = Math.min(1, state.gateFlash);
      ctx.strokeStyle = PALETTE.EMERALD_BRIGHT;
      ctx.lineWidth = 2;
      ctx.strokeRect(gateCardRect.x, gateCardRect.y, gateCardRect.w, gateCardRect.h);
      ctx.restore();
    }
    ctx.fillStyle = run.gateOpen ? PALETTE.EMERALD_MID : PALETTE.CYAN_MID;
    ctx.fillRect(520, 66, 4, 44);
    const quotaRatio = run.totalBreakable > 0 ? Math.min(1, run.clearedCount / run.totalBreakable) : 0;
    const quotaPct = Math.round(quotaRatio * 100);
    const quotaTarget = Math.ceil(run.totalBreakable * mod.gateQuota);
    drawBitmapText(ctx, `COMPUERTA (${quotaPctTarget}%)`, 530, 69, PALETTE.TEXT_MUTED, 1);
    drawBitmapText(
      ctx,
      `${run.clearedCount}/${quotaTarget}`,
      766,
      69,
      run.gateOpen ? PALETTE.EMERALD_DEEP : PALETTE.TEXT_DARK,
      1,
      'right'
    );
    this.drawProgressBar(ctx, {
      x: 530,
      y: 86,
      w: 236,
      h: 18,
      ratio: Math.min(1, quotaRatio / mod.gateQuota),
      fillColor: run.gateOpen ? PALETTE.EMERALD_MID : PALETTE.CYAN_MID,
      highlightColor: run.gateOpen ? PALETTE.EMERALD_BRIGHT : PALETTE.CYAN_BRIGHT,
      shimmerTime: state.timeSec + 0.6,
      ticks: [0.5],
    });
    drawBitmapTextShadow(
      ctx,
      run.gateOpen ? `ABIERTA (${quotaPct}%)` : `${quotaPct}% / ${quotaPctTarget}%`,
      648,
      91,
      PALETTE.TEXT_LIGHT,
      1,
      'center'
    );

    // Card 2: Botín y Multiplicador
    const mult = descentMultiplier(run.descents, state.persistent.upgrades.N04);
    const projected = Math.round(run.bag * mult);
    const projectedDisplay = Math.round(state.displayedBag * mult);
    const salvagePct = Math.round(salvageFactor(state.persistent.upgrades.N03) * 100);
    this.drawPanel(ctx, { x: 516, y: 120, w: 258, h: 98 }, PALETTE.PANEL_INNER, PALETTE.BORDER_MUTED);
    ctx.fillStyle = PALETTE.GOLD_MID;
    ctx.fillRect(520, 124, 4, 90);
    drawBitmapText(ctx, 'BOTÍN EN RIESGO', 530, 127, PALETTE.TEXT_MUTED, 1);
    this.drawCoinIcon(ctx, 537, 146, 6);
    drawBitmapTextShadow(ctx, `${formatNumber(state.displayedBag)} CR`, 548, 139, PALETTE.GOLD_MID, 2);
    ctx.fillStyle = 'rgba(71, 40, 26, 0.22)';
    ctx.fillRect(530, 162, 236, 1);

    drawBitmapText(ctx, 'MULT DESCENSO', 530, 168, PALETTE.TEXT_MUTED, 1);
    ctx.fillStyle = run.descents > 0 ? PALETTE.GOLD_MID : PALETTE.BORDER_MUTED;
    ctx.fillRect(712, 165, 54, 14);
    ctx.fillStyle = run.descents > 0 ? PALETTE.PANEL_RAISED : PALETTE.PANEL_BG;
    ctx.fillRect(713, 166, 52, 12);
    drawBitmapText(
      ctx,
      `x${mult.toFixed(2)}`,
      739,
      168,
      run.descents > 0 ? PALETTE.GOLD_DEEP : PALETTE.TEXT_MUTED,
      1,
      'center'
    );

    drawBitmapText(ctx, 'TOTAL SEGURO', 530, 184, PALETTE.EMERALD_DEEP, 1);
    drawBitmapText(ctx, `${formatNumber(projectedDisplay)} CR`, 766, 184, PALETTE.EMERALD_DEEP, 1, 'right');

    drawBitmapText(ctx, 'RESCATE COLAPSO', 530, 200, PALETTE.TEXT_MUTED, 1);
    drawBitmapText(ctx, `${salvagePct}%`, 766, 200, PALETTE.TEXT_DARK, 1, 'right');

    // Card 3: Telemetría del Estrato y Modificador de Subnivel
    const isFinalSanctuary = run.stratum === 5 && run.subLevel === 3;
    this.drawPanel(ctx, { x: 516, y: 224, w: 258, h: 102 }, PALETTE.PANEL_INNER, PALETTE.BORDER_MUTED);
    ctx.fillStyle = isFinalSanctuary ? PALETTE.AMETHYST_MID : theme.frameAccent;
    ctx.fillRect(520, 228, 4, 94);

    if (isFinalSanctuary) {
      drawBitmapText(ctx, 'SANTUARIO NÚCLEO (5-3)', 530, 231, PALETTE.AMETHYST_DEEP, 1);
      if (run.anchorsAlive > 0) {
        drawBitmapText(ctx, 'ANCLAJES ACTIVOS', 530, 247, PALETTE.TEXT_DARK, 1);
        drawBitmapText(ctx, `${run.anchorsAlive}/4`, 766, 247, PALETTE.CYAN_DEEP, 1, 'right');
        const pipXs = [530, 591, 651, 711];
        const pipWs = [55, 54, 54, 55];
        for (let i = 0; i < 4; i++) {
          const pipX = pipXs[i];
          const pipW = pipWs[i];
          const alive = i < run.anchorsAlive;
          ctx.fillStyle = PALETTE.SHADOW_INK;
          ctx.fillRect(pipX, 262, pipW, 11);
          ctx.fillStyle = alive ? PALETTE.CYAN_MID : PALETTE.BAR_TROUGH;
          ctx.fillRect(pipX + 1, 263, pipW - 2, 9);
          if (alive) {
            ctx.fillStyle = PALETTE.CYAN_BRIGHT;
            ctx.fillRect(pipX + 1, 263, pipW - 2, 2);
          }
        }
      } else {
        drawBitmapText(ctx, 'NÚCLEO', 530, 247, PALETTE.TEXT_DARK, 1);
        drawBitmapText(ctx, `${run.coreHp}/${run.coreMaxHp}`, 766, 247, PALETTE.CORAL_DEEP, 1, 'right');
        this.drawProgressBar(ctx, {
          x: 530,
          y: 261,
          w: 236,
          h: 14,
          ratio: run.coreMaxHp > 0 ? run.coreHp / run.coreMaxHp : 0,
          fillColor: PALETTE.CORE_ROSE,
          highlightColor: '#ff9ce0',
          shimmerTime: state.timeSec,
        });
      }
      if (state.persistent.upgrades.N14 < 1) {
        drawBitmapText(ctx, '¡FALTA LLAVE DEL LATIDO!', 530, 281, PALETTE.CORAL_DEEP, 1);
      } else {
        const urgentPulse = run.corePulseTimer < 1.0;
        const pulseLabel = `${run.corePulseTimer.toFixed(1)}S`;
        drawBitmapText(ctx, 'PRÓXIMO PULSO', 530, 281, PALETTE.TEXT_MUTED, 1);
        this.drawProgressBar(ctx, {
          x: 624,
          y: 282,
          w: 102,
          h: 9,
          ratio: run.corePulseTimer / CORE_PULSE_INTERVAL,
          fillColor: urgentPulse ? PALETTE.CORAL_MID : PALETTE.AMETHYST_MID,
          highlightColor: urgentPulse ? PALETTE.GOLD_BRIGHT : PALETTE.AMETHYST_BRIGHT,
        });
        drawBitmapText(
          ctx,
          pulseLabel,
          766,
          281,
          urgentPulse ? PALETTE.CORAL_DEEP : PALETTE.AMETHYST_DEEP,
          1,
          'right'
        );
      }
    } else {
      drawBitmapText(ctx, `NV ${run.subLevel}: ${mod.name.toUpperCase()}`, 530, 231, theme.oreInk, 1);
      ctx.fillStyle = 'rgba(255, 250, 240, 0.55)';
      ctx.fillRect(530, 245, 236, 13);
      drawBitmapText(ctx, mod.shortTag.toUpperCase(), 534, 247, PALETTE.GOLD_DEEP, 1);
      const clueLines = wrapTextByWidth(ctx, stratumDef.clue, 232, 2, 1);
      clueLines.forEach((line, idx) => {
        drawBitmapText(ctx, line, 530, 266 + idx * 14, PALETTE.TEXT_MUTED, 1);
      });
    }

    if (run.frenzyTimer > 0) {
      ctx.fillStyle = PALETTE.CORAL_MID;
      ctx.fillRect(530, 300, 236, 18);
      ctx.fillStyle = PALETTE.GOLD_BRIGHT;
      ctx.fillRect(530, 300, 236, 2);
      drawBitmapTextShadow(
        ctx,
        `FRENESÍ x2 · ${run.frenzyTimer.toFixed(1)}S`,
        648,
        304,
        PALETTE.TEXT_LIGHT,
        1,
        'center'
      );
    } else if (run.activeTool === 'pickaxe') {
      drawBitmapText(ctx, 'CRÍTICO PICO', 530, 304, PALETTE.GOLD_DEEP, 1);
      this.drawSegmentedBar(
        ctx,
        676,
        304,
        90,
        9,
        run.pickaxeStreak,
        5,
        run.pickaxeStreak >= 5,
        true
      );
    } else if (run.activeTool === 'sweeper') {
      drawBitmapText(ctx, 'TALADRO ACTIVO', 530, 304, PALETTE.TEXT_MUTED, 1);
      drawBitmapText(
        ctx,
        state.persistent.upgrades.N07 >= 2 ? 'CRUZ 5x' : 'ARCO 3x',
        766,
        304,
        PALETTE.CYAN_DEEP,
        1,
        'right'
      );
    } else {
      drawBitmapText(ctx, 'CARGAS ACTIVAS', 530, 304, PALETTE.CYAN_DEEP, 1);
      this.drawSegmentedBar(
        ctx,
        694,
        304,
        72,
        9,
        run.charges.length,
        MAX_ACTIVE_CHARGES,
        run.charges.length >= MAX_ACTIVE_CHARGES,
        true
      );
    }

    const emptyArmed = state.extractArmed && run.bag <= 0;
    this.drawButton(
      ctx,
      EXTRACT_BTN_RECT,
      emptyArmed ? '¿SALIR SIN BOTÍN?' : 'EXTRAER BOTÍN [E]',
      {
        bg: emptyArmed ? PALETTE.CORAL_MID : PALETTE.EMERALD_MID,
        border: emptyArmed ? PALETTE.CORAL_DEEP : PALETTE.EMERALD_DEEP,
        textColor: PALETTE.TEXT_LIGHT,
        subLabel: emptyArmed ? 'PULSA OTRA VEZ [E]' : `+${formatNumber(projectedDisplay)} CR SEGUROS`,
        subColor: PALETTE.GOLD_BRIGHT,
        hovered: !state.paused && pointInRect(state.pointerX, state.pointerY, EXTRACT_BTN_RECT),
      }
    );

    const canDescend = run.gateOpen && !isFinalSanctuary;
    const nextDepth = fromDepthIndex(toDepthIndex(run.stratum, run.subLevel) + 1);
    const descendSubLabel = isFinalSanctuary
      ? 'FRACTURA EL NÚCLEO'
      : canDescend
      ? nextDepth.subLevel === 1
        ? `NUEVA ZONA: E${nextDepth.stratum}-1!`
        : `SIGUIENTE: E${nextDepth.stratum}-${nextDepth.subLevel} (RIESGO)`
      : `DESPEJA ${quotaPctTarget}% PARA ABRIR`;

    this.drawButton(
      ctx,
      DESCEND_BTN_RECT,
      isFinalSanctuary ? 'SANTUARIO FINAL' : 'BAJAR NIVEL [D]',
      {
        bg: canDescend ? PALETTE.GOLD_MID : PALETTE.PANEL_INNER,
        border: canDescend ? PALETTE.GOLD_DEEP : PALETTE.BORDER_MUTED,
        textColor: canDescend ? PALETTE.TEXT_LIGHT : PALETTE.TEXT_MUTED,
        subLabel: descendSubLabel,
        subColor: PALETTE.TEXT_LIGHT,
        disabled: !canDescend,
        hovered: canDescend && !state.paused && pointInRect(state.pointerX, state.pointerY, DESCEND_BTN_RECT),
      }
    );

    // Tooltips contextuales del Dock en Excavación
    if (!state.paused) {
      if (pointInRect(state.pointerX, state.pointerY, DRONE_STATUS_RECT)) {
        const lines: TooltipLine[] = [
          { text: `DRONES AUTÓNOMOS: ${dStats.count}/4`, color: PALETTE.CYAN_DEEP },
        ];
        if (dStats.count > 0) {
          lines.push({
            text: `DAÑO: ${dStats.damage.toFixed(1)} · ${dStats.hitsPerSec.toFixed(1)} GOLPES/S`,
            color: PALETTE.TEXT_DARK,
          });
          lines.push({
            text: dStats.catalyst
              ? 'CATALIZADOR: ACTIVO (+35% CRUZ)'
              : 'CATALIZADOR: PENDIENTE [N11]',
            color: dStats.catalyst ? PALETTE.EMERALD_DEEP : PALETTE.TEXT_MUTED,
          });
        } else {
          lines.push({
            text: 'DESBLOQUEA BAHÍA DE DRONES [N09]',
            color: PALETTE.TEXT_MUTED,
          });
        }
        this.drawTooltip(
          ctx,
          DRONE_STATUS_RECT.x + DRONE_STATUS_RECT.w / 2,
          DRONE_STATUS_RECT.y,
          lines
        );
      } else if (
        !isToolUnlocked('sweeper', state.persistent) &&
        pointInRect(state.pointerX, state.pointerY, TOOL_BTN_RECTS.sweeper)
      ) {
        this.drawTooltip(
          ctx,
          TOOL_BTN_RECTS.sweeper.x + TOOL_BTN_RECTS.sweeper.w / 2,
          TOOL_BTN_RECTS.sweeper.y,
          [
            { text: 'TALADRO DE BARRIDO', color: PALETTE.TEXT_DARK },
            { text: 'DESBLOQUEA EN TALLER: [N06]', color: PALETTE.GOLD_DEEP },
          ]
        );
      } else if (
        !isToolUnlocked('blaster', state.persistent) &&
        pointInRect(state.pointerX, state.pointerY, TOOL_BTN_RECTS.blaster)
      ) {
        this.drawTooltip(
          ctx,
          TOOL_BTN_RECTS.blaster.x + TOOL_BTN_RECTS.blaster.w / 2,
          TOOL_BTN_RECTS.blaster.y,
          [
            { text: 'LANZACARGAS SÍSMICAS', color: PALETTE.TEXT_DARK },
            { text: 'DESBLOQUEA EN TALLER: [N08]', color: PALETTE.GOLD_DEEP },
          ]
        );
      } else if (!autoUnlocked && pointInRect(state.pointerX, state.pointerY, AUTO_MINE_BTN_RECT)) {
        this.drawTooltip(ctx, autoCx, AUTO_MINE_BTN_RECT.y, [
          { text: 'AUTO-EXCAVACIÓN [A]', color: PALETTE.TEXT_DARK },
          { text: 'DESBLOQUEA EN TALLER: [N15]', color: PALETTE.GOLD_DEEP },
        ]);
      }
    }

    if (state.paused) {
      ctx.fillStyle = 'rgba(28, 14, 9, 0.56)';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      this.drawGlobalControls(ctx, state);
      this.drawPanel(
        ctx,
        PAUSE_MODAL_RECT,
        PALETTE.PANEL_BG,
        PALETTE.BORDER_STRONG,
        PALETTE.TEXT_LIGHT,
        true,
        true
      );
      drawBitmapTextShadow(ctx, 'PAUSA', 400, 126, PALETTE.GOLD_MID, 2, 'center');
      drawBitmapText(ctx, 'EXCAVACIÓN EN ESPERA', 400, 150, PALETTE.TEXT_MUTED, 1, 'center');

      drawBitmapText(ctx, 'MÚSICA', 264, 174, PALETTE.TEXT_DARK, 1);
      this.drawButton(ctx, PAUSE_MUSIC_DEC_RECT, '-', {
        bg: PALETTE.PANEL_INNER,
        border: PALETTE.BORDER_STRONG,
        textColor: PALETTE.TEXT_DARK,
        hovered: pointInRect(state.pointerX, state.pointerY, PAUSE_MUSIC_DEC_RECT),
        shadowText: false,
      });
      this.drawProgressBar(ctx, {
        x: 412,
        y: 173,
        w: 86,
        h: 12,
        ratio: state.musicMuted ? 0 : state.musicVolume,
        fillColor: state.musicMuted ? PALETTE.BORDER_MUTED : PALETTE.CYAN_MID,
        highlightColor: PALETTE.CYAN_BRIGHT,
      });
      this.drawButton(ctx, PAUSE_MUSIC_INC_RECT, '+', {
        bg: PALETTE.PANEL_INNER,
        border: PALETTE.BORDER_STRONG,
        textColor: PALETTE.TEXT_DARK,
        hovered: pointInRect(state.pointerX, state.pointerY, PAUSE_MUSIC_INC_RECT),
        shadowText: false,
      });

      drawBitmapText(ctx, 'EFECTOS', 264, 202, PALETTE.TEXT_DARK, 1);
      this.drawButton(ctx, PAUSE_SFX_DEC_RECT, '-', {
        bg: PALETTE.PANEL_INNER,
        border: PALETTE.BORDER_STRONG,
        textColor: PALETTE.TEXT_DARK,
        hovered: pointInRect(state.pointerX, state.pointerY, PAUSE_SFX_DEC_RECT),
        shadowText: false,
      });
      this.drawProgressBar(ctx, {
        x: 412,
        y: 201,
        w: 86,
        h: 12,
        ratio: state.persistent.muted ? 0 : state.sfxVolume,
        fillColor: state.persistent.muted ? PALETTE.BORDER_MUTED : PALETTE.GOLD_MID,
        highlightColor: PALETTE.GOLD_BRIGHT,
      });
      this.drawButton(ctx, PAUSE_SFX_INC_RECT, '+', {
        bg: PALETTE.PANEL_INNER,
        border: PALETTE.BORDER_STRONG,
        textColor: PALETTE.TEXT_DARK,
        hovered: pointInRect(state.pointerX, state.pointerY, PAUSE_SFX_INC_RECT),
        shadowText: false,
      });

      this.drawButton(ctx, PAUSE_RESUME_BTN_RECT, 'REANUDAR [ESC]', {
        bg: PALETTE.EMERALD_MID,
        border: PALETTE.EMERALD_DEEP,
        textColor: PALETTE.TEXT_LIGHT,
        hovered: pointInRect(state.pointerX, state.pointerY, PAUSE_RESUME_BTN_RECT),
      });

      this.drawButton(
        ctx,
        PAUSE_EXTRACT_BTN_RECT,
        emptyArmed ? '¿SALIR SIN BOTÍN? [E]' : 'EXTRAER BOTÍN [E]',
        {
          bg: emptyArmed ? PALETTE.CORAL_MID : PALETTE.GOLD_MID,
          border: emptyArmed ? PALETTE.CORAL_DEEP : PALETTE.GOLD_DEEP,
          textColor: PALETTE.TEXT_LIGHT,
          hovered: pointInRect(state.pointerX, state.pointerY, PAUSE_EXTRACT_BTN_RECT),
          shadowText: true,
        }
      );
    }
  }

  private drawCornerBrackets(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    len: number,
    color: string
  ): void {
    const drawPass = (lw: number, col: string) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      // Sup-Izq
      ctx.moveTo(x, y + len);
      ctx.lineTo(x, y);
      ctx.lineTo(x + len, y);
      // Sup-Der
      ctx.moveTo(x + w - len, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + len);
      // Inf-Der
      ctx.moveTo(x + w, y + h - len);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + w - len, y + h);
      // Inf-Izq
      ctx.moveTo(x + len, y + h);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x, y + h - len);
      ctx.stroke();
    };
    ctx.save();
    ctx.lineCap = 'square';
    drawPass(3.2, PALETTE.SHADOW_INK);
    drawPass(1.8, color);
    ctx.restore();
  }

  private drawTargetPreview(
    ctx: CanvasRenderingContext2D,
    state: RenderContextState,
    run: RunState,
    layout: GridLayout,
    gx: number,
    gy: number,
    pc: number,
    pr: number
  ): void {
    const ts = layout.tileSize;
    const strokeColor =
      run.activeTool === 'pickaxe'
        ? PALETTE.GOLD_BRIGHT
        : run.activeTool === 'sweeper'
        ? PALETTE.EMERALD_BRIGHT
        : PALETTE.CYAN_BRIGHT;
    const fillColor =
      run.activeTool === 'pickaxe'
        ? 'rgba(255, 223, 56, 0.22)'
        : run.activeTool === 'sweeper'
        ? 'rgba(56, 240, 145, 0.22)'
        : 'rgba(78, 242, 255, 0.22)';

    const highlightCell = (c: number, r: number, primary: boolean) => {
      if (c < 0 || c >= run.cols || r < 0 || r >= run.rows) return;
      const cx = gx + c * ts;
      const cy = gy + r * ts;
      ctx.fillStyle = fillColor;
      ctx.fillRect(cx + 1, cy + 1, ts - 2, ts - 2);
      const pad = primary ? 1 : 2;
      const bLen = Math.max(4, Math.floor(ts * (primary ? 0.34 : 0.24)));
      this.drawCornerBrackets(ctx, cx + pad, cy + pad, ts - pad * 2, ts - pad * 2, bLen, strokeColor);
    };

    if (run.activeTool === 'pickaxe') {
      highlightCell(pc, pr, true);
    } else if (run.activeTool === 'sweeper') {
      highlightCell(pc, pr, true);
      const cross = state.persistent.upgrades.N07 >= 2;
      const extras: Array<[number, number]> = cross
        ? [
            [pc + 1, pr],
            [pc - 1, pr],
            [pc, pr + 1],
            [pc, pr - 1],
          ]
        : Math.abs(run.dragDirX) >= Math.abs(run.dragDirY)
        ? [
            [pc + (run.dragDirX >= 0 ? 1 : -1), pr],
            [pc, pr - 1],
          ]
        : [
            [pc, pr + (run.dragDirY >= 0 ? 1 : -1)],
            [pc + 1, pr],
          ];
      for (const [ec, er] of extras) {
        highlightCell(ec, er, false);
      }
    } else {
      const rad = blasterRadius(state.persistent.upgrades.N07);
      const minC = Math.max(0, pc - rad);
      const maxC = Math.min(run.cols - 1, pc + rad);
      const minR = Math.max(0, pr - rad);
      const maxR = Math.min(run.rows - 1, pr + rad);
      const rx = gx + minC * ts;
      const ry = gy + minR * ts;
      const rw = (maxC - minC + 1) * ts;
      const rh = (maxR - minR + 1) * ts;
      ctx.fillStyle = fillColor;
      ctx.fillRect(rx, ry, rw, rh);
      this.drawCornerBrackets(ctx, rx + 1, ry + 1, rw - 2, rh - 2, Math.max(7, Math.floor(ts * 0.45)), strokeColor);
      highlightCell(pc, pr, true);
    }
  }

  private renderWorkshop(
    ctx: CanvasRenderingContext2D,
    state: RenderContextState,
    juice: JuiceSystem
  ): void {
    const p = state.persistent;
    const allowHover = !state.summaryOverlay;

    this.drawAmbientSparkles(ctx, state.timeSec, SPARKLE_RAINBOW, 16);

    // HUD Superior crema grueso
    this.drawPanel(ctx, HUD_RECT, PALETTE.PANEL_BG, PALETTE.BORDER_STRONG, PALETTE.TEXT_LIGHT);
    const coreIconFrame = Math.floor(state.timeSec * 3) % 2;
    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillRect(14, 11, 22, 22);
    ctx.fillStyle = PALETTE.PANEL_INNER;
    ctx.fillRect(16, 13, 18, 18);
    ctx.drawImage(this.sprites.coreFrames[coreIconFrame], 17, 14, 16, 16);
    drawBitmapTextShadow(ctx, 'TALLER DE MEJORAS', 44, 15, PALETTE.CYAN_MID, 2);
    this.drawBankPill(ctx, { x: 504, y: 6, w: 182, h: 32 }, state.displayedBank);
    this.drawGlobalControls(ctx, state);

    // Panel izquierdo: Árbol de Nodos
    this.drawPanel(ctx, TREE_PANEL_RECT, PALETTE.PANEL_BG, PALETTE.BORDER_STRONG, PALETTE.TEXT_LIGHT, true, true);
    ctx.fillStyle = 'rgba(156, 120, 82, 0.22)';
    for (let ty = TREE_PANEL_RECT.y + 16; ty < TREE_PANEL_RECT.y + TREE_PANEL_RECT.h - 48; ty += 16) {
      for (let tx = TREE_PANEL_RECT.x + 16; tx < TREE_PANEL_RECT.x + TREE_PANEL_RECT.w - 12; tx += 16) {
        ctx.fillRect(tx, ty, 2, 2);
      }
    }

    // Líneas ortogonales gruesas de dependencias (bloqueadas debajo, activas con circuito encima)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const passUnlocked of [false, true]) {
      for (const id of NODE_IDS) {
        const def = UPGRADE_NODES[id];
        const childPos = NODE_POSITIONS[id];
        const cx = childPos.x + Math.floor(childPos.w / 2);
        const cy = childPos.y;
        for (const req of def.requires) {
          const parentPos = NODE_POSITIONS[req.nodeId];
          const px = parentPos.x + Math.floor(parentPos.w / 2);
          const py = parentPos.y + parentPos.h;
          const unlocked = p.upgrades[req.nodeId] >= req.level;
          if (unlocked !== passUnlocked) continue;

          const traceEdge = () => {
            ctx.beginPath();
            if (parentPos.y === childPos.y) {
              const yMid = parentPos.y + Math.floor(parentPos.h / 2);
              const startX = childPos.x > parentPos.x ? parentPos.x + parentPos.w : parentPos.x;
              const endX = childPos.x > parentPos.x ? childPos.x : childPos.x + childPos.w;
              ctx.moveTo(startX, yMid);
              ctx.lineTo(endX, yMid);
            } else if (req.nodeId === 'N02' && id === 'N04') {
              // Rodeo exterior izquierdo para no cruzar detrás de N03 (ANCLAJE)
              const pMidY = parentPos.y + Math.floor(parentPos.h / 2);
              const cMidY = childPos.y + Math.floor(childPos.h / 2);
              ctx.moveTo(parentPos.x, pMidY);
              ctx.lineTo(21, pMidY);
              ctx.lineTo(21, cMidY);
              ctx.lineTo(childPos.x, cMidY);
            } else if (req.nodeId === 'N09' && id === 'N14') {
              // Pasillo entre columnas 3 y 4 para no cruzar detrás de N10 (TURBINA)
              const pMidY = parentPos.y + Math.floor(parentPos.h / 2);
              ctx.moveTo(parentPos.x + parentPos.w, pMidY);
              ctx.lineTo(373, pMidY);
              ctx.lineTo(373, 284);
              ctx.lineTo(cx, 284);
              ctx.lineTo(cx, cy);
            } else {
              const midY = req.nodeId === 'N01' ? 102 : Math.floor((py + cy) / 2);
              ctx.moveTo(px, py);
              ctx.lineTo(px, midY);
              ctx.lineTo(cx, midY);
              ctx.lineTo(cx, cy);
            }
            ctx.stroke();
          };

          const isSideDetour =
            (req.nodeId === 'N02' && id === 'N04') || (req.nodeId === 'N09' && id === 'N14');
          if (unlocked) {
            ctx.strokeStyle = PALETTE.SHADOW_INK;
            ctx.lineWidth = isSideDetour ? 4 : 5;
            traceEdge();
            ctx.strokeStyle = PALETTE.EMERALD_MID;
            ctx.lineWidth = isSideDetour ? 2.5 : 3;
            traceEdge();
            ctx.strokeStyle = PALETTE.EMERALD_BRIGHT;
            ctx.lineWidth = 1;
            traceEdge();
          } else {
            ctx.strokeStyle = PALETTE.BORDER_MUTED;
            ctx.lineWidth = 2;
            traceEdge();
          }
        }
      }
    }
    ctx.restore();

    if (p.upgrades.N01 >= 1) {
      ctx.fillStyle = PALETTE.SHADOW_INK;
      ctx.fillRect(252, 99, 6, 6);
      ctx.fillStyle = PALETTE.EMERALD_BRIGHT;
      ctx.fillRect(253, 100, 4, 4);
    }

    // Cabeceras de rama limpias y centradas (con tallo visible arriba y abajo)
    const branchHeaders: Array<{ label: string; x: number; color: string; accent: string }> = [
      { label: 'ESTABILIDAD', x: 78, color: PALETTE.EMERALD_DEEP, accent: PALETTE.EMERALD_MID },
      { label: 'HERRAMIENTAS', x: 196, color: PALETTE.GOLD_DEEP, accent: PALETTE.GOLD_MID },
      { label: 'DRONES', x: 314, color: PALETTE.CYAN_DEEP, accent: PALETTE.CYAN_MID },
      { label: 'RIQUEZA', x: 432, color: PALETTE.AMETHYST_DEEP, accent: PALETTE.AMETHYST_MID },
    ];
    for (const bh of branchHeaders) {
      const bx = bh.x - 52;
      const by = 107;
      const bw = 104;
      const bhgt = 18;
      ctx.fillStyle = PALETTE.SHADOW_INK;
      ctx.fillRect(bx, by, bw, bhgt);
      ctx.fillStyle = PALETTE.BORDER_STRONG;
      ctx.fillRect(bx + 1, by + 1, bw - 2, bhgt - 2);
      this.fillPanelInterior(ctx, bx + 2, by + 2, bw - 4, bhgt - 4, PALETTE.PANEL_INNER);
      ctx.fillStyle = bh.accent;
      ctx.fillRect(bx + 2, by + bhgt - 4, bw - 4, 2);
      drawBitmapText(ctx, bh.label, bh.x, by + 4, bh.color, 1, 'center');
    }

    // Nodos gruesos sin línea blanca superior que tape el texto
    const shimmerTick = Math.floor(state.timeSec * 5) % 2 === 0;
    for (const id of NODE_IDS) {
      const def = UPGRADE_NODES[id];
      const r = NODE_POSITIONS[id];
      const level = p.upgrades[id];
      const maxed = level >= def.maxLevel;
      const unlocked = isNodeUnlocked(id, p);
      const affordable = canBuyNode(id, p);
      const selected = state.selectedNode === id;
      const hovered = allowHover && pointInRect(state.pointerX, state.pointerY, r);

      let border: string = PALETTE.BORDER_MUTED;
      let bg: string = PALETTE.PANEL_INNER;
      if (maxed) {
        bg = PALETTE.EMERALD_MID;
        border = PALETTE.EMERALD_DEEP;
      } else if (affordable) {
        bg = PALETTE.PANEL_RAISED;
        border = shimmerTick ? PALETTE.GOLD_MID : PALETTE.GOLD_BRIGHT;
      } else if (unlocked) {
        bg = PALETTE.PANEL_RAISED;
        border = hovered ? PALETTE.GOLD_MID : PALETTE.CYAN_MID;
      }
      if (selected) {
        border = PALETTE.SHADOW_INK;
      }

      this.drawPanel(ctx, r, bg, border, undefined, false, selected || affordable);

      if (selected) {
        ctx.strokeStyle = PALETTE.CYAN_BRIGHT;
        ctx.lineWidth = 2;
        ctx.strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
        ctx.lineWidth = 1;
        ctx.fillStyle = PALETTE.TEXT_LIGHT;
        ctx.fillRect(r.x + 2, r.y + 2, 3, 2);
        ctx.fillRect(r.x + r.w - 5, r.y + 2, 3, 2);
        ctx.fillRect(r.x + 2, r.y + r.h - 4, 3, 2);
        ctx.fillRect(r.x + r.w - 5, r.y + r.h - 4, 3, 2);
      }

      if (maxed) {
        drawBitmapTextShadow(ctx, def.shortName, r.x + r.w / 2, r.y + 4, PALETTE.TEXT_LIGHT, 1, 'center');
        drawBitmapTextShadow(ctx, 'MÁX', r.x + r.w / 2, r.y + 18, PALETTE.GOLD_BRIGHT, 1, 'center');
      } else {
        const titleColor = unlocked ? PALETTE.TEXT_DARK : PALETTE.TEXT_MUTED;
        drawBitmapText(ctx, def.shortName, r.x + r.w / 2, r.y + 6, titleColor, 1, 'center');
        const cost = getNodeCost(id, level);
        drawBitmapText(
          ctx,
          `${formatNumber(cost)} CR`,
          r.x + r.w / 2,
          r.y + 17,
          affordable ? PALETTE.GOLD_DEEP : unlocked ? PALETTE.CYAN_DEEP : PALETTE.TEXT_MUTED,
          1,
          'center'
        );
      }

      if (affordable && shimmerTick) {
        drawPixelStar(ctx, r.x + r.w - 8, r.y + 8, 2, PALETTE.GOLD_MID, PALETTE.TEXT_LIGHT);
      }

      const barW = Math.min(r.w - 20, 88);
      const barH = 7;
      const barX = r.x + Math.floor((r.w - barW) / 2);
      const barY = r.y + r.h - 11;
      this.drawSegmentedBar(
        ctx,
        barX,
        barY,
        barW,
        barH,
        level,
        def.maxLevel,
        maxed,
        unlocked,
        maxed ? state.timeSec + r.x * 0.01 : undefined
      );
    }

    // Pie del árbol: 5 Sellos de Zona + Progreso de Expansión (I–IV)
    const currentGrid = getGridDimensionsForState(p);
    drawBitmapText(ctx, 'BONOS DE ESTRATO:', 24, 344, PALETTE.TEXT_MUTED, 1);
    drawBitmapText(
      ctx,
      `EXPANSIÓN: ${ROMAN_TIERS[currentGrid.tier]}`,
      486,
      344,
      PALETTE.CYAN_DEEP,
      1,
      'right'
    );

    let hoveredSeal: StratumId | null = null;
    for (const s of [1, 2, 3, 4, 5] as const) {
      const sr = STRATUM_SEAL_RECTS[s];
      const done = p.strataCompleted[s];
      const hover = allowHover && pointInRect(state.pointerX, state.pointerY, sr);
      if (hover) hoveredSeal = s;
      this.drawPanel(
        ctx,
        sr,
        done ? PALETTE.EMERALD_MID : PALETTE.PANEL_INNER,
        hover ? PALETTE.GOLD_BRIGHT : done ? PALETTE.EMERALD_DEEP : PALETTE.BORDER_MUTED
      );
      ctx.fillStyle = done && s === 3 ? PALETTE.LIME_SPARK : STRATUM_THEMES[s].frameAccent;
      ctx.fillRect(sr.x + 5, sr.y + 5, 3, 18);
      if (done) {
        drawPixelStar(ctx, sr.x + 14, sr.y + 14, 2, PALETTE.GOLD_BRIGHT, PALETTE.TEXT_LIGHT);
        drawBitmapTextShadow(ctx, `E${s} SELL.`, sr.x + 48, sr.y + 10, PALETTE.TEXT_LIGHT, 1, 'center');
      } else {
        drawBitmapText(ctx, `E${s} PEND.`, sr.x + 46, sr.y + 10, PALETTE.TEXT_MUTED, 1, 'center');
      }
    }

    // Barra de progresión de Expansión I–IV
    this.drawPanel(ctx, { x: 24, y: 394, w: 462, h: 32 }, PALETTE.PANEL_INNER, PALETTE.BORDER_STRONG);
    const tierOrder = [1, 2, 3, 4] as const;
    let hoveredTier: 1 | 2 | 3 | 4 | null = null;
    for (const tier of tierOrder) {
      const t = GRID_TIERS[tier];
      const cr = EXPANSION_TIER_RECTS[tier];
      const active = currentGrid.tier >= t.tier;
      const hover = allowHover && pointInRect(state.pointerX, state.pointerY, cr);
      if (hover) hoveredTier = tier;
      ctx.fillStyle = active ? PALETTE.CYAN_MID : PALETTE.PANEL_BG;
      ctx.fillRect(cr.x, cr.y, cr.w, cr.h);
      if (active) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fillRect(cr.x + 2, cr.y + 2, cr.w - 4, 2);
      }
      ctx.strokeStyle = hover
        ? PALETTE.GOLD_BRIGHT
        : active
        ? PALETTE.SHADOW_INK
        : PALETTE.BORDER_MUTED;
      ctx.lineWidth = 2;
      ctx.strokeRect(cr.x, cr.y, cr.w, cr.h);
      ctx.lineWidth = 1;
      const numeral = ROMAN_TIERS[tier];
      if (active) {
        drawBitmapTextShadow(ctx, numeral, cr.x + cr.w / 2, cr.y + 6, PALETTE.TEXT_LIGHT, 1, 'center');
      } else {
        drawBitmapText(ctx, numeral, cr.x + cr.w / 2, cr.y + 6, PALETTE.TEXT_MUTED, 1, 'center');
      }
    }
    const nextHint = EXPANSION_NEXT_HINTS[currentGrid.tier];
    drawBitmapText(
      ctx,
      nextHint,
      478,
      406,
      currentGrid.tier < 4 ? PALETTE.GOLD_DEEP : PALETTE.EMERALD_DEEP,
      1,
      'right'
    );

    // Panel derecho crema grueso: Inspector + Selector Estrato + Lanzar
    this.drawPanel(ctx, INSPECTOR_PANEL_RECT, PALETTE.PANEL_BG, PALETTE.BORDER_STRONG, PALETTE.TEXT_LIGHT, true, true);

    const node = UPGRADE_NODES[state.selectedNode];
    const lvl = p.upgrades[state.selectedNode];
    const maxed = lvl >= node.maxLevel;
    const unlocked = isNodeUnlocked(state.selectedNode, p);
    const affordable = canBuyNode(state.selectedNode, p);
    const cost = getNodeCost(state.selectedNode, lvl);

    // Cabecera enmarcada del nodo seleccionado
    this.fillPanelInterior(ctx, 522, 59, 252, 31, PALETTE.PANEL_INNER);
    ctx.fillStyle = maxed ? PALETTE.EMERALD_MID : PALETTE.GOLD_MID;
    ctx.fillRect(522, 88, 252, 2);
    drawBitmapText(ctx, `${node.id}: ${node.name.toUpperCase()}`, 528, 63, PALETTE.GOLD_DEEP, 1);
    drawBitmapText(ctx, `NIVEL ${lvl} / ${node.maxLevel}`, 528, 76, PALETTE.CYAN_DEEP, 1);
    this.drawSegmentedBar(ctx, 696, 78, 72, 6, lvl, node.maxLevel, maxed, unlocked);

    const descLines = wrapTextByWidth(ctx, node.description, 248, 3, 1);
    descLines.forEach((line, idx) => {
      drawBitmapText(ctx, line, 522, 96 + idx * 13, PALETTE.TEXT_DARK, 1);
    });

    // Vista previa de estadística
    this.drawPanel(ctx, { x: 522, y: 136, w: 252, h: 28 }, PALETTE.PANEL_INNER, PALETTE.CYAN_MID);
    drawBitmapText(
      ctx,
      getUpgradeStatPreview(state.selectedNode, p),
      648,
      146,
      PALETTE.CYAN_DEEP,
      1,
      'center'
    );

    if (!unlocked) {
      const reqText = node.requires.map((r) => `${r.nodeId} Nv${r.level}`).join('+');
      drawBitmapText(
        ctx,
        `REQ: ${node.requiresStratum5 ? 'E5+' : ''}${reqText}`,
        522,
        170,
        PALETTE.CORAL_DEEP,
        1
      );
    } else if (p.lastRunSummary) {
      const last = p.lastRunSummary;
      const tag =
        last.outcome === 'collapse'
          ? 'COLAPSO'
          : last.outcome === 'victory'
          ? '¡VICTORIA!'
          : 'EXTRACCIÓN';
      drawBitmapText(
        ctx,
        `ÚLTIMA: ${tag} +${formatNumber(last.creditsEarned)} CR`,
        522,
        170,
        last.outcome === 'collapse' ? PALETTE.CORAL_DEEP : PALETTE.EMERALD_DEEP,
        1
      );
    }

    drawBitmapText(
      ctx,
      `BONO E${p.selectedStartStratum}: ${STRATA[p.selectedStartStratum].bonusLabel.toUpperCase()}`,
      522,
      190,
      PALETTE.TEXT_MUTED,
      1
    );

    this.drawButton(
      ctx,
      BUY_NODE_BTN_RECT,
      maxed
        ? 'MEJORA AL MÁXIMO'
        : !unlocked
        ? 'BLOQUEADO'
        : `MEJORAR [B] (${formatNumber(cost)} CR)`,
      {
        bg: affordable ? PALETTE.EMERALD_MID : PALETTE.PANEL_INNER,
        border: affordable ? PALETTE.EMERALD_DEEP : PALETTE.BORDER_MUTED,
        textColor: affordable ? PALETTE.TEXT_LIGHT : PALETTE.TEXT_MUTED,
        disabled: !affordable,
        hovered: affordable && pointInRect(state.pointerX, state.pointerY, BUY_NODE_BTN_RECT),
      }
    );

    ctx.fillStyle = 'rgba(71, 40, 26, 0.24)';
    ctx.fillRect(522, 252, 252, 1);

    drawBitmapText(ctx, 'ZONA Y NIVEL INICIAL:', 522, 258, PALETTE.TEXT_MUTED, 1);
    for (const s of [1, 2, 3, 4, 5] as const) {
      const sr = STRATUM_SELECT_RECTS[s];
      const open = s <= p.maxStratumUnlocked;
      const active = p.selectedStartStratum === s;
      const sTheme = STRATUM_THEMES[s];
      this.drawButton(ctx, sr, `E${s}`, {
        bg: active ? sTheme.frameAccent : PALETTE.PANEL_RAISED,
        border: active ? PALETTE.SHADOW_INK : PALETTE.BORDER_MUTED,
        textColor: open ? (active ? PALETTE.TEXT_LIGHT : PALETTE.TEXT_DARK) : PALETTE.TEXT_MUTED,
        disabled: !open,
        hovered: open && pointInRect(state.pointerX, state.pointerY, sr),
        shadowText: active,
      });
    }

    const maxSub = getMaxUnlockedSubLevelForStratum(p, p.selectedStartStratum);
    for (const lv of [1, 2, 3] as SubLevel[]) {
      const lr = SUBLEVEL_SELECT_RECTS[lv];
      const open = lv <= maxSub;
      const active = p.selectedStartSubLevel === lv;
      this.drawButton(ctx, lr, `NV ${lv}`, {
        bg: active ? PALETTE.CYAN_MID : PALETTE.PANEL_RAISED,
        border: active ? PALETTE.SHADOW_INK : PALETTE.BORDER_MUTED,
        textColor: open ? (active ? PALETTE.TEXT_LIGHT : PALETTE.TEXT_DARK) : PALETTE.TEXT_MUTED,
        disabled: !open,
        hovered: open && pointInRect(state.pointerX, state.pointerY, lr),
        shadowText: active,
      });
    }

    const selTheme = STRATUM_THEMES[p.selectedStartStratum];
    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillRect(522, 333, 8, 8);
    ctx.fillStyle = selTheme.frameAccent;
    ctx.fillRect(523, 334, 6, 6);
    drawBitmapText(
      ctx,
      STRATA[p.selectedStartStratum].name.toUpperCase(),
      535,
      332,
      selTheme.oreInk,
      1
    );

    this.drawButton(
      ctx,
      START_RUN_BTN_RECT,
      `EXCAVAR E${p.selectedStartStratum}-${p.selectedStartSubLevel} [ENTER]`,
      {
        bg: PALETTE.EMERALD_MID,
        border: PALETTE.EMERALD_DEEP,
        textColor: PALETTE.TEXT_LIGHT,
        hovered: pointInRect(state.pointerX, state.pointerY, START_RUN_BTN_RECT),
      }
    );

    this.drawButton(
      ctx,
      OVERDRIVE_BTN_RECT,
      p.coreDefeated ? (p.overdriveEnabled ? 'SOBREC. ON' : 'SOBREC. OFF') : 'FINAL PEND.',
      {
        bg: p.overdriveEnabled
          ? PALETTE.AMETHYST_MID
          : p.coreDefeated
          ? PALETTE.PANEL_RAISED
          : PALETTE.PANEL_INNER,
        border: p.overdriveEnabled
          ? PALETTE.AMETHYST_DEEP
          : p.coreDefeated
          ? PALETTE.AMETHYST_MID
          : PALETTE.BORDER_MUTED,
        textColor: p.overdriveEnabled
          ? PALETTE.TEXT_LIGHT
          : p.coreDefeated
          ? PALETTE.AMETHYST_DEEP
          : PALETTE.TEXT_MUTED,
        disabled: !p.coreDefeated,
        hovered: p.coreDefeated && pointInRect(state.pointerX, state.pointerY, OVERDRIVE_BTN_RECT),
        shadowText: p.overdriveEnabled,
      }
    );

    this.drawButton(ctx, EXPORT_BTN_RECT, 'EXP', {
      bg: PALETTE.PANEL_INNER,
      border: PALETTE.BORDER_STRONG,
      textColor: PALETTE.TEXT_DARK,
      hovered: pointInRect(state.pointerX, state.pointerY, EXPORT_BTN_RECT),
      shadowText: false,
    });

    this.drawButton(ctx, IMPORT_BTN_RECT, 'IMP', {
      bg: PALETTE.PANEL_INNER,
      border: PALETTE.BORDER_STRONG,
      textColor: PALETTE.TEXT_DARK,
      hovered: pointInRect(state.pointerX, state.pointerY, IMPORT_BTN_RECT),
      shadowText: false,
    });

    this.drawButton(ctx, RESET_BTN_RECT, state.resetArmed ? 'OK?' : 'DEL', {
      bg: state.resetArmed ? PALETTE.CORAL_MID : PALETTE.PANEL_INNER,
      border: state.resetArmed ? PALETTE.CORAL_DEEP : PALETTE.BORDER_STRONG,
      textColor: state.resetArmed ? PALETTE.TEXT_LIGHT : PALETTE.CORAL_DEEP,
      hovered: pointInRect(state.pointerX, state.pointerY, RESET_BTN_RECT),
      shadowText: state.resetArmed,
    });

    // Tooltips contextuales de sellos E1..E5 y chips de Expansión I..IV
    if (hoveredSeal !== null) {
      const sr = STRATUM_SEAL_RECTS[hoveredSeal];
      const done = p.strataCompleted[hoveredSeal];
      this.drawTooltip(ctx, sr.x + sr.w / 2, sr.y, [
        { text: `E${hoveredSeal}: ${STRATA[hoveredSeal].name.toUpperCase()}`, color: STRATUM_THEMES[hoveredSeal].oreInk },
        {
          text: done ? 'ESTADO: SELLADO (ACTIVO)' : 'ESTADO: PENDIENTE',
          color: done ? PALETTE.EMERALD_DEEP : PALETTE.TEXT_MUTED,
        },
        { text: `BONO: ${STRATA[hoveredSeal].bonusLabel.toUpperCase()}`, color: PALETTE.GOLD_DEEP },
      ]);
    } else if (hoveredTier !== null) {
      const cr = EXPANSION_TIER_RECTS[hoveredTier];
      const t = GRID_TIERS[hoveredTier];
      const active = currentGrid.tier >= t.tier;
      this.drawTooltip(ctx, cr.x + cr.w / 2, cr.y, [
        {
          text: `EXPANSIÓN ${ROMAN_TIERS[hoveredTier]} · TABLERO ${t.label.replace('x', '×')}`,
          color: PALETTE.CYAN_DEEP,
        },
        {
          text: active ? 'ESTADO: DESBLOQUEADO' : EXPANSION_REQS[hoveredTier],
          color: active ? PALETTE.EMERALD_DEEP : PALETTE.GOLD_DEEP,
        },
      ]);
    }

    juice.renderUiParticles(ctx);

    if (state.summaryOverlay) {
      const s = state.summaryOverlay;
      const isCollapse = s.outcome === 'collapse';
      const salvagePct = Math.round(salvageFactor(p.upgrades.N03) * 100);
      ctx.fillStyle = 'rgba(28, 14, 9, 0.56)';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      this.drawGlobalControls(ctx, state);
      this.drawPanel(
        ctx,
        SUMMARY_MODAL_RECT,
        PALETTE.PANEL_BG,
        isCollapse ? PALETTE.CORAL_DEEP : PALETTE.EMERALD_DEEP,
        PALETTE.TEXT_LIGHT,
        true,
        true
      );
      drawBitmapTextShadow(
        ctx,
        isCollapse ? 'COLAPSO DE ESTRATO' : 'EXTRACCIÓN COMPLETADA',
        400,
        98,
        isCollapse ? PALETTE.CORAL_MID : PALETTE.EMERALD_MID,
        2,
        'center'
      );
      drawBitmapText(
        ctx,
        `ZONA E${s.stratumReached}-${s.subLevelReached}: ${STRATA[s.stratumReached].name.toUpperCase()} · ${formatDuration(s.durationSec)}`,
        400,
        126,
        PALETTE.TEXT_MUTED,
        1,
        'center'
      );

      this.drawPanel(ctx, { x: 222, y: 146, w: 356, h: 154 }, PALETTE.PANEL_INNER, PALETTE.BORDER_MUTED);
      const y1 = isCollapse ? 155 : 159;
      const y2 = isCollapse ? 173 : 179;
      drawBitmapText(ctx, 'BOTÍN BASE', 236, y1, PALETTE.TEXT_MUTED, 1);
      drawBitmapText(ctx, `${formatNumber(s.bag)} CR`, 564, y1, PALETTE.TEXT_DARK, 1, 'right');

      drawBitmapText(ctx, 'MULT DESCENSO', 236, y2, PALETTE.TEXT_MUTED, 1);
      drawBitmapText(ctx, `x${s.multiplier.toFixed(2)}`, 564, y2, PALETTE.GOLD_DEEP, 1, 'right');

      if (isCollapse) {
        drawBitmapText(ctx, 'RESCATE APLICADO', 236, 191, PALETTE.TEXT_MUTED, 1);
        drawBitmapText(ctx, `${salvagePct}%`, 564, 191, PALETTE.CORAL_DEEP, 1, 'right');
      }

      ctx.fillStyle = 'rgba(71, 40, 26, 0.22)';
      ctx.fillRect(236, 207, 328, 1);

      this.drawCoinIcon(ctx, 242, 224, 7);
      drawBitmapText(ctx, 'ACREDITADO', 255, 219, PALETTE.EMERALD_DEEP, 1);
      drawBitmapTextShadow(
        ctx,
        `+${formatNumber(s.creditsEarned)} CR`,
        564,
        214,
        PALETTE.GOLD_MID,
        2,
        'right'
      );

      drawBitmapText(ctx, `BLOQUES: ${s.blocksBroken}`, 236, 246, PALETTE.TEXT_DARK, 1);
      drawBitmapText(ctx, `CADENA MÁX: x${s.maxChain}`, 564, 246, PALETTE.GOLD_DEEP, 1, 'right');

      if (s.newlyCompletedStrata.length > 0) {
        ctx.fillStyle = PALETTE.EMERALD_MID;
        ctx.fillRect(236, 268, 328, 22);
        ctx.fillStyle = PALETTE.EMERALD_BRIGHT;
        ctx.fillRect(236, 268, 328, 2);
        drawBitmapTextShadow(
          ctx,
          `SELLO DESBLOQUEADO: ${s.newlyCompletedStrata.map((id) => `E${id}`).join(', ')}`,
          400,
          273,
          PALETTE.TEXT_LIGHT,
          1,
          'center'
        );
      }

      this.drawButton(ctx, SUMMARY_CLOSE_BTN_RECT, 'CONTINUAR [ENTER]', {
        bg: PALETTE.EMERALD_MID,
        border: PALETTE.EMERALD_DEEP,
        textColor: PALETTE.TEXT_LIGHT,
        hovered: pointInRect(state.pointerX, state.pointerY, SUMMARY_CLOSE_BTN_RECT),
      });
    }
  }

  private renderVictory(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
    const p = state.persistent;

    this.drawAmbientSparkles(ctx, state.timeSec, SPARKLE_RAINBOW, 42);

    const beamPulse = Math.floor(state.timeSec * 6) % 2;
    ctx.fillStyle = 'rgba(255, 223, 56, 0.24)';
    ctx.fillRect(368, 0, 64, 104);
    ctx.fillStyle = PALETTE.GOLD_BRIGHT;
    ctx.fillRect(380, 0, 40, 104);
    ctx.fillStyle = PALETTE.EMERALD_BRIGHT;
    ctx.fillRect(385, 0, 30, 104);
    ctx.fillStyle = PALETTE.CYAN_BRIGHT;
    ctx.fillRect(390, 0, 20, 104);
    ctx.fillStyle = PALETTE.CORE_ROSE;
    ctx.fillRect(395, 0, 10, 104);
    ctx.fillStyle = beamPulse === 0 ? PALETTE.TEXT_LIGHT : PALETTE.GOLD_BRIGHT;
    ctx.fillRect(398, 0, 4, 104);

    const bob = Math.round(Math.sin(state.timeSec * 2.5) * 4);
    ctx.fillStyle = PALETTE.SHADOW_INK;
    ctx.fillRect(378, 30 + bob, 44, 44);
    ctx.fillStyle = beamPulse === 0 ? PALETTE.GOLD_BRIGHT : PALETTE.CYAN_BRIGHT;
    ctx.fillRect(380, 32 + bob, 40, 40);
    ctx.drawImage(this.sprites.coreFrames[beamPulse], 384, 36 + bob);
    drawPixelStar(ctx, 356, 42 + bob, beamPulse === 0 ? 3 : 2, PALETTE.GOLD_BRIGHT, PALETTE.TEXT_LIGHT);
    drawPixelStar(ctx, 444, 58 - bob, beamPulse === 1 ? 3 : 2, PALETTE.CYAN_BRIGHT, PALETTE.TEXT_LIGHT);

    this.drawPanel(
      ctx,
      { x: 110, y: 104, w: 580, h: 252 },
      PALETTE.PANEL_BG,
      PALETTE.CORE_ROSE,
      PALETTE.GOLD_BRIGHT,
      true,
      true
    );
    drawBitmapTextShadow(ctx, 'EL NÚCLEO CERO HA DESPERTADO', 400, 120, PALETTE.GOLD_MID, 2, 'center');
    drawBitmapText(
      ctx,
      'NO ERA MINERAL: ERA UNA CÁPSULA-SEMILLA ESTELAR.',
      400,
      148,
      PALETTE.TEXT_DARK,
      1,
      'center'
    );
    drawBitmapText(
      ctx,
      'SU LATIDO ELEVA UN FARO DE ENERGÍA SOBRE EL ABISMO.',
      400,
      164,
      PALETTE.CYAN_DEEP,
      1,
      'center'
    );
    this.drawDiamondRule(ctx, 400, 181, 200, PALETTE.BORDER_MUTED, PALETTE.CORE_ROSE);

    this.drawPanel(ctx, { x: 140, y: 190, w: 520, h: 146 }, PALETTE.PANEL_INNER, PALETTE.BORDER_MUTED);
    drawBitmapText(ctx, 'TIEMPO TOTAL', 160, 210, PALETTE.TEXT_MUTED, 1);
    drawBitmapText(ctx, formatDuration(p.stats.playTimeSec), 400, 210, PALETTE.TEXT_DARK, 1, 'right');

    drawBitmapText(ctx, 'JORNADAS COMPLETADAS', 160, 238, PALETTE.TEXT_MUTED, 1);
    drawBitmapText(ctx, String(p.stats.runsCompleted), 400, 238, PALETTE.TEXT_DARK, 1, 'right');

    drawBitmapText(ctx, 'BLOQUES EXCAVADOS', 160, 266, PALETTE.TEXT_MUTED, 1);
    drawBitmapText(ctx, String(p.stats.totalBlocksBroken), 400, 266, PALETTE.EMERALD_DEEP, 1, 'right');

    drawBitmapText(ctx, 'MAYOR CADENA EXPLOSIVA', 160, 294, PALETTE.TEXT_MUTED, 1);
    drawBitmapText(ctx, `x${p.stats.maxChain}`, 400, 294, PALETTE.GOLD_DEEP, 1, 'right');

    ctx.fillStyle = 'rgba(71, 40, 26, 0.22)';
    ctx.fillRect(418, 204, 2, 118);

    drawBitmapText(ctx, 'CRÉDITOS ACUMULADOS', 436, 208, PALETTE.TEXT_MUTED, 1);
    this.drawCoinIcon(ctx, 446, 236, 8);
    drawBitmapTextShadow(ctx, `${formatNumber(p.stats.totalCreditsEarned)} CR`, 460, 227, PALETTE.GOLD_MID, 2);

    ctx.fillStyle = PALETTE.AMETHYST_MID;
    ctx.fillRect(432, 263, 212, 18);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(432, 263, 212, 2);
    ctx.save();
    ctx.font = `700 9px ${UI_FONT_FAMILY}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = PALETTE.SHADOW_INK;
    ctx.strokeText('MODO SOBRECARGA DESBLOQUEADO', 538, 272.5, 200);
    ctx.fillStyle = PALETTE.TEXT_LIGHT;
    ctx.fillText('MODO SOBRECARGA DESBLOQUEADO', 538, 272.5, 200);
    ctx.restore();
    drawBitmapText(ctx, 'ECONOMÍA Y VELOCIDAD x2', 432, 289, PALETTE.TEXT_MUTED, 1);

    this.drawButton(ctx, VICTORY_OVERDRIVE_BTN_RECT, 'MODO SOBRECARGA (x2)', {
      bg: PALETTE.AMETHYST_MID,
      border: PALETTE.AMETHYST_DEEP,
      textColor: PALETTE.TEXT_LIGHT,
      hovered: pointInRect(state.pointerX, state.pointerY, VICTORY_OVERDRIVE_BTN_RECT),
    });

    this.drawButton(ctx, VICTORY_CONTINUE_BTN_RECT, 'VOLVER AL TALLER', {
      bg: PALETTE.EMERALD_MID,
      border: PALETTE.EMERALD_DEEP,
      textColor: PALETTE.TEXT_LIGHT,
      hovered: pointInRect(state.pointerX, state.pointerY, VICTORY_CONTINUE_BTN_RECT),
    });

    this.drawGlobalControls(ctx, state);
  }
}
