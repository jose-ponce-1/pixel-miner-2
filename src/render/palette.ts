import type { StratumId } from '../sim/types';

export const PALETTE = {
  // Interfaz crema de alto contraste
  STAGE_BG: '#d6b382',
  PANEL_SHADOW: '#9e7a4f',
  PANEL_BG: '#fffaf0',
  PANEL_INNER: '#ebd2aa',
  PANEL_RAISED: '#ffffff',
  BAR_TROUGH: '#594030',
  BORDER_MUTED: '#9c7852',
  BORDER_STRONG: '#47281a',
  SHADOW_INK: '#24120c',
  TEXT_DARK: '#1c0e09',
  TEXT_MUTED: '#593b2a',
  TEXT_LIGHT: '#ffffff',

  // Acentos saturados, profundos y luminosos
  GOLD_BRIGHT: '#ffdf38',
  GOLD_MID: '#eb8600',
  GOLD_DEEP: '#9c4800',

  EMERALD_BRIGHT: '#38f091',
  EMERALD_MID: '#0e9e56',
  EMERALD_DEEP: '#065c32',

  CYAN_BRIGHT: '#4ef2ff',
  CYAN_MID: '#0082c8',
  CYAN_DEEP: '#044c78',

  CORAL_BRIGHT: '#ff4d70',
  CORAL_MID: '#d62047',
  CORAL_DEEP: '#8c0f2c',

  AMBER_FLAME: '#f56a14',

  AMETHYST_BRIGHT: '#d966ff',
  AMETHYST_MID: '#7e22cc',
  AMETHYST_DEEP: '#4f0e8a',

  CORE_ROSE: '#f24bb2',
  LIME_SPARK: '#a6f536',
} as const;

export const SPARKLE_RAINBOW: readonly string[] = [
  PALETTE.GOLD_BRIGHT,
  PALETTE.CORAL_BRIGHT,
  PALETTE.CYAN_BRIGHT,
  PALETTE.EMERALD_BRIGHT,
  PALETTE.AMETHYST_BRIGHT,
  PALETTE.CORE_ROSE,
  PALETTE.LIME_SPARK,
];

export const ALL_PALETTE_COLORS: readonly string[] = Object.values(PALETTE);

export interface StratumTheme {
  rockMain: string;
  rockShade: string;
  rockLight: string;
  rockSpeck: string;
  oreMain: string;
  oreLight: string;
  oreShade: string;
  oreInk: string;
  backdrop: string;
  backdropDot: string;
  frameAccent: string;
}

export const STRATUM_THEMES: Record<StratumId, StratumTheme> = {
  1: {
    rockMain: '#cf7a46',
    rockShade: '#994f29',
    rockLight: '#f0a86e',
    rockSpeck: '#70361c',
    oreMain: '#ffe44d',
    oreLight: PALETTE.TEXT_LIGHT,
    oreShade: '#ff9f1c',
    oreInk: PALETTE.GOLD_DEEP,
    backdrop: '#633c34',
    backdropDot: '#7d4d43',
    frameAccent: PALETTE.GOLD_MID,
  },
  2: {
    rockMain: '#3c94d1',
    rockShade: '#246299',
    rockLight: '#6ec5ff',
    rockSpeck: '#19446e',
    oreMain: '#4ef2ff',
    oreLight: PALETTE.TEXT_LIGHT,
    oreShade: '#00a8e8',
    oreInk: PALETTE.CYAN_DEEP,
    backdrop: '#234f7a',
    backdropDot: '#2f689e',
    frameAccent: PALETTE.CYAN_MID,
  },
  3: {
    rockMain: '#2e9e6f',
    rockShade: '#1b6949',
    rockLight: '#58cf99',
    rockSpeck: '#114530',
    oreMain: '#8cff5e',
    oreLight: PALETTE.TEXT_LIGHT,
    oreShade: '#18b86b',
    oreInk: PALETTE.EMERALD_DEEP,
    backdrop: '#1b4d3e',
    backdropDot: '#266b56',
    frameAccent: PALETTE.EMERALD_MID,
  },
  4: {
    rockMain: '#c44772',
    rockShade: '#87274e',
    rockLight: '#f2749e',
    rockSpeck: '#5e1938',
    oreMain: '#ff4d70',
    oreLight: PALETTE.TEXT_LIGHT,
    oreShade: '#ffc233',
    oreInk: PALETTE.CORAL_DEEP,
    backdrop: '#5c2648',
    backdropDot: '#78335e',
    frameAccent: PALETTE.CORAL_MID,
  },
  5: {
    rockMain: '#7c54db',
    rockShade: '#5232a3',
    rockLight: '#ab85ff',
    rockSpeck: '#371f75',
    oreMain: '#f279ff',
    oreLight: PALETTE.TEXT_LIGHT,
    oreShade: '#4ef2ff',
    oreInk: PALETTE.AMETHYST_DEEP,
    backdrop: '#372770',
    backdropDot: '#493594',
    frameAccent: PALETTE.AMETHYST_MID,
  },
};
