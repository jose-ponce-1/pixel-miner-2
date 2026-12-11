import type { BlockType, NodeId, StratumId, ToolId } from './types';

export const GRID_COLS = 22;
export const GRID_ROWS = 14;
export const GRID_TOTAL_CELLS = GRID_COLS * GRID_ROWS;
export const GATE_QUOTA = 0.35;
export const CORE_MAX_HP = 3500;
export const ANCHOR_MAX_HP = 800;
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
    name: 'Corteza de Ambar',
    oreName: 'Cobre Solar',
    bonusLabel: '+25% Dano global',
    clue: 'Pulso ritmico detectado cada 5 s bajo la corteza.',
    distribution: { rock: 0.62, ore: 0.16, volatile: 0.08, geode: 0.04, unstable: 0.10 },
  },
  2: {
    id: 2,
    name: 'Grutas de Cobalto',
    oreName: 'Cobalto Vivo',
    bonusLabel: '+20% E max y +15% Critico',
    clue: 'Las vetas crecen orientadas hacia un eje geometrico.',
    distribution: { rock: 0.57, ore: 0.18, volatile: 0.09, geode: 0.04, unstable: 0.12 },
  },
  3: {
    id: 3,
    name: 'Falla Carmesi',
    oreName: 'Pirita Carmesi',
    bonusLabel: '+35% Valor mineral',
    clue: 'No es magma. La presion oscila como una respiracion.',
    distribution: { rock: 0.53, ore: 0.19, volatile: 0.10, geode: 0.05, unstable: 0.13 },
  },
  4: {
    id: 4,
    name: 'Santuario del Nucleo',
    oreName: 'Aethelita',
    bonusLabel: 'Modo Sobrecarga x2',
    clue: 'El Reloj Geologico aguarda bajo sus cuatro anclajes.',
    distribution: { rock: 0.48, ore: 0.20, volatile: 0.11, geode: 0.05, unstable: 0.16 },
  },
};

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
  ore: 8,
  volatile: 2,
  geode: 4,
  unstable: 5, // Solo otorgado cuando se neutraliza de forma limpia
  anchor: 30,
  core: 150,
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
    name: 'Pico de Precision',
    shortName: 'PICO',
    hitsPerSec: 4.5,
    damageMult: 1.0,
    energyCost: 0.6,
  },
  sweeper: {
    id: 'sweeper',
    key: '2',
    name: 'Taladro de Barrido',
    shortName: 'TALADRO',
    hitsPerSec: 5.0,
    damageMult: 0.65,
    energyCost: 0.9,
  },
  blaster: {
    id: 'blaster',
    key: '3',
    name: 'Lanzacargas Sismicas',
    shortName: 'CARGAS',
    hitsPerSec: 1 / 0.45,
    damageMult: 3.2,
    energyCost: 4.5,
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
  requiresStratum4?: boolean;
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
] as const;

export const UPGRADE_NODES: Record<NodeId, UpgradeNodeDef> = {
  N01: {
    id: 'N01',
    name: 'Filo Templado',
    shortName: 'FILO',
    branch: 'root',
    maxLevel: 5,
    c0: 60,
    ratio: 2.15,
    requires: [],
    description: '+25% dano base de herramientas por nivel.',
  },
  N02: {
    id: 'N02',
    name: 'Tanque de Presion',
    shortName: 'TANQUE',
    branch: 'stability',
    maxLevel: 5,
    c0: 75,
    ratio: 2.15,
    requires: [{ nodeId: 'N01', level: 1 }],
    description: '+20 Estabilidad maxima por nivel.',
  },
  N03: {
    id: 'N03',
    name: 'Anclaje de Salvamento',
    shortName: 'ANCLAJE',
    branch: 'stability',
    maxLevel: 3,
    c0: 150,
    ratio: 2.4,
    requires: [{ nodeId: 'N02', level: 1 }],
    description: '+10% rescate en colapso y -25% drenaje inestable por nivel.',
  },
  N04: {
    id: 'N04',
    name: 'Valvula de Descenso',
    shortName: 'VALVULA',
    branch: 'stability',
    maxLevel: 3,
    c0: 450,
    ratio: 2.6,
    requires: [{ nodeId: 'N02', level: 2 }],
    description: '+10% recarga E al bajar y +0.25x al salto de multiplicador.',
  },
  N05: {
    id: 'N05',
    name: 'Ojo de Mineral',
    shortName: 'OJO MIN.',
    branch: 'tools',
    maxLevel: 4,
    c0: 120,
    ratio: 2.25,
    requires: [{ nodeId: 'N01', level: 1 }],
    description: '+10% prob. Punto Dulce y +0.5x multiplicador critico.',
  },
  N06: {
    id: 'N06',
    name: 'Taladro de Barrido',
    shortName: 'TALADRO',
    branch: 'tools',
    maxLevel: 1,
    c0: 850,
    ratio: 1,
    requires: [{ nodeId: 'N05', level: 1 }],
    description: 'Desbloquea herramienta [2] Taladro de Barrido (arco 3 celdas).',
  },
  N07: {
    id: 'N07',
    name: 'Reaccion en Cadena',
    shortName: 'CADENA',
    branch: 'tools',
    maxLevel: 4,
    c0: 600,
    ratio: 2.35,
    requires: [{ nodeId: 'N06', level: 1 }],
    description: '+15% bono cadena/nv. En Nv2 y Nv4 amplia radios de explosion.',
  },
  N08: {
    id: 'N08',
    name: 'Lanzacargas Sismicas',
    shortName: 'CARGAS',
    branch: 'tools',
    maxLevel: 1,
    c0: 6500,
    ratio: 1,
    requires: [{ nodeId: 'N07', level: 1 }],
    description: 'Desbloquea [3] Lanzacargas: 3x3 y neutraliza roca inestable.',
  },
  N09: {
    id: 'N09',
    name: 'Bahia de Drones',
    shortName: 'DRONES',
    branch: 'drones',
    maxLevel: 3,
    c0: 1200,
    ratio: 3.2,
    requires: [{ nodeId: 'N01', level: 2 }],
    description: 'Despliega 1 / 2 / 3 Drones Mineros autonomos sin gastar E.',
  },
  N10: {
    id: 'N10',
    name: 'Turbina de Dron',
    shortName: 'TURBINA',
    branch: 'drones',
    maxLevel: 4,
    c0: 1800,
    ratio: 2.3,
    requires: [{ nodeId: 'N09', level: 1 }],
    description: '+35% velocidad y dano de drones por nivel.',
  },
  N11: {
    id: 'N11',
    name: 'Protocolo Catalizador',
    shortName: 'CATALIZ.',
    branch: 'drones',
    maxLevel: 1,
    c0: 16000,
    ratio: 1,
    requires: [{ nodeId: 'N10', level: 2 }],
    description: 'Drones priorizan vetas junto a menas y golpean en cruz (+).',
  },
  N12: {
    id: 'N12',
    name: 'Vetas Ricas',
    shortName: 'VETAS',
    branch: 'wealth',
    maxLevel: 4,
    c0: 90,
    ratio: 2.3,
    requires: [{ nodeId: 'N01', level: 1 }],
    description: '+20% valor mineral y +4% densidad de menas por nivel.',
  },
  N13: {
    id: 'N13',
    name: 'Resonancia de Geoda',
    shortName: 'GEODAS',
    branch: 'wealth',
    maxLevel: 3,
    c0: 550,
    ratio: 2.5,
    requires: [{ nodeId: 'N12', level: 2 }],
    description: '+50% aparicion de geodas y +30% potencia de sus efectos.',
  },
  N14: {
    id: 'N14',
    name: 'Llave del Latido',
    shortName: 'LLAVE',
    branch: 'wealth',
    maxLevel: 1,
    c0: 45000,
    ratio: 1,
    requires: [
      { nodeId: 'N08', level: 1 },
      { nodeId: 'N09', level: 2 },
    ],
    requiresStratum4: true,
    description: 'Permite fracturar los Anclajes y el Nucleo Cero en Estrato 4.',
  },
};
