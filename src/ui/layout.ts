import type { NodeId, StratumId, SubLevel, ToolId } from '../sim/types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GridLayout {
  x: number;
  y: number;
  w: number;
  h: number;
  tileSize: number;
  cols: number;
  rows: number;
}

// Distribución en 800x450 con amplia zona de tablero y paneles legibles
export const HUD_RECT: Rect = { x: 0, y: 0, w: 800, h: 44 };
export const BOARD_FRAME_RECT: Rect = { x: 14, y: 52, w: 480, h: 330 };
export const BOARD_INNER_RECT: Rect = { x: 22, y: 60, w: 464, h: 314 };
export const DOCK_RECT: Rect = { x: 14, y: 390, w: 480, h: 50 };
export const SIDE_PANEL_RECT: Rect = { x: 504, y: 52, w: 282, h: 388 };

// Botones globales en HUD superior
export const MUSIC_BTN_RECT: Rect = { x: 692, y: 10, w: 28, h: 24 };
export const MUTE_BTN_RECT: Rect = { x: 726, y: 10, w: 28, h: 24 };
export const FULLSCREEN_BTN_RECT: Rect = { x: 760, y: 10, w: 28, h: 24 };

// Ranuras de herramientas, auto-excavación y estado de drones en Dock inferior
export const TOOL_BTN_RECTS: Record<ToolId, Rect> = {
  pickaxe: { x: 22, y: 396, w: 96, h: 38 },
  sweeper: { x: 123, y: 396, w: 108, h: 38 },
  blaster: { x: 236, y: 396, w: 104, h: 38 },
};
export const AUTO_MINE_BTN_RECT: Rect = { x: 345, y: 396, w: 72, h: 38 };
export const DRONE_STATUS_RECT: Rect = { x: 422, y: 396, w: 64, h: 38 };

// Botones del panel derecho durante excavación
export const EXTRACT_BTN_RECT: Rect = { x: 516, y: 334, w: 258, h: 46 };
export const DESCEND_BTN_RECT: Rect = { x: 516, y: 386, w: 258, h: 46 };

// Modal de pausa en excavación
export const PAUSE_MODAL_RECT: Rect = { x: 240, y: 112, w: 320, h: 226 };
export const PAUSE_MUSIC_DEC_RECT: Rect = { x: 382, y: 168, w: 26, h: 22 };
export const PAUSE_MUSIC_INC_RECT: Rect = { x: 502, y: 168, w: 26, h: 22 };
export const PAUSE_SFX_DEC_RECT: Rect = { x: 382, y: 196, w: 26, h: 22 };
export const PAUSE_SFX_INC_RECT: Rect = { x: 502, y: 196, w: 26, h: 22 };
export const PAUSE_RESUME_BTN_RECT: Rect = { x: 278, y: 234, w: 244, h: 38 };
export const PAUSE_EXTRACT_BTN_RECT: Rect = { x: 278, y: 280, w: 244, h: 38 };

// Tarjeta resumen rápida tras extracción o colapso
export const SUMMARY_MODAL_RECT: Rect = { x: 204, y: 84, w: 392, h: 282 };
export const SUMMARY_CLOSE_BTN_RECT: Rect = { x: 292, y: 312, w: 216, h: 38 };

export function getTitlePlayBtnRect(hasSave: boolean): Rect {
  return hasSave ? TITLE_PLAY_BTN_RECT : { x: 280, y: 318, w: 240, h: 42 };
}

// Pantalla de título
export const TITLE_PLAY_BTN_RECT: Rect = { x: 280, y: 300, w: 240, h: 42 };
export const TITLE_NEW_BTN_RECT: Rect = { x: 314, y: 352, w: 172, h: 28 };

// Taller / Árbol de 14 Nodos
export const TREE_PANEL_RECT: Rect = { x: 14, y: 52, w: 488, h: 388 };
export const INSPECTOR_PANEL_RECT: Rect = { x: 510, y: 52, w: 276, h: 388 };

export const NODE_POSITIONS: Record<NodeId, Rect> = {
  N01: { x: 201, y: 60, w: 108, h: 38 },
  N15: { x: 56, y: 60, w: 112, h: 38 },
  // Columna 1: Estabilidad
  N02: { x: 24, y: 130, w: 108, h: 38 },
  N03: { x: 24, y: 184, w: 108, h: 38 },
  N04: { x: 24, y: 238, w: 108, h: 38 },
  // Columna 2: Herramientas
  N05: { x: 142, y: 130, w: 108, h: 38 },
  N06: { x: 142, y: 184, w: 108, h: 38 },
  N07: { x: 142, y: 238, w: 108, h: 38 },
  N08: { x: 142, y: 292, w: 108, h: 38 },
  // Columna 3: Drones
  N09: { x: 260, y: 130, w: 108, h: 38 },
  N10: { x: 260, y: 184, w: 108, h: 38 },
  N11: { x: 260, y: 238, w: 108, h: 38 },
  // Columna 4: Riqueza y Llave
  N12: { x: 378, y: 130, w: 108, h: 38 },
  N13: { x: 378, y: 184, w: 108, h: 38 },
  N14: { x: 310, y: 292, w: 176, h: 38 },
};

export const BUY_NODE_BTN_RECT: Rect = { x: 522, y: 214, w: 252, h: 34 };

export const STRATUM_SEAL_RECTS: Record<StratumId, Rect> = {
  1: { x: 24, y: 358, w: 88, h: 28 },
  2: { x: 117, y: 358, w: 88, h: 28 },
  3: { x: 210, y: 358, w: 88, h: 28 },
  4: { x: 303, y: 358, w: 88, h: 28 },
  5: { x: 396, y: 358, w: 88, h: 28 },
};

export const EXPANSION_TIER_RECTS: Record<1 | 2 | 3 | 4, Rect> = {
  1: { x: 32, y: 400, w: 48, h: 20 },
  2: { x: 86, y: 400, w: 48, h: 20 },
  3: { x: 140, y: 400, w: 48, h: 20 },
  4: { x: 194, y: 400, w: 48, h: 20 },
};

export const STRATUM_SELECT_RECTS: Record<StratumId, Rect> = {
  1: { x: 522, y: 274, w: 47, h: 26 },
  2: { x: 573, y: 274, w: 47, h: 26 },
  3: { x: 624, y: 274, w: 47, h: 26 },
  4: { x: 675, y: 274, w: 47, h: 26 },
  5: { x: 726, y: 274, w: 48, h: 26 },
};

export const SUBLEVEL_SELECT_RECTS: Record<SubLevel, Rect> = {
  1: { x: 522, y: 304, w: 81, h: 22 },
  2: { x: 607, y: 304, w: 81, h: 22 },
  3: { x: 692, y: 304, w: 82, h: 22 },
};

export const START_RUN_BTN_RECT: Rect = { x: 522, y: 348, w: 252, h: 40 };
export const OVERDRIVE_BTN_RECT: Rect = { x: 522, y: 396, w: 112, h: 28 };
export const EXPORT_BTN_RECT: Rect = { x: 638, y: 396, w: 42, h: 28 };
export const IMPORT_BTN_RECT: Rect = { x: 684, y: 396, w: 42, h: 28 };
export const RESET_BTN_RECT: Rect = { x: 730, y: 396, w: 44, h: 28 };

// Pantalla final
export const VICTORY_OVERDRIVE_BTN_RECT: Rect = { x: 184, y: 374, w: 204, h: 40 };
export const VICTORY_CONTINUE_BTN_RECT: Rect = { x: 412, y: 374, w: 204, h: 40 };

export function computeGridLayout(cols: number, rows: number): GridLayout {
  const safeCols = Math.max(1, cols);
  const safeRows = Math.max(1, rows);
  const tileSize = Math.max(
    12,
    Math.floor(Math.min(BOARD_INNER_RECT.w / safeCols, BOARD_INNER_RECT.h / safeRows))
  );
  const w = safeCols * tileSize;
  const h = safeRows * tileSize;
  const x = BOARD_INNER_RECT.x + Math.floor((BOARD_INNER_RECT.w - w) / 2);
  const y = BOARD_INNER_RECT.y + Math.floor((BOARD_INNER_RECT.h - h) / 2);
  return { x, y, w, h, tileSize, cols: safeCols, rows: safeRows };
}

export function pointInRect(x: number, y: number, rect: Rect): boolean {
  return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

export function pixelToTile(
  x: number,
  y: number,
  cols: number,
  rows: number
): { col: number; row: number } | null {
  const layout = computeGridLayout(cols, rows);
  if (!pointInRect(x, y, layout)) return null;
  const col = Math.floor((x - layout.x) / layout.tileSize);
  const row = Math.floor((y - layout.y) / layout.tileSize);
  if (col < 0 || col >= cols || row < 0 || row >= rows) return null;
  return { col, row };
}
