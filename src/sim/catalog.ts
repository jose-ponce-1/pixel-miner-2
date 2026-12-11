import type { BlockType, NodeId, StratumId, SubLevel, ToolId } from './types';

export const MAX_GRID_COLS = 22;
export const MAX_GRID_ROWS = 14;
export const GRID_COLS = MAX_GRID_COLS;
export const GRID_ROWS = MAX_GRID_ROWS;
export const GRID_TOTAL_CELLS = MAX_GRID_COLS * MAX_GRID_ROWS;

export const MAX_STRATUM = 5;
export const SUBLEVELS_PER_STRATUM = 3;
export const TOTAL_DEPTHS = MAX_STRATUM * SUBLEVELS_PER_STRATUM;

export interface GridTier {
  tier: 1 | 2 | 3 | 4;
  cols: number;
  rows: number;
  label: string;
}

export const GRID_TIERS: Record<1 | 2 | 3 | 4, GridTier> = {
  1: { tier: 1, cols: 10, rows: 10, label: '10x10' },
  2: { tier: 2, cols: 14, rows: 11, label: '14x11' },
  3: { tier: 3, cols: 18, rows: 13, label: '18x13' },
  4: { tier: 4, cols: 22, rows: 14, label: '22x14' },
};

export const GATE_QUOTA = 0.5;
export const CORE_MAX_HP = 22000;
export const ANCHOR_MAX_HP = 5500;
export const CORE_PULSE_INTERVAL = 5.0;
export const CORE_VICTORY_DELAY = 1.4;
export const MAX_ACTIVE_CHARGES = 3;
export const CHARGE_FUSE_TIME = 0.35;
export const VOLATILE_FUSE_TIME = 0.12;
export const CHAIN_FUSE_TIME = 0.1;

export type DistributionBlock = 'rock' | 'ore' | 'volatile' | 'geode' | 'unstable';

export interface StratumDef {
  id: StratumId;
  name: string;
  oreName: string;
  bonusLabel: string;
  clue: string;
  distribution: Record<DistributionBlock, number>;
}

export const STRATA: Record<StratumId, StratumDef> = {
  1: {
    id: 1,
    name: 'Corteza de Ámbar',
    oreName: 'Cobre Solar',
    bonusLabel: '+25% Daño global',
    clue: 'Pulso rítmico detectado cada 5 s bajo la corteza.',
    distribution: { rock: 0.62, ore: 0.16, volatile: 0.08, geode: 0.04, unstable: 0.10 },
  },
  2: {
    id: 2,
    name: 'Grutas de Cobalto',
    oreName: 'Cobalto Vivo',
    bonusLabel: '+20% E máx y +12% Crítico',
    clue: 'Las vetas crecen orientadas hacia un eje geométrico.',
    distribution: { rock: 0.57, ore: 0.18, volatile: 0.09, geode: 0.04, unstable: 0.12 },
  },
  3: {
    id: 3,
    name: 'Jungla de Jade',
    oreName: 'Esmeralda Fósil',
    bonusLabel: '+15% Drones y +15% Explosiones',
    clue: 'Raíces de cristal canalizan la energía hacia un pulso más profundo.',
    distribution: { rock: 0.54, ore: 0.19, volatile: 0.09, geode: 0.06, unstable: 0.12 },
  },
  4: {
    id: 4,
    name: 'Falla Carmesí',
    oreName: 'Pirita Carmesí',
    bonusLabel: '+25% Valor mineral',
    clue: 'No es magma. La presión oscila como una respiración.',
    distribution: { rock: 0.51, ore: 0.20, volatile: 0.10, geode: 0.05, unstable: 0.14 },
  },
  5: {
    id: 5,
    name: 'Santuario del Núcleo',
    oreName: 'Aethelita',
    bonusLabel: 'Modo Sobrecarga x2',
    clue: 'El Reloj Geológico aguarda bajo sus cuatro anclajes.',
    distribution: { rock: 0.48, ore: 0.20, volatile: 0.11, geode: 0.05, unstable: 0.16 },
  },
};

export interface SubLevelModifier {
  name: string;
  shortTag: string;
  hpMult: number;
  valueMult: number;
  gateQuota: number;
  extraDrain: number;
  oreDelta: number;
  volatileDelta: number;
  geodeDelta: number;
  unstableDelta: number;
}

export function getSubLevelModifier(stratum: StratumId, subLevel: SubLevel): SubLevelModifier {
  if (subLevel === 1) {
    return {
      name: 'ENTRADA',
      shortTag: 'ESTÁNDAR (50%)',
      hpMult: 1.0,
      valueMult: 1.0,
      gateQuota: 0.5,
      extraDrain: 0,
      oreDelta: 0,
      volatileDelta: 0,
      geodeDelta: 0,
      unstableDelta: 0,
    };
  }

  if (subLevel === 2) {
    switch (stratum) {
      case 1:
        return {
          name: 'VETAS VOLÁTILES',
          shortTag: '+EXPLOSIVAS +BOTÍN x1.3',
          hpMult: 1.48,
          valueMult: 1.25,
          gateQuota: 0.52,
          extraDrain: 0.3,
          oreDelta: 0.03,
          volatileDelta: 0.05,
          geodeDelta: 0,
          unstableDelta: 0.02,
        };
      case 2:
        return {
          name: 'CRISTAL DENSO',
          shortTag: '+MENAS +BOTÍN x1.3',
          hpMult: 1.48,
          valueMult: 1.25,
          gateQuota: 0.52,
          extraDrain: 0.3,
          oreDelta: 0.06,
          volatileDelta: 0.02,
          geodeDelta: 0,
          unstableDelta: 0.03,
        };
      case 3:
        return {
          name: 'GEODAS VIVAS',
          shortTag: '+GEODAS +BOTÍN x1.3',
          hpMult: 1.48,
          valueMult: 1.25,
          gateQuota: 0.52,
          extraDrain: 0.3,
          oreDelta: 0.03,
          volatileDelta: 0,
          geodeDelta: 0.04,
          unstableDelta: 0.02,
        };
      case 4:
        return {
          name: 'FALLA ACTIVA',
          shortTag: '+INESTABLE +BOTÍN x1.3',
          hpMult: 1.48,
          valueMult: 1.25,
          gateQuota: 0.52,
          extraDrain: 0.3,
          oreDelta: 0.04,
          volatileDelta: 0.03,
          geodeDelta: 0,
          unstableDelta: 0.05,
        };
      case 5:
        return {
          name: 'RESONANCIA',
          shortTag: '+DENSIDAD +BOTÍN x1.3',
          hpMult: 1.48,
          valueMult: 1.25,
          gateQuota: 0.52,
          extraDrain: 0.3,
          oreDelta: 0.04,
          volatileDelta: 0.04,
          geodeDelta: 0.03,
          unstableDelta: 0.03,
        };
    }
  }

  if (stratum === 5) {
    return {
      name: 'SANTUARIO FINAL',
      shortTag: 'NÚCLEO + ANCLAJES (56%)',
      hpMult: 2.15,
      valueMult: 1.6,
      gateQuota: 0.56,
      extraDrain: 0.6,
      oreDelta: 0.06,
      volatileDelta: 0.05,
      geodeDelta: 0.03,
      unstableDelta: 0.05,
    };
  }

  return {
    name: 'CORAZÓN DE ZONA',
    shortTag: 'CUOTA 56% | BOTÍN x1.6',
    hpMult: 2.15,
    valueMult: 1.6,
    gateQuota: 0.56,
    extraDrain: 0.6,
    oreDelta: 0.06,
    volatileDelta: 0.04,
    geodeDelta: 0.03,
    unstableDelta: 0.05,
  };
}

export const BLOCK_HP_MULT: Record<BlockType, number> = {
  empty: 0,
  rock: 1.0,
  ore: 1.6,
  volatile: 0.7,
  geode: 2.4,
  unstable: 1.2,
  anchor: 1.0,
  core: 1.0,
};

export const BLOCK_VAL_MULT: Record<BlockType, number> = {
  empty: 0,
  rock: 1,
  ore: 5,
  volatile: 2,
  geode: 3,
  unstable: 4, // Solo otorgado cuando se neutraliza de forma limpia
  anchor: 25,
  core: 120,
};

export interface ToolDef {
  id: ToolId;
  key: '1' | '2' | '3';
  name: string;
  shortName: string;
  hitsPerSec: number;
  damageMult: number;
  energyCost: number;
}

export const TOOLS: Record<ToolId, ToolDef> = {
  pickaxe: {
    id: 'pickaxe',
    key: '1',
    name: 'Pico de Precisión',
    shortName: 'PICO',
    hitsPerSec: 3.6,
    damageMult: 1.0,
    energyCost: 0.85,
  },
  sweeper: {
    id: 'sweeper',
    key: '2',
    name: 'Taladro de Barrido',
    shortName: 'TALADRO',
    hitsPerSec: 4.2,
    damageMult: 0.72,
    energyCost: 1.15,
  },
  blaster: {
    id: 'blaster',
    key: '3',
    name: 'Lanzacargas Sísmicas',
    shortName: 'CARGAS',
    hitsPerSec: 2.0,
    damageMult: 3.4,
    energyCost: 5.0,
  },
};

export interface NodeRequirement {
  nodeId: NodeId;
  level: number;
}

export interface UpgradeNodeDef {
  id: NodeId;
  name: string;
  shortName: string;
  branch: 'root' | 'stability' | 'tools' | 'drones' | 'wealth';
  maxLevel: number;
  c0: number;
  ratio: number;
  requires: NodeRequirement[];
  requiresStratum5?: boolean;
  description: string;
}

export const NODE_IDS: readonly NodeId[] = [
  'N01',
  'N02',
  'N03',
  'N04',
  'N05',
  'N06',
  'N07',
  'N08',
  'N09',
  'N10',
  'N11',
  'N12',
  'N13',
  'N14',
  'N15',
] as const;

export const UPGRADE_NODES: Record<NodeId, UpgradeNodeDef> = {
  N01: {
    id: 'N01',
    name: 'Filo Templado',
    shortName: 'FILO',
    branch: 'root',
    maxLevel: 9,
    c0: 80,
    ratio: 2.55,
    requires: [],
    description: '+30% daño multiplicativo de herramientas por nivel.',
  },
  N02: {
    id: 'N02',
    name: 'Tanque de Presión',
    shortName: 'TANQUE',
    branch: 'stability',
    maxLevel: 8,
    c0: 100,
    ratio: 2.5,
    requires: [{ nodeId: 'N01', level: 1 }],
    description: '+25 Estabilidad máxima por nivel.',
  },
  N03: {
    id: 'N03',
    name: 'Anclaje de Salvamento',
    shortName: 'ANCLAJE',
    branch: 'stability',
    maxLevel: 4,
    c0: 240,
    ratio: 2.8,
    requires: [{ nodeId: 'N02', level: 1 }],
    description: '+10% rescate en colapso y -20% drenaje inestable por nivel.',
  },
  N04: {
    id: 'N04',
    name: 'Válvula de Descenso',
    shortName: 'VÁLVULA',
    branch: 'stability',
    maxLevel: 4,
    c0: 650,
    ratio: 3.0,
    requires: [{ nodeId: 'N02', level: 2 }],
    description: '+5% recarga base al bajar y +0.06x al bono de descenso (tope x3.5).',
  },
  N05: {
    id: 'N05',
    name: 'Ojo de Mineral',
    shortName: 'OJO MIN.',
    branch: 'tools',
    maxLevel: 5,
    c0: 180,
    ratio: 2.75,
    requires: [{ nodeId: 'N01', level: 1 }],
    description: '+8% prob. crítico y +0.35x daño crítico por nivel.',
  },
  N06: {
    id: 'N06',
    name: 'Taladro de Barrido',
    shortName: 'TALADRO',
    branch: 'tools',
    maxLevel: 1,
    c0: 1600,
    ratio: 1,
    requires: [{ nodeId: 'N05', level: 1 }],
    description: 'Desbloquea [2] Taladro (arco 3 celdas) y amplía grid a 14x11.',
  },
  N07: {
    id: 'N07',
    name: 'Reacción en Cadena',
    shortName: 'CADENA',
    branch: 'tools',
    maxLevel: 5,
    c0: 1200,
    ratio: 2.85,
    requires: [{ nodeId: 'N06', level: 1 }],
    description: '+8% bono cadena/nv. Nv2: Cruz 5 y grid 18x13. Nv3: Cargas 5x5. Nv4: Vetas 5x5.',
  },
  N08: {
    id: 'N08',
    name: 'Lanzacargas Sísmicas',
    shortName: 'CARGAS',
    branch: 'tools',
    maxLevel: 1,
    c0: 14000,
    ratio: 1,
    requires: [{ nodeId: 'N07', level: 2 }],
    description: 'Desbloquea [3] Lanzacargas (3x3/5x5) que neutraliza roca inestable.',
  },
  N09: {
    id: 'N09',
    name: 'Bahía de Drones',
    shortName: 'DRONES',
    branch: 'drones',
    maxLevel: 4,
    c0: 2800,
    ratio: 3.5,
    requires: [{ nodeId: 'N01', level: 2 }],
    description: 'Despliega 1 a 4 Drones autónomos sin gastar E. Con N08+Nv2: grid 22x14.',
  },
  N10: {
    id: 'N10',
    name: 'Turbina de Dron',
    shortName: 'TURBINA',
    branch: 'drones',
    maxLevel: 6,
    c0: 3600,
    ratio: 2.75,
    requires: [{ nodeId: 'N09', level: 1 }],
    description: '+22% daño y +14% velocidad de drones por nivel.',
  },
  N11: {
    id: 'N11',
    name: 'Protocolo Catalizador',
    shortName: 'CATALIZ.',
    branch: 'drones',
    maxLevel: 1,
    c0: 55000,
    ratio: 1,
    requires: [{ nodeId: 'N10', level: 2 }],
    description: 'Drones priorizan vetas junto a menas y aplican 35% en cruz (+).',
  },
  N12: {
    id: 'N12',
    name: 'Vetas Ricas',
    shortName: 'VETAS',
    branch: 'wealth',
    maxLevel: 6,
    c0: 150,
    ratio: 2.75,
    requires: [{ nodeId: 'N01', level: 1 }],
    description: '+14% valor mineral y +2% densidad de menas por nivel.',
  },
  N13: {
    id: 'N13',
    name: 'Resonancia de Geoda',
    shortName: 'GEODAS',
    branch: 'wealth',
    maxLevel: 4,
    c0: 1100,
    ratio: 2.95,
    requires: [{ nodeId: 'N12', level: 2 }],
    description: '+35% aparición de geodas y +25% potencia de sus efectos.',
  },
  N14: {
    id: 'N14',
    name: 'Llave del Latido',
    shortName: 'LLAVE',
    branch: 'wealth',
    maxLevel: 1,
    c0: 420000,
    ratio: 1,
    requires: [
      { nodeId: 'N08', level: 1 },
      { nodeId: 'N09', level: 2 },
    ],
    requiresStratum5: true,
    description: 'Permite fracturar los Anclajes y el Núcleo Cero en Zona 5-3.',
  },
  N15: {
    id: 'N15',
    name: 'Auto-Excavación',
    shortName: 'AUTO-PIC',
    branch: 'root',
    maxLevel: 1,
    c0: 350,
    ratio: 1,
    requires: [{ nodeId: 'N01', level: 1 }],
    description: 'Ataca automáticamente al pasar el cursor sin mantener pulsado. Alterna con [A].',
  },
};
