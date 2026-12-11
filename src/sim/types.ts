export type StratumId = 1 | 2 | 3 | 4;

export type BlockType =
  | 'empty'
  | 'rock'
  | 'ore'
  | 'volatile'
  | 'geode'
  | 'unstable'
  | 'anchor'
  | 'core';

export type ToolId = 'pickaxe' | 'sweeper' | 'blaster';

export type NodeId =
  | 'N01'
  | 'N02'
  | 'N03'
  | 'N04'
  | 'N05'
  | 'N06'
  | 'N07'
  | 'N08'
  | 'N09'
  | 'N10'
  | 'N11'
  | 'N12'
  | 'N13'
  | 'N14';

export type GeodeEffect = 'gems' | 'air' | 'frenzy' | 'quake';

export type DamageSource = 'pickaxe' | 'sweeper' | 'charge' | 'explosion' | 'drone' | 'quake';

export interface Tile {
  col: number;
  row: number;
  type: BlockType;
  hp: number;
  maxHp: number;
  detonating: boolean;
  sweetSpot: boolean;
  hitCount: number;
}

export interface PendingExplosion {
  col: number;
  row: number;
  timer: number;
  chainStep: number;
  radius: number;
  damage: number;
  source: 'explosion' | 'charge';
}

export interface SeismicCharge {
  id: number;
  col: number;
  row: number;
  timer: number;
  maxTimer: number;
}

export interface Drone {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetCol: number;
  targetRow: number;
  attackCooldown: number;
}

export interface RunInput {
  pointerDown: boolean;
  pointerCol: number | null;
  pointerRow: number | null;
}

export type SimEvent =
  | {
      type: 'hit';
      col: number;
      row: number;
      blockType: BlockType;
      damage: number;
      crit: boolean;
      source: DamageSource;
    }
  | {
      type: 'block_break';
      col: number;
      row: number;
      blockType: BlockType;
      value: number;
      source: DamageSource;
      oreCombo: number;
      cleanUnstable: boolean;
      chainStep: number;
    }
  | {
      type: 'chain_explosion';
      col: number;
      row: number;
      chainStep: number;
      radius: number;
      source: 'explosion' | 'charge';
    }
  | {
      type: 'geode';
      col: number;
      row: number;
      effect: GeodeEffect;
      amount: number;
    }
  | {
      type: 'unstable_penalty';
      col: number;
      row: number;
      energyLost: number;
      broken: boolean;
    }
  | {
      type: 'charge_plant';
      col: number;
      row: number;
    }
  | {
      type: 'core_pulse';
      affectedCount: number;
    }
  | {
      type: 'core_deflect';
      col: number;
      row: number;
      reason: 'locked' | 'shielded';
    }
  | {
      type: 'core_shield_break';
    }
  | {
      type: 'core_break';
      col: number;
      row: number;
      bonusCredits: number;
    }
  | {
      type: 'gate_open';
      stratum: StratumId;
    }
  | {
      type: 'stratum_complete';
      stratum: StratumId;
    }
  | {
      type: 'extract';
      creditsEarned: number;
      descents: number;
      bag: number;
    }
  | {
      type: 'descend';
      fromStratum: StratumId;
      toStratum: StratumId;
      energyRestored: number;
      multiplier: number;
    }
  | {
      type: 'collapse';
      creditsEarned: number;
      salvageRatio: number;
      bag: number;
    }
  | {
      type: 'upgrade_buy';
      nodeId: NodeId;
      newLevel: number;
      cost: number;
    };

export interface RunSummary {
  outcome: 'extract' | 'collapse' | 'victory';
  stratumReached: StratumId;
  descents: number;
  bag: number;
  multiplier: number;
  creditsEarned: number;
  blocksBroken: number;
  maxChain: number;
  durationSec: number;
  newlyCompletedStrata: StratumId[];
}

export interface RunState {
  tiles: Tile[];
  stratum: StratumId;
  descents: number;
  stability: number;
  maxStability: number;
  bag: number;
  clearedCount: number;
  totalBreakable: number;
  gateOpen: boolean;
  frenzyTimer: number;
  toolCooldown: number;
  pickaxeStreak: number;
  sweetSpotTimer: number;
  corePulseTimer: number;
  coreHp: number;
  coreMaxHp: number;
  anchorsAlive: number;
  charges: SeismicCharge[];
  nextChargeId: number;
  pendingExplosions: PendingExplosion[];
  drones: Drone[];
  activeTool: ToolId;
  lastPointerCol: number | null;
  lastPointerRow: number | null;
  dragDirX: number;
  dragDirY: number;
  oreComboCount: number;
  oreComboTimer: number;
  runTime: number;
  blocksBrokenThisRun: number;
  maxChainThisRun: number;
  coreVictoryTimer: number | null;
  ended: boolean;
  summary: RunSummary | null;
}

export interface GameStats {
  playTimeSec: number;
  runsCompleted: number;
  totalBlocksBroken: number;
  totalCreditsEarned: number;
  maxChain: number;
}

export interface PersistentState {
  saveVersion: 1;
  credits: number;
  upgrades: Record<NodeId, number>;
  strataCompleted: Record<StratumId, boolean>;
  maxStratumUnlocked: StratumId;
  selectedStartStratum: StratumId;
  coreDefeated: boolean;
  overdriveEnabled: boolean;
  muted: boolean;
  stats: GameStats;
  lastRunSummary: RunSummary | null;
}
