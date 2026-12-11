import {
  GATE_QUOTA,
  GRID_COLS,
  NODE_IDS,
  STRATA,
  TOOLS,
  UPGRADE_NODES,
} from '../sim/catalog';
import {
  canBuyNode,
  descentMultiplier,
  droneStats,
  getNodeCost,
  isNodeUnlocked,
  isToolUnlocked,
  salvageFactor,
} from '../sim/economy';
import type { NodeId, PersistentState, RunState, StratumId, ToolId } from '../sim/types';
import {
  BOARD_FRAME_RECT,
  BUY_NODE_BTN_RECT,
  DESCEND_BTN_RECT,
  DOCK_RECT,
  EXPORT_BTN_RECT,
  EXTRACT_BTN_RECT,
  FULLSCREEN_BTN_RECT,
  GRID_RECT,
  HUD_RECT,
  INSPECTOR_PANEL_RECT,
  MUTE_BTN_RECT,
  NODE_POSITIONS,
  OVERDRIVE_BTN_RECT,
  RESET_BTN_RECT,
  SIDE_PANEL_RECT,
  START_RUN_BTN_RECT,
  STRATUM_SELECT_RECTS,
  TILE_SIZE,
  TITLE_NEW_BTN_RECT,
  TITLE_PLAY_BTN_RECT,
  TOOL_BTN_RECTS,
  TREE_PANEL_RECT,
  VICTORY_CONTINUE_BTN_RECT,
  VICTORY_OVERDRIVE_BTN_RECT,
  pointInRect,
  type Rect,
} from '../ui/layout';
import { JuiceSystem } from './particles';
import { PALETTE, STRATUM_THEMES } from './palette';
import { SpriteAtlas, drawBitmapText } from './sprites';
import { LOGICAL_H, LOGICAL_W } from './viewport';

export type ScreenMode = 'title' | 'mining' | 'workshop' | 'victory';

export interface RenderContextState {
  screen: ScreenMode;
  persistent: PersistentState;
  run: RunState | null;
  selectedNode: NodeId;
  pointerX: number;
  pointerY: number;
  pointerCol: number | null;
  pointerRow: number | null;
  timeSec: number;
  isFullscreen: boolean;
  resetArmed: boolean;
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

  private drawPanel(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    bg: string,
    border: string,
    innerBevel?: string
  ): void {
    ctx.fillStyle = PALETTE.ABYSS_BLACK;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = border;
    ctx.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    ctx.fillStyle = bg;
    ctx.fillRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
    if (innerBevel) {
      ctx.fillStyle = innerBevel;
      ctx.fillRect(r.x + 2, r.y + 2, r.w - 4, 1);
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
    }
  ): void {
    const bg = opts.disabled ? PALETTE.DARK_SLATE : opts.bg;
    const border = opts.disabled
      ? PALETTE.BASALT
      : opts.hovered
      ? PALETTE.BONE_WHITE
      : opts.border;
    const textColor = opts.disabled ? PALETTE.SHALE : opts.textColor;

    ctx.fillStyle = PALETTE.ABYSS_BLACK;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = border;
    ctx.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    ctx.fillStyle = bg;
    ctx.fillRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);

    if (opts.subLabel) {
      drawBitmapText(ctx, label, r.x + r.w / 2, r.y + 6, textColor, 1, 'center');
      drawBitmapText(ctx, opts.subLabel, r.x + r.w / 2, r.y + 18, textColor, 1, 'center');
    } else {
      drawBitmapText(ctx, label, r.x + r.w / 2, r.y + Math.floor((r.h - 7) / 2), textColor, 1, 'center');
    }
  }

  private drawGlobalControls(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
    const muteHover = pointInRect(state.pointerX, state.pointerY, MUTE_BTN_RECT);
    const fsHover = pointInRect(state.pointerX, state.pointerY, FULLSCREEN_BTN_RECT);

    this.drawButton(ctx, MUTE_BTN_RECT, state.persistent.muted ? 'X' : 'S', {
      bg: state.persistent.muted ? PALETTE.DEEP_WINE : PALETTE.BASALT,
      border: state.persistent.muted ? PALETTE.ALERT_CRIMSON : PALETTE.SILVER,
      textColor: PALETTE.BONE_WHITE,
      hovered: muteHover,
    });

    this.drawButton(ctx, FULLSCREEN_BTN_RECT, state.isFullscreen ? '[]' : 'FS', {
      bg: PALETTE.BASALT,
      border: PALETTE.SILVER,
      textColor: PALETTE.COBALT_CYAN,
      hovered: fsHover,
    });
  }

  render(ctx: CanvasRenderingContext2D, state: RenderContextState, juice: JuiceSystem): void {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = PALETTE.ABYSS_BLACK;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    if (state.screen === 'title') {
      this.renderTitle(ctx, state);
    } else if (state.screen === 'mining' && state.run) {
      this.renderMining(ctx, state, state.run, juice);
    } else if (state.screen === 'workshop') {
      this.renderWorkshop(ctx, state);
    } else if (state.screen === 'victory') {
      this.renderVictory(ctx, state);
    }

    if (state.toastText) {
      const box: Rect = { x: 180, y: 326, w: 280, h: 22 };
      this.drawPanel(ctx, box, PALETTE.DARK_SLATE, PALETTE.SOLAR_AMBER);
      drawBitmapText(ctx, state.toastText, 320, 333, PALETTE.SOLAR_AMBER, 1, 'center');
    }
  }

  private renderTitle(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
    // Fondo cuadriculado decorativo con estratos
    for (let row = 0; row < 22; row++) {
      for (let col = 0; col < 40; col++) {
        const s = (Math.min(4, Math.floor(row / 6) + 1)) as StratumId;
        const hash = (col * 37 + row * 17) % 19;
        if (hash < 4) {
          ctx.drawImage(this.sprites.ores[s], col * 16, row * 16);
        } else {
          ctx.drawImage(this.sprites.rocks[s], col * 16, row * 16);
        }
      }
    }
    // Viñeta oscura para alto contraste
    ctx.fillStyle = PALETTE.ABYSS_BLACK;
    ctx.fillRect(72, 34, 496, 292);
    this.drawPanel(ctx, { x: 76, y: 38, w: 488, h: 284 }, PALETTE.DARK_SLATE, PALETTE.COBALT_CYAN, PALETTE.BONE_WHITE);

    // Núcleo animado decorativo
    const pulse = Math.floor(state.timeSec * 3) % 2;
    ctx.drawImage(this.sprites.coreFrames[pulse], 304, 54);

    // Logo pixelado
    drawBitmapText(ctx, 'ZERO CORE', 321, 98, PALETTE.ABYSS_BLACK, 4, 'center');
    drawBitmapText(ctx, 'ZERO CORE', 320, 96, PALETTE.SOLAR_AMBER, 4, 'center');
    drawBitmapText(ctx, 'EXCAVA EL ABISMO. DESPIERTA EL LATIDO.', 320, 134, PALETTE.COBALT_CYAN, 1, 'center');

    // Tarjeta de controles
    this.drawPanel(ctx, { x: 108, y: 152, w: 424, h: 48 }, PALETTE.ABYSS_BLACK, PALETTE.SHALE);
    drawBitmapText(ctx, 'MANTEN PULSADO Y ARRASTRA PARA EXCAVAR', 320, 160, PALETTE.BONE_WHITE, 1, 'center');
    drawBitmapText(ctx, '[1/2/3] HERRAMIENTA   [E] EXTRAER   [D] BAJAR   [F] PANTALLA', 320, 174, PALETTE.SILVER, 1, 'center');
    drawBitmapText(ctx, 'CUIDADO CON ROCA INESTABLE: USA EXPLOSIONES O DRONES', 320, 186, PALETTE.ALERT_CRIMSON, 1, 'center');

    const hasSave = state.persistent.stats.runsCompleted > 0 || state.persistent.credits > 0;
    const playLabel = hasSave ? 'CONTINUAR EXPEDICION' : 'INICIAR EXCAVACION';
    this.drawButton(ctx, TITLE_PLAY_BTN_RECT, playLabel, {
      bg: PALETTE.DARK_JADE,
      border: PALETTE.NEON_EMERALD,
      textColor: PALETTE.BONE_WHITE,
      hovered: pointInRect(state.pointerX, state.pointerY, TITLE_PLAY_BTN_RECT),
    });

    if (hasSave) {
      this.drawButton(
        ctx,
        TITLE_NEW_BTN_RECT,
        state.resetArmed ? 'PULSA OTRA VEZ: BORRAR' : 'BORRAR PARTIDA',
        {
          bg: state.resetArmed ? PALETTE.DEEP_WINE : PALETTE.BASALT,
          border: state.resetArmed ? PALETTE.ALERT_CRIMSON : PALETTE.SHALE,
          textColor: PALETTE.BONE_WHITE,
          hovered: pointInRect(state.pointerX, state.pointerY, TITLE_NEW_BTN_RECT),
        }
      );
    }

    drawBitmapText(ctx, '640x360 PIXEL PERFECT - 16 COLORES - WEB AUDIO 8-BIT', 320, 302, PALETTE.SHALE, 1, 'center');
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

    // 1. HUD Superior (0..640 x 0..44)
    this.drawPanel(ctx, HUD_RECT, PALETTE.DARK_SLATE, PALETTE.SHALE);
    const eRatio = run.maxStability > 0 ? Math.max(0, Math.min(1, run.stability / run.maxStability)) : 0;
    const lowE = eRatio < 0.2;
    const eBarColor = lowE
      ? Math.floor(state.timeSec * 8) % 2 === 0
        ? PALETTE.ALERT_CRIMSON
        : PALETTE.VEIN_ORANGE
      : PALETTE.NEON_EMERALD;

    drawBitmapText(ctx, 'ESTABILIDAD', 14, 8, PALETTE.SILVER, 1);
    ctx.fillStyle = PALETTE.ABYSS_BLACK;
    ctx.fillRect(14, 19, 178, 16);
    ctx.fillStyle = PALETTE.BASALT;
    ctx.fillRect(15, 20, 176, 14);
    ctx.fillStyle = eBarColor;
    ctx.fillRect(15, 20, Math.round(176 * eRatio), 14);
    drawBitmapText(
      ctx,
      `${Math.ceil(run.stability)}/${run.maxStability}`,
      103,
      23,
      PALETTE.BONE_WHITE,
      1,
      'center'
    );

    // Estrato actual
    drawBitmapText(ctx, `E${run.stratum}: ${stratumDef.name.toUpperCase()}`, 206, 10, theme.oreMain, 1);
    drawBitmapText(ctx, `MINERAL: ${stratumDef.oreName.toUpperCase()}`, 206, 24, PALETTE.SILVER, 1);

    // Banco
    drawBitmapText(ctx, 'BANCO', 430, 8, PALETTE.SILVER, 1);
    drawBitmapText(ctx, `${formatNumber(state.persistent.credits)} CR`, 430, 22, PALETTE.SOLAR_AMBER, 2);

    this.drawGlobalControls(ctx, state);

    // 2. Cuadrícula 22x14 con shake entero
    const shake = juice.getShakeOffset(state.timeSec);
    const frameRect: Rect = {
      x: BOARD_FRAME_RECT.x + shake.dx,
      y: BOARD_FRAME_RECT.y + shake.dy,
      w: BOARD_FRAME_RECT.w,
      h: BOARD_FRAME_RECT.h,
    };
    this.drawPanel(ctx, frameRect, theme.backdrop, run.gateOpen ? PALETTE.NEON_EMERALD : PALETTE.SHALE);

    const gx = GRID_RECT.x + shake.dx;
    const gy = GRID_RECT.y + shake.dy;

    const animFrame = Math.floor(state.timeSec * 4) % 2;
    let coreDrawn = false;

    for (let row = 0; row < 14; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        const tile = run.tiles[row * GRID_COLS + col];
        const px = gx + col * TILE_SIZE;
        const py = gy + row * TILE_SIZE;

        if (tile.type === 'empty') {
          // Fondo excavado sutil
          if ((col + row) % 2 === 0) {
            ctx.fillStyle = PALETTE.ABYSS_BLACK;
            ctx.fillRect(px + 7, py + 7, 2, 2);
          }
          continue;
        }

        if (tile.type === 'core') {
          if (!coreDrawn && col === 10 && row === 6) {
            coreDrawn = true;
            const pulseFast = run.corePulseTimer < 0.7 ? 1 : animFrame;
            ctx.drawImage(this.sprites.coreFrames[pulseFast], px, py);
            if (run.anchorsAlive > 0) {
              ctx.strokeStyle = PALETTE.GEODE_VIOLET;
              ctx.strokeRect(px - 1, py - 1, 34, 34);
            }
          }
          continue;
        }

        const vis = juice.getTileVisualState(col, row);
        const w = Math.max(10, Math.round(TILE_SIZE * vis.sx));
        const h = Math.max(10, Math.round(TILE_SIZE * vis.sy));
        let ox = Math.round((TILE_SIZE - w) / 2);
        let oy = Math.round((TILE_SIZE - h) / 2);

        // Vibración de Roca Inestable si el cursor está cerca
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
          ctx.fillStyle = PALETTE.BONE_WHITE;
          ctx.fillRect(px + ox, py + oy, w, h);
        } else {
          let sprite: HTMLCanvasElement;
          if (tile.type === 'rock') sprite = this.sprites.rocks[run.stratum];
          else if (tile.type === 'ore') sprite = this.sprites.ores[run.stratum];
          else if (tile.type === 'volatile') sprite = this.sprites.volatileFrames[animFrame];
          else if (tile.type === 'geode') sprite = this.sprites.geode;
          else if (tile.type === 'unstable') sprite = this.sprites.unstableFrames[animFrame];
          else sprite = this.sprites.anchor;

          ctx.drawImage(sprite, px + ox, py + oy, w, h);

          // Grietas de daño
          const dmgRatio = 1 - tile.hp / Math.max(1, tile.maxHp);
          if (dmgRatio > 0.66) ctx.drawImage(this.sprites.cracks[2], px + ox, py + oy, w, h);
          else if (dmgRatio > 0.33) ctx.drawImage(this.sprites.cracks[1], px + ox, py + oy, w, h);
          else if (dmgRatio > 0.05) ctx.drawImage(this.sprites.cracks[0], px + ox, py + oy, w, h);
        }

        // Destello de Punto Dulce
        if (tile.sweetSpot && Math.floor(state.timeSec * 6 + col) % 2 === 0) {
          ctx.fillStyle = PALETTE.SOLAR_AMBER;
          ctx.fillRect(px + 2, py + 2, 3, 1);
          ctx.fillRect(px + 3, py + 1, 1, 3);
        }
      }
    }

    // Cargas sísmicas activas
    for (const c of run.charges) {
      const cx = gx + c.col * TILE_SIZE;
      const cy = gy + c.row * TILE_SIZE;
      ctx.drawImage(this.sprites.charge, cx, cy);
      const blink = Math.floor((1 - c.timer / c.maxTimer) * 8) % 2 === 0;
      if (blink) {
        ctx.strokeStyle = PALETTE.SOLAR_AMBER;
        ctx.strokeRect(cx + 1, cy + 1, 14, 14);
      }
    }

    // Drones Mineros
    for (const d of run.drones) {
      const dx = Math.round(gx + d.x - 8);
      const dy = Math.round(gy + d.y - 8);
      ctx.drawImage(this.sprites.droneFrames[animFrame], dx, dy);
    }

    // Previsualización de área bajo cursor
    if (state.pointerCol !== null && state.pointerRow !== null) {
      const pc = state.pointerCol;
      const pr = state.pointerRow;
      ctx.strokeStyle =
        run.activeTool === 'pickaxe'
          ? PALETTE.SOLAR_AMBER
          : run.activeTool === 'sweeper'
          ? PALETTE.NEON_EMERALD
          : PALETTE.COBALT_CYAN;

      if (run.activeTool === 'pickaxe') {
        ctx.strokeRect(gx + pc * TILE_SIZE, gy + pr * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      } else if (run.activeTool === 'sweeper') {
        ctx.strokeRect(gx + pc * TILE_SIZE, gy + pr * TILE_SIZE, TILE_SIZE, TILE_SIZE);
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
          if (ec >= 0 && ec < GRID_COLS && er >= 0 && er < 14) {
            ctx.strokeRect(gx + ec * TILE_SIZE + 1, gy + er * TILE_SIZE + 1, 14, 14);
          }
        }
      } else {
        const minC = Math.max(0, pc - 1);
        const maxC = Math.min(GRID_COLS - 1, pc + 1);
        const minR = Math.max(0, pr - 1);
        const maxR = Math.min(13, pr + 1);
        ctx.strokeRect(
          gx + minC * TILE_SIZE,
          gy + minR * TILE_SIZE,
          (maxC - minC + 1) * TILE_SIZE,
          (maxR - minR + 1) * TILE_SIZE
        );
      }
    }

    // Partículas y números flotantes
    juice.renderParticlesAndTexts(ctx, (txt, x, y, color) => {
      drawBitmapText(ctx, txt, x, y, color, 1, 'center');
    });

    // 3. Dock Inferior (Herramientas + Drones)
    this.drawPanel(ctx, DOCK_RECT, PALETTE.DARK_SLATE, PALETTE.SHALE);
    const toolOrder: ToolId[] = ['pickaxe', 'sweeper', 'blaster'];
    for (const tid of toolOrder) {
      const r = TOOL_BTN_RECTS[tid];
      const unlocked = isToolUnlocked(tid, state.persistent);
      const selected = run.activeTool === tid;
      const hover = pointInRect(state.pointerX, state.pointerY, r);
      const def = TOOLS[tid];

      this.drawPanel(
        ctx,
        r,
        selected ? PALETTE.BASALT : PALETTE.ABYSS_BLACK,
        selected ? PALETTE.SOLAR_AMBER : hover && unlocked ? PALETTE.BONE_WHITE : PALETTE.SHALE
      );
      if (unlocked) {
        ctx.drawImage(this.sprites.tools[tid], r.x + 4, r.y + 8);
        drawBitmapText(ctx, `[${def.key}]`, r.x + 24, r.y + 6, PALETTE.SOLAR_AMBER, 1);
        drawBitmapText(ctx, def.shortName, r.x + 24, r.y + 18, PALETTE.BONE_WHITE, 1);
      } else {
        drawBitmapText(ctx, `[${def.key}]`, r.x + 8, r.y + 6, PALETTE.SHALE, 1);
        drawBitmapText(ctx, 'BLOQ.', r.x + 8, r.y + 18, PALETTE.SHALE, 1);
      }
    }

    // Estado de Drones
    const dStats = droneStats(state.persistent);
    drawBitmapText(ctx, 'DRONES', 298, 314, PALETTE.SILVER, 1);
    drawBitmapText(
      ctx,
      dStats.count > 0 ? `${dStats.count} ACT.` : '0/3',
      298,
      328,
      dStats.count > 0 ? PALETTE.COBALT_CYAN : PALETTE.SHALE,
      1
    );

    // 4. Panel Táctico Derecho
    this.drawPanel(ctx, SIDE_PANEL_RECT, PALETTE.DARK_SLATE, PALETTE.SHALE);

    // Cuota 35%
    const quotaRatio = run.totalBreakable > 0 ? Math.min(1, run.clearedCount / run.totalBreakable) : 0;
    const quotaPct = Math.round(quotaRatio * 100);
    drawBitmapText(ctx, 'COMPUERTA (35%)', 408, 68, PALETTE.SILVER, 1);
    ctx.fillStyle = PALETTE.ABYSS_BLACK;
    ctx.fillRect(408, 80, 204, 14);
    ctx.fillStyle = run.gateOpen ? PALETTE.NEON_EMERALD : PALETTE.COBALT_CYAN;
    ctx.fillRect(409, 81, Math.round(202 * Math.min(1, quotaRatio / GATE_QUOTA)), 12);
    drawBitmapText(
      ctx,
      run.gateOpen ? `ABIERTA (${quotaPct}%)` : `${quotaPct}% / 35%`,
      510,
      83,
      PALETTE.BONE_WHITE,
      1,
      'center'
    );

    // Bolsa y Multiplicador
    const mult = descentMultiplier(run.descents, state.persistent.upgrades.N04);
    const projected = Math.round(run.bag * mult);
    drawBitmapText(ctx, 'BOTIN EN RIESGO', 408, 108, PALETTE.SILVER, 1);
    drawBitmapText(ctx, `${formatNumber(run.bag)} CR`, 408, 120, PALETTE.SOLAR_AMBER, 2);
    drawBitmapText(
      ctx,
      `MULT DESCENSO: x${mult.toFixed(2)}`,
      408,
      140,
      run.descents > 0 ? PALETTE.VEIN_ORANGE : PALETTE.SILVER,
      1
    );
    drawBitmapText(ctx, `TOTAL SEGURO: ${formatNumber(projected)} CR`, 408, 152, PALETTE.NEON_EMERALD, 1);

    // Efectos / Estado Estrato 4
    if (run.stratum === 4) {
      drawBitmapText(ctx, 'SANTUARIO NUCLEO', 408, 174, PALETTE.CORE_MAGENTA, 1);
      drawBitmapText(
        ctx,
        run.anchorsAlive > 0
          ? `ANCLAJES: ${run.anchorsAlive}/4`
          : `NUCLEO: ${run.coreHp}/${run.coreMaxHp}`,
        408,
        188,
        PALETTE.BONE_WHITE,
        1
      );
      drawBitmapText(
        ctx,
        state.persistent.upgrades.N14 < 1
          ? 'FALTA LLAVE DEL LATIDO'
          : `LATIDO EN ${run.corePulseTimer.toFixed(1)}S`,
        408,
        202,
        state.persistent.upgrades.N14 < 1 ? PALETTE.ALERT_CRIMSON : PALETTE.GEODE_VIOLET,
        1
      );
    } else {
      drawBitmapText(ctx, `PISTA E${run.stratum}:`, 408, 174, PALETTE.COBALT_CYAN, 1);
      drawBitmapText(ctx, stratumDef.clue.slice(0, 32).toUpperCase(), 408, 188, PALETTE.SILVER, 1);
      if (stratumDef.clue.length > 32) {
        drawBitmapText(ctx, stratumDef.clue.slice(32).trim().toUpperCase(), 408, 198, PALETTE.SILVER, 1);
      }
    }

    if (run.frenzyTimer > 0) {
      drawBitmapText(
        ctx,
        `FRENESI x2 (${run.frenzyTimer.toFixed(1)}S)`,
        408,
        222,
        PALETTE.CORE_MAGENTA,
        1
      );
    } else if (run.pickaxeStreak > 0 && run.activeTool === 'pickaxe') {
      drawBitmapText(ctx, `CRITICO PICO: ${run.pickaxeStreak}/4`, 408, 222, PALETTE.SOLAR_AMBER, 1);
    }

    const salvagePct = Math.round(salvageFactor(state.persistent.upgrades.N03) * 100);
    drawBitmapText(ctx, `RESCATE COLAPSO: ${salvagePct}%`, 408, 246, PALETTE.SHALE, 1);

    // Botones EXTRAER [E] y BAJAR [D]
    this.drawButton(ctx, EXTRACT_BTN_RECT, 'EXTRAER BOTIN [E]', {
      bg: PALETTE.DARK_JADE,
      border: PALETTE.NEON_EMERALD,
      textColor: PALETTE.BONE_WHITE,
      subLabel: `+${formatNumber(projected)} CR SEGUROS`,
      hovered: pointInRect(state.pointerX, state.pointerY, EXTRACT_BTN_RECT),
    });

    const canDescend = run.gateOpen && run.stratum < 4;
    this.drawButton(
      ctx,
      DESCEND_BTN_RECT,
      run.stratum === 4 ? 'ESTRATOS MAX' : 'BAJAR ESTRATO [D]',
      {
        bg: canDescend ? PALETTE.DEEP_WINE : PALETTE.DARK_SLATE,
        border: canDescend ? PALETTE.VEIN_ORANGE : PALETTE.BASALT,
        textColor: canDescend ? PALETTE.SOLAR_AMBER : PALETTE.SHALE,
        subLabel:
          run.stratum === 4
            ? 'FRACTURA EL NUCLEO'
            : canDescend
            ? `SIGUIENTE: E${run.stratum + 1} (RIESGO)`
            : 'DESPEJA 35% PARA ABRIR',
        disabled: !canDescend,
        hovered: canDescend && pointInRect(state.pointerX, state.pointerY, DESCEND_BTN_RECT),
      }
    );
  }

  private renderWorkshop(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
    const p = state.persistent;

    // HUD Superior
    this.drawPanel(ctx, HUD_RECT, PALETTE.DARK_SLATE, PALETTE.SHALE);
    drawBitmapText(ctx, 'TALLER DE MEJORAS', 14, 14, PALETTE.COBALT_CYAN, 2);
    drawBitmapText(ctx, `BANCO: ${formatNumber(p.credits)} CR`, 330, 14, PALETTE.SOLAR_AMBER, 2);
    this.drawGlobalControls(ctx, state);

    // Panel izquierdo: Árbol de 14 Nodos
    this.drawPanel(ctx, TREE_PANEL_RECT, PALETTE.DARK_SLATE, PALETTE.SHALE);

    // Líneas ortogonales de dependencias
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
        ctx.strokeStyle = unlocked ? PALETTE.NEON_EMERALD : PALETTE.BASALT;
        ctx.lineWidth = 1;
        ctx.beginPath();
        const midY = Math.floor((py + cy) / 2);
        ctx.moveTo(px, py);
        ctx.lineTo(px, midY);
        ctx.lineTo(cx, midY);
        ctx.lineTo(cx, cy);
        ctx.stroke();
      }
    }

    // Nodos
    for (const id of NODE_IDS) {
      const def = UPGRADE_NODES[id];
      const r = NODE_POSITIONS[id];
      const level = p.upgrades[id];
      const maxed = level >= def.maxLevel;
      const unlocked = isNodeUnlocked(id, p);
      const affordable = canBuyNode(id, p);
      const selected = state.selectedNode === id;

      let border: string = PALETTE.SHALE;
      let bg: string = PALETTE.ABYSS_BLACK;
      if (maxed) {
        bg = PALETTE.DARK_JADE;
        border = PALETTE.NEON_EMERALD;
      } else if (affordable) {
        bg = PALETTE.BASALT;
        border = PALETTE.SOLAR_AMBER;
      } else if (unlocked) {
        bg = PALETTE.BASALT;
        border = PALETTE.COBALT_CYAN;
      }
      if (selected) {
        border = PALETTE.BONE_WHITE;
      }

      this.drawPanel(ctx, r, bg, border);
      drawBitmapText(
        ctx,
        def.shortName,
        r.x + r.w / 2,
        r.y + 5,
        unlocked ? PALETTE.BONE_WHITE : PALETTE.SHALE,
        1,
        'center'
      );

      // Pips de nivel o coste
      if (maxed) {
        drawBitmapText(ctx, 'MAX', r.x + r.w / 2, r.y + 18, PALETTE.NEON_EMERALD, 1, 'center');
      } else {
        const cost = getNodeCost(id, level);
        drawBitmapText(
          ctx,
          `${level}/${def.maxLevel} ${formatNumber(cost)}`,
          r.x + r.w / 2,
          r.y + 18,
          affordable ? PALETTE.SOLAR_AMBER : unlocked ? PALETTE.SILVER : PALETTE.SHALE,
          1,
          'center'
        );
      }
    }

    // Sellos de estrato en la parte inferior del panel árbol
    drawBitmapText(ctx, 'BONOS DE ESTRATO:', 26, 308, PALETTE.SILVER, 1);
    for (const s of [1, 2, 3, 4] as const) {
      const bx = 26 + (s - 1) * 94;
      const done = p.strataCompleted[s];
      this.drawPanel(
        ctx,
        { x: bx, y: 320, w: 90, h: 22 },
        done ? PALETTE.DARK_JADE : PALETTE.ABYSS_BLACK,
        done ? PALETTE.NEON_EMERALD : PALETTE.BASALT
      );
      drawBitmapText(
        ctx,
        done ? `E${s} SELLADO` : `E${s} PEND.`,
        bx + 45,
        327,
        done ? PALETTE.BONE_WHITE : PALETTE.SHALE,
        1,
        'center'
      );
    }

    // Panel derecho: Inspector + Selector Estrato + Lanzar
    this.drawPanel(ctx, INSPECTOR_PANEL_RECT, PALETTE.DARK_SLATE, PALETTE.SHALE);

    const node = UPGRADE_NODES[state.selectedNode];
    const lvl = p.upgrades[state.selectedNode];
    const maxed = lvl >= node.maxLevel;
    const unlocked = isNodeUnlocked(state.selectedNode, p);
    const affordable = canBuyNode(state.selectedNode, p);
    const cost = getNodeCost(state.selectedNode, lvl);

    drawBitmapText(ctx, `${node.id}: ${node.name.toUpperCase()}`, 426, 62, PALETTE.SOLAR_AMBER, 1);
    drawBitmapText(ctx, `NIVEL ${lvl} / ${node.maxLevel}`, 426, 76, PALETTE.COBALT_CYAN, 1);

    // Descripción en 2 líneas
    const words = node.description.toUpperCase().split(' ');
    let line1 = '';
    let line2 = '';
    for (const w of words) {
      if ((line1 + ' ' + w).trim().length <= 31) line1 = (line1 + ' ' + w).trim();
      else line2 = (line2 + ' ' + w).trim();
    }
    drawBitmapText(ctx, line1, 426, 94, PALETTE.BONE_WHITE, 1);
    if (line2) drawBitmapText(ctx, line2, 426, 106, PALETTE.BONE_WHITE, 1);

    if (!unlocked) {
      const reqText = node.requires.map((r) => `${r.nodeId} Nv${r.level}`).join('+');
      drawBitmapText(
        ctx,
        `REQ: ${node.requiresStratum4 ? 'E4+' : ''}${reqText}`,
        426,
        126,
        PALETTE.ALERT_CRIMSON,
        1
      );
    } else if (p.lastRunSummary) {
      const last = p.lastRunSummary;
      const tag =
        last.outcome === 'collapse'
          ? 'COLAPSO'
          : last.outcome === 'victory'
          ? 'VICTORIA!'
          : 'EXTRACCION';
      drawBitmapText(
        ctx,
        `ULTIMA: ${tag} +${formatNumber(last.creditsEarned)} CR`,
        426,
        126,
        last.outcome === 'collapse' ? PALETTE.ALERT_CRIMSON : PALETTE.NEON_EMERALD,
        1
      );
    }

    drawBitmapText(
      ctx,
      `BONO: ${STRATA[p.selectedStartStratum].bonusLabel.toUpperCase()}`,
      426,
      144,
      PALETTE.SILVER,
      1
    );

    this.drawButton(
      ctx,
      BUY_NODE_BTN_RECT,
      maxed ? 'MEJORA AL MAXIMO' : !unlocked ? 'BLOQUEADO' : `MEJORAR (${formatNumber(cost)} CR)`,
      {
        bg: affordable ? PALETTE.DARK_JADE : PALETTE.BASALT,
        border: affordable ? PALETTE.NEON_EMERALD : PALETTE.SHALE,
        textColor: affordable ? PALETTE.BONE_WHITE : PALETTE.SILVER,
        disabled: !affordable,
        hovered: affordable && pointInRect(state.pointerX, state.pointerY, BUY_NODE_BTN_RECT),
      }
    );

    // Selector de estrato inicial
    drawBitmapText(ctx, 'ESTRATO INICIAL:', 426, 208, PALETTE.SILVER, 1);
    for (const s of [1, 2, 3, 4] as const) {
      const sr = STRATUM_SELECT_RECTS[s];
      const open = s <= p.maxStratumUnlocked;
      const active = p.selectedStartStratum === s;
      this.drawButton(ctx, sr, `E${s}`, {
        bg: active ? PALETTE.DEEP_BLUE : PALETTE.BASALT,
        border: active ? PALETTE.COBALT_CYAN : PALETTE.SHALE,
        textColor: open ? PALETTE.BONE_WHITE : PALETTE.SHALE,
        disabled: !open,
        hovered: open && pointInRect(state.pointerX, state.pointerY, sr),
      });
    }

    drawBitmapText(
      ctx,
      STRATA[p.selectedStartStratum].name.toUpperCase(),
      426,
      252,
      STRATUM_THEMES[p.selectedStartStratum].oreMain,
      1
    );

    this.drawButton(ctx, START_RUN_BTN_RECT, `EXCAVAR E${p.selectedStartStratum} [ENTER]`, {
      bg: PALETTE.DARK_JADE,
      border: PALETTE.NEON_EMERALD,
      textColor: PALETTE.BONE_WHITE,
      hovered: pointInRect(state.pointerX, state.pointerY, START_RUN_BTN_RECT),
    });

    // Botones utilitarios inferiores
    this.drawButton(
      ctx,
      OVERDRIVE_BTN_RECT,
      p.coreDefeated ? (p.overdriveEnabled ? 'SOBREC. ON' : 'SOBREC. OFF') : 'FINAL PEND.',
      {
        bg: p.overdriveEnabled ? PALETTE.DEEP_WINE : PALETTE.BASALT,
        border: p.overdriveEnabled ? PALETTE.CORE_MAGENTA : PALETTE.SHALE,
        textColor: p.coreDefeated ? PALETTE.BONE_WHITE : PALETTE.SHALE,
        disabled: !p.coreDefeated,
        hovered: p.coreDefeated && pointInRect(state.pointerX, state.pointerY, OVERDRIVE_BTN_RECT),
      }
    );

    this.drawButton(ctx, EXPORT_BTN_RECT, 'EXP', {
      bg: PALETTE.BASALT,
      border: PALETTE.SILVER,
      textColor: PALETTE.BONE_WHITE,
      hovered: pointInRect(state.pointerX, state.pointerY, EXPORT_BTN_RECT),
    });

    this.drawButton(ctx, RESET_BTN_RECT, state.resetArmed ? 'OK?' : 'DEL', {
      bg: state.resetArmed ? PALETTE.DEEP_WINE : PALETTE.BASALT,
      border: state.resetArmed ? PALETTE.ALERT_CRIMSON : PALETTE.SHALE,
      textColor: PALETTE.BONE_WHITE,
      hovered: pointInRect(state.pointerX, state.pointerY, RESET_BTN_RECT),
    });
  }

  private renderVictory(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
    const p = state.persistent;
    // Fondo estelar con haz ascendente del monolito
    ctx.fillStyle = PALETTE.ABYSS_BLACK;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Haz turquesa y magenta central
    const beamPulse = Math.floor(state.timeSec * 6) % 2;
    ctx.fillStyle = PALETTE.DARK_JADE;
    ctx.fillRect(306, 0, 28, 170);
    ctx.fillStyle = PALETTE.COBALT_CYAN;
    ctx.fillRect(314, 0, 12, 170);
    ctx.fillStyle = beamPulse === 0 ? PALETTE.CORE_MAGENTA : PALETTE.BONE_WHITE;
    ctx.fillRect(318, 0, 4, 170);

    // Monolito ascendiendo
    const bob = Math.round(Math.sin(state.timeSec * 2.5) * 4);
    ctx.drawImage(this.sprites.coreFrames[beamPulse], 304, 44 + bob);

    this.drawPanel(ctx, { x: 88, y: 92, w: 464, h: 188 }, PALETTE.DARK_SLATE, PALETTE.CORE_MAGENTA, PALETTE.BONE_WHITE);
    drawBitmapText(ctx, 'EL NUCLEO CERO HA DESPERTADO', 320, 108, PALETTE.SOLAR_AMBER, 2, 'center');
    drawBitmapText(ctx, 'NO ERA MINERAL: ERA UNA CAPSULA-SEMILLA ESTELAR.', 320, 134, PALETTE.BONE_WHITE, 1, 'center');
    drawBitmapText(ctx, 'SU LATIDO ELEVA UN FARO DE ENERGIA SOBRE EL ABISMO.', 320, 148, PALETTE.COBALT_CYAN, 1, 'center');

    // Estadísticas finales
    this.drawPanel(ctx, { x: 120, y: 170, w: 400, h: 94 }, PALETTE.ABYSS_BLACK, PALETTE.SHALE);
    drawBitmapText(ctx, `TIEMPO TOTAL: ${formatDuration(p.stats.playTimeSec)}`, 140, 184, PALETTE.BONE_WHITE, 1);
    drawBitmapText(ctx, `JORNADAS COMPLETADAS: ${p.stats.runsCompleted}`, 140, 202, PALETTE.BONE_WHITE, 1);
    drawBitmapText(ctx, `BLOQUES EXCAVADOS: ${p.stats.totalBlocksBroken}`, 140, 220, PALETTE.NEON_EMERALD, 1);
    drawBitmapText(ctx, `MAYOR CADENA EXPLOSIVA: x${p.stats.maxChain}`, 140, 238, PALETTE.VEIN_ORANGE, 1);
    drawBitmapText(ctx, `CREDITOS TOTALES: ${formatNumber(p.stats.totalCreditsEarned)}`, 360, 184, PALETTE.SOLAR_AMBER, 1);

    this.drawButton(ctx, VICTORY_OVERDRIVE_BTN_RECT, 'MODO SOBRECARGA (x2)', {
      bg: PALETTE.DEEP_WINE,
      border: PALETTE.CORE_MAGENTA,
      textColor: PALETTE.BONE_WHITE,
      hovered: pointInRect(state.pointerX, state.pointerY, VICTORY_OVERDRIVE_BTN_RECT),
    });

    this.drawButton(ctx, VICTORY_CONTINUE_BTN_RECT, 'VOLVER AL TALLER', {
      bg: PALETTE.DARK_JADE,
      border: PALETTE.NEON_EMERALD,
      textColor: PALETTE.BONE_WHITE,
      hovered: pointInRect(state.pointerX, state.pointerY, VICTORY_CONTINUE_BTN_RECT),
    });

    this.drawGlobalControls(ctx, state);
  }
}
