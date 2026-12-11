import { GRID_COLS, GRID_ROWS } from '../sim/catalog';
import type { NodeId, StratumId, ToolId } from '../sim/types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const TILE_SIZE = 16;

// Distribución exacta en 640x360 según GDD §4.2
export const HUD_RECT: Rect = { x: 0, y: 0, w: 640, h: 44 };
export const BOARD_FRAME_RECT: Rect = { x: 16, y: 56, w: 368, h: 240 };
export const GRID_RECT: Rect = {
  x: 24,
  y: 64,
  w: GRID_COLS * TILE_SIZE, // 352
  h: GRID_ROWS * TILE_SIZE, // 224
};
export const DOCK_RECT: Rect = { x: 16, y: 306, w: 368, h: 44 };
export const SIDE_PANEL_RECT: Rect = { x: 396, y: 56, w: 228, h: 294 };

// Botones globales en HUD superior
export const MUTE_BTN_RECT: Rect = { x: 584, y: 12, w: 22, h: 20 };
export const FULLSCREEN_BTN_RECT: Rect = { x: 610, y: 12, w: 22, h: 20 };

// Ranuras de herramientas en Dock inferior
export const TOOL_BTN_RECTS: Record<ToolId, Rect> = {
  pickaxe: { x: 24, y: 312, w: 84, h: 32 },
  sweeper: { x: 114, y: 312, w: 84, h: 32 },
  blaster: { x: 204, y: 312, w: 84, h: 32 },
};

// Botones del panel derecho durante excavación
export const EXTRACT_BTN_RECT: Rect = { x: 408, y: 266, w: 204, h: 34 };
export const DESCEND_BTN_RECT: Rect = { x: 408, y: 306, w: 204, h: 34 };

// Pantalla de título
export const TITLE_PLAY_BTN_RECT: Rect = { x: 230, y: 214, w: 180, h: 36 };
export const TITLE_NEW_BTN_RECT: Rect = { x: 248, y: 258, w: 144, h: 24 };

// Taller / Árbol de 14 Nodos
export const TREE_PANEL_RECT: Rect = { x: 16, y: 52, w: 392, h: 298 };
export const INSPECTOR_PANEL_RECT: Rect = { x: 416, y: 52, w: 208, h: 298 };

export const NODE_POSITIONS: Record<NodeId, { x: number; y: number; w: number; h: number }> = {
  N01: { x: 172, y: 60, w: 80, h: 32 },
  // Columna 1: Estabilidad
  N02: { x: 24, y: 112, w: 84, h: 32 },
  N03: { x: 24, y: 162, w: 84, h: 32 },
  N04: { x: 24, y: 212, w: 84, h: 32 },
  // Columna 2: Herramientas
  N05: { x: 120, y: 112, w: 84, h: 32 },
  N06: { x: 120, y: 162, w: 84, h: 32 },
  N07: { x: 120, y: 212, w: 84, h: 32 },
  N08: { x: 120, y: 262, w: 84, h: 32 },
  // Columna 3: Drones
  N09: { x: 216, y: 112, w: 84, h: 32 },
  N10: { x: 216, y: 162, w: 84, h: 32 },
  N11: { x: 216, y: 212, w: 84, h: 32 },
  // Columna 4: Riqueza y Llave
  N12: { x: 312, y: 112, w: 84, h: 32 },
  N13: { x: 312, y: 162, w: 84, h: 32 },
  N14: { x: 264, y: 262, w: 132, h: 36 },
};

export const BUY_NODE_BTN_RECT: Rect = { x: 426, y: 168, w: 188, h: 28 };

export const STRATUM_SELECT_RECTS: Record<StratumId, Rect> = {
  1: { x: 426, y: 222, w: 44, h: 22 },
  2: { x: 474, y: 222, w: 44, h: 22 },
  3: { x: 522, y: 222, w: 44, h: 22 },
  4: { x: 570, y: 222, w: 44, h: 22 },
};

export const START_RUN_BTN_RECT: Rect = { x: 426, y: 282, w: 188, h: 34 };
export const OVERDRIVE_BTN_RECT: Rect = { x: 426, y: 322, w: 100, h: 20 };
export const EXPORT_BTN_RECT: Rect = { x: 530, y: 322, w: 40, h: 20 };
export const RESET_BTN_RECT: Rect = { x: 574, y: 322, w: 40, h: 20 };

// Pantalla final
export const VICTORY_OVERDRIVE_BTN_RECT: Rect = { x: 148, y: 294, w: 164, h: 32 };
export const VICTORY_CONTINUE_BTN_RECT: Rect = { x: 328, y: 294, w: 164, h: 32 };

export function pointInRect(x: number, y: number, rect: Rect): boolean {
  return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

export function pixelToTile(x: number, y: number): { col: number; row: number } | null {
  if (!pointInRect(x, y, GRID_RECT)) return null;
  const col = Math.floor((x - GRID_RECT.x) / TILE_SIZE);
  const row = Math.floor((y - GRID_RECT.y) / TILE_SIZE);
  if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return null;
  return { col, row };
}
