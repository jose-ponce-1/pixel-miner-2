import {
  ANCHOR_MAX_HP,
  BLOCK_HP_MULT,
  BLOCK_VAL_MULT,
  CORE_MAX_HP,
  UPGRADE_NODES,
} from './catalog';
import type { BlockType, NodeId, PersistentState, StratumId, ToolId } from './types';

export function roundNice(value: number): number {
  if (value < 100) return Math.round(value / 5) * 5;
  if (value < 1000) return Math.round(value / 10) * 10;
  if (value < 10000) return Math.round(value / 50) * 50;
  return Math.round(value / 500) * 500;
}

export function getNodeCost(nodeId: NodeId, currentLevel: number): number {
  const def = UPGRADE_NODES[nodeId];
  if (def.maxLevel <= 1 || currentLevel <= 0) {
    return def.c0;
  }
  return roundNice(def.c0 * Math.pow(def.ratio, currentLevel));
}

export function hpBase(stratum: StratumId): number {
  return Math.round(12 * Math.pow(2.8, stratum - 1));
}

export function blockMaxHp(stratum: StratumId, type: BlockType): number {
  if (type === 'empty') return 0;
  if (type === 'anchor') return ANCHOR_MAX_HP;
  if (type === 'core') return CORE_MAX_HP;
  return Math.round(hpBase(stratum) * BLOCK_HP_MULT[type]);
}

export function baseRockValue(stratum: StratumId): number {
  return Math.round(2 * Math.pow(3.5, stratum - 1));
}

export function speedMultiplier(persistent: PersistentState): number {
  return persistent.coreDefeated && persistent.overdriveEnabled ? 2.0 : 1.0;
}

export function blockValue(
  stratum: StratumId,
  type: BlockType,
  persistent: PersistentState,
  cleanUnstable = false
): number {
  if (type === 'empty') return 0;
  if (type === 'unstable' && !cleanUnstable) return 0;

  const base = baseRockValue(stratum);
  const typeMult = BLOCK_VAL_MULT[type];
  const n12Mult = 1 + 0.2 * persistent.upgrades.N12;
  const stratumBonus = persistent.strataCompleted[3] ? 1.35 : 1.0;
  const overdriveBonus = speedMultiplier(persistent);
  return Math.round(base * typeMult * n12Mult * stratumBonus * overdriveBonus);
}

export function chainMultiplier(chainStep: number, n07Level: number): number {
  const step = Math.max(1, chainStep);
  return Math.min(4.0, Math.pow(1.15, step - 1) * (1 + 0.15 * n07Level));
}

export function descentStepBonus(n04Level: number): number {
  return 0.5 + 0.25 * n04Level;
}

export function descentMultiplier(descents: number, n04Level: number): number {
  return Math.pow(1 + descentStepBonus(n04Level), descents);
}

export function descentRecoveryRatio(n04Level: number): number {
  return 0.35 + 0.1 * n04Level;
}

export function salvageFactor(n03Level: number): number {
  return 0.35 + 0.1 * n03Level;
}

export function unstableMitigation(n03Level: number): number {
  return Math.max(0.1, 1 - 0.25 * n03Level);
}

export function passiveDrain(stratum: StratumId): number {
  return 2.0 + 0.35 * (stratum - 1);
}

export function maxStability(persistent: PersistentState): number {
  const base = 100 + 20 * persistent.upgrades.N02;
  const stratumBonus = persistent.strataCompleted[2] ? 1.2 : 1.0;
  return Math.round(base * stratumBonus);
}

export function playerBaseDamage(persistent: PersistentState): number {
  const n01Mult = 1 + 0.25 * persistent.upgrades.N01;
  const stratumBonus = persistent.strataCompleted[1] ? 1.25 : 1.0;
  return 6 * n01Mult * stratumBonus;
}

export function critChance(persistent: PersistentState): number {
  const n05Bonus = 0.1 * persistent.upgrades.N05;
  const stratumBonus = persistent.strataCompleted[2] ? 0.15 : 0;
  return Math.min(0.85, n05Bonus + stratumBonus);
}

export function critMultiplier(persistent: PersistentState): number {
  return 2.5 + 0.5 * persistent.upgrades.N05;
}

export function explosionRadius(n07Level: number): number {
  return 1 + (n07Level >= 2 ? 1 : 0) + (n07Level >= 4 ? 1 : 0);
}

export function droneStats(persistent: PersistentState): {
  count: number;
  hitsPerSec: number;
  damage: number;
  catalyst: boolean;
} {
  const count = persistent.upgrades.N09;
  const n10 = persistent.upgrades.N10;
  const mult = 1 + 0.35 * n10;
  const overdrive = speedMultiplier(persistent);
  const stratumBonus = persistent.strataCompleted[1] ? 1.25 : 1.0;
  return {
    count,
    hitsPerSec: 2.5 * mult * overdrive,
    damage: 6 * 0.55 * (1 + 0.25 * persistent.upgrades.N01) * mult * stratumBonus,
    catalyst: persistent.upgrades.N11 >= 1,
  };
}

export function isToolUnlocked(toolId: ToolId, persistent: PersistentState): boolean {
  if (toolId === 'pickaxe') return true;
  if (toolId === 'sweeper') return persistent.upgrades.N06 >= 1;
  return persistent.upgrades.N08 >= 1;
}

export function isNodeUnlocked(nodeId: NodeId, persistent: PersistentState): boolean {
  const def = UPGRADE_NODES[nodeId];
  if (def.requiresStratum4 && persistent.maxStratumUnlocked < 4) {
    return false;
  }
  return def.requires.every((req) => persistent.upgrades[req.nodeId] >= req.level);
}

export function canBuyNode(nodeId: NodeId, persistent: PersistentState): boolean {
  const def = UPGRADE_NODES[nodeId];
  const level = persistent.upgrades[nodeId];
  if (level >= def.maxLevel) return false;
  if (!isNodeUnlocked(nodeId, persistent)) return false;
  return persistent.credits >= getNodeCost(nodeId, level);
}

export function consolidateCredits(
  bag: number,
  descents: number,
  outcome: 'extract' | 'collapse' | 'victory',
  persistent: PersistentState
): number {
  const mult = descentMultiplier(descents, persistent.upgrades.N04);
  const factor = outcome === 'collapse' ? salvageFactor(persistent.upgrades.N03) : 1.0;
  return Math.round(bag * mult * factor);
}
