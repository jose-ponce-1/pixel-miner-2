import type { StratumId } from '../sim/types';

export const PALETTE = {
  ABYSS_BLACK: '#0d0b16',   // 01 Fondo exterior, contornos y sombra profunda
  DARK_SLATE: '#1b182e',    // 02 Fondo paneles HUD y vacío
  BASALT: '#2f2a47',        // 03 Roca base E1-2 y bordes secundarios
  SHALE: '#524b70',         // 04 Relieve roca, marcos botones y texto secundario
  SILVER: '#8682a6',        // 05 Brillos roca, cuadrícula y etiquetas
  BONE_WHITE: '#e8e4f0',    // 06 Texto principal, hitflash y daño normal
  SOLAR_AMBER: '#ffbe2e',   // 07 Cobre Solar (E1), créditos, críticos y Punto Dulce
  VEIN_ORANGE: '#f26b21',   // 08 Vetas explosivas, chispas y alertas descenso
  ALERT_CRIMSON: '#e62e4d', // 09 Pirita Carmesí (E3), Inestable y peligro
  DEEP_WINE: '#7d1b49',     // 10 Sombra Inestable y fondo Falla Carmesí
  NEON_EMERALD: '#2ee68a',  // 11 Barra Estabilidad sana, Extraer y Bolsa de Aire
  DARK_JADE: '#148f6e',     // 12 Sombra Estabilidad y circuito Drones
  COBALT_CYAN: '#29c5ff',   // 13 Cobalto Vivo (E2), Drones y Lanzacargas
  DEEP_BLUE: '#265cd6',     // 14 Sombra Cobalto y fondo Grutas de Cobalto
  GEODE_VIOLET: '#c94dff',  // 15 Geodas, Aethelita (E4) y Anclajes Rúnicos
  CORE_MAGENTA: '#ff7ad9',  // 16 Latido Núcleo Cero, reflejos Aethelita y clímax
} as const;

export const ALL_PALETTE_COLORS: readonly string[] = Object.values(PALETTE);

export const STRATUM_THEMES: Record<
  StratumId,
  {
    rockMain: string;
    rockShade: string;
    rockLight: string;
    oreMain: string;
    oreLight: string;
    oreShade: string;
    backdrop: string;
  }
> = {
  1: {
    rockMain: PALETTE.BASALT,
    rockShade: PALETTE.DARK_SLATE,
    rockLight: PALETTE.SHALE,
    oreMain: PALETTE.SOLAR_AMBER,
    oreLight: PALETTE.BONE_WHITE,
    oreShade: PALETTE.VEIN_ORANGE,
    backdrop: PALETTE.DARK_SLATE,
  },
  2: {
    rockMain: PALETTE.BASALT,
    rockShade: PALETTE.DEEP_BLUE,
    rockLight: PALETTE.SHALE,
    oreMain: PALETTE.COBALT_CYAN,
    oreLight: PALETTE.BONE_WHITE,
    oreShade: PALETTE.DEEP_BLUE,
    backdrop: PALETTE.DARK_SLATE,
  },
  3: {
    rockMain: PALETTE.DEEP_WINE,
    rockShade: PALETTE.ABYSS_BLACK,
    rockLight: PALETTE.SHALE,
    oreMain: PALETTE.ALERT_CRIMSON,
    oreLight: PALETTE.SOLAR_AMBER,
    oreShade: PALETTE.DEEP_WINE,
    backdrop: PALETTE.DARK_SLATE,
  },
  4: {
    rockMain: PALETTE.BASALT,
    rockShade: PALETTE.ABYSS_BLACK,
    rockLight: PALETTE.SILVER,
    oreMain: PALETTE.GEODE_VIOLET,
    oreLight: PALETTE.CORE_MAGENTA,
    oreShade: PALETTE.DEEP_BLUE,
    backdrop: PALETTE.ABYSS_BLACK,
  },
};
