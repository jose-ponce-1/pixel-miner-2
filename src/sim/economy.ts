import {
  ANCHOR_MAX_HP,
  BLOCK_HP_MULT,
  BLOCK_VAL_MULT,
  CORE_MAX_HP,
  GRID_TIERS,
  SUBLEVELS_PER_STRATUM,
  TOTAL_DEPTHS,
  UPGRADE_NODES,
  getSubLevelModifier,
  type GridTier,
} from './catalog';
import type { BlockType, NodeId, PersistentState, StratumId, SubLevel, ToolId } from './types';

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

export function toDepthIndex(stratum: StratumId, subLevel: SubLevel): number {
  return (stratum - 1) * SUBLEVELS_PER_STRATUM + subLevel;
}

export function fromDepthIndex(depth: number): { stratum: StratumId; subLevel: SubLevel } {
  const clamped = Math.max(1, Math.min(TOTAL_DEPTHS, Math.floor(depth)));
  const stratum = (Math.floor((clamped - 1) / SUBLEVELS_PER_STRATUM) + 1) as StratumId;
  const subLevel = (((clamped - 1) % SUBLEVELS_PER_STRATUM) + 1) as SubLevel;
  return { stratum, subLevel };
}

export function getMaxUnlockedSubLevelForStratum(
  persistent: PersistentState,
  stratum: StratumId
): SubLevel | 0 {
  if (stratum > persistent.maxStratumUnlocked) return 0;
  if (stratum < persistent.maxStratumUnlocked) return 3;
  return fromDepthIndex(persistent.maxDepthUnlocked).subLevel;
}

export function getGridDimensionsForState(persistent: PersistentState, stratum?: StratumId): GridTier {
  if (stratum === 5 || (persistent.upgrades.N08 >= 1 && persistent.upgrades.N09 >= 2)) {
    return GRID_TIERS[4];
  }
  if (persistent.upgrades.N08 >= 1 || persistent.upgrades.N07 >= 2) {
    return GRID_TIERS[3];
  }
  if (persistent.upgrades.N06 >= 1) {
    return GRID_TIERS[2];
  }
  return GRID_TIERS[1];
}

export function getNextGridUnlockHint(persistent: PersistentState): string | null {
  const current = getGridDimensionsForState(persistent);
  if (current.tier === 1) return 'SIG. 14x11: TALADRO [N06]';
  if (current.tier === 2) return 'SIG. 18x13: CADENA NV2 / CARGAS';
  if (current.tier === 3) return 'SIG. 22x14: CARGAS + DRONES NV2';
  return null;
}

export function hpBase(stratum: StratumId, subLevel: SubLevel = 1): number {
  const table = [15, 42, 120, 340, 960] as const;
  const mod = getSubLevelModifier(stratum, subLevel);
  return Math.round(table[stratum - 1] * mod.hpMult);
}

export function blockMaxHp(stratum: StratumId, type: BlockType, subLevel: SubLevel = 1): number {
  if (type === 'empty') return 0;
  if (type === 'anchor') return ANCHOR_MAX_HP;
  if (type === 'core') return CORE_MAX_HP;
  return Math.round(hpBase(stratum, subLevel) * BLOCK_HP_MULT[type]);
}

export function baseRockValue(stratum: StratumId, subLevel: SubLevel = 1): number {
  const table = [
    [2, 3, 4],
    [6, 8, 11],
    [15, 20, 27],
    [36, 48, 64],
    [84, 112, 150],
  ] as const;
  return table[stratum - 1][subLevel - 1];
}

export function speedMultiplier(persistent: PersistentState): number {
  return persistent.coreDefeated && persistent.overdriveEnabled ? 2.0 : 1.0;
}

export function blockValue(
  stratum: StratumId,
  type: BlockType,
  persistent: PersistentState,
  cleanUnstable = false,
  subLevel: SubLevel = 1
): number {
  if (type === 'empty') return 0;
  if (type === 'unstable' && !cleanUnstable) return 0;

  const base = baseRockValue(stratum, subLevel);
  const typeMult = BLOCK_VAL_MULT[type];
  const n12Mult = 1 + 0.14 * persistent.upgrades.N12;
  const stratumBonus = persistent.strataCompleted[4] ? 1.25 : 1.0;
  const overdriveBonus = speedMultiplier(persistent);
  return Math.round(base * typeMult * n12Mult * stratumBonus * overdriveBonus);
}

export function chainMultiplier(chainStep: number, n07Level: number): number {
  const step = Math.max(1, chainStep);
  return Math.min(2.0, Math.pow(1.1, step - 1) * (1 + 0.08 * n07Level));
}

export function descentStepBonus(n04Level: number): number {
  return 0.22 + 0.06 * n04Level;
}

export function descentMultiplier(descents: number, n04Level: number): number {
  return Math.min(3.5, 1 + descents * descentStepBonus(n04Level));
}

export function descentRecoveryRatio(n04Level: number, consecutiveDescents = 0): number {
  const base = 0.18 + 0.05 * n04Level;
  return Math.max(0.06, base * Math.pow(0.72, Math.max(0, consecutiveDescents)));
}

export function salvageFactor(n03Level: number): number {
  return 0.35 + 0.1 * n03Level;
}

export function unstableMitigation(n03Level: number): number {
  return Math.max(0.1, 1 - 0.2 * n03Level);
}

export function passiveDrain(stratum: StratumId, subLevel: SubLevel = 1): number {
  const mod = getSubLevelModifier(stratum, subLevel);
  return 2.2 + 0.48 * (stratum - 1) + mod.extraDrain;
}

export function maxStability(persistent: PersistentState): number {
  const base = 100 + 25 * persistent.upgrades.N02;
  const stratumBonus = persistent.strataCompleted[2] ? 1.2 : 1.0;
  return Math.round(base * stratumBonus);
}

export function playerBaseDamage(persistent: PersistentState): number {
  const n01Mult = Math.pow(1.3, persistent.upgrades.N01);
  const stratumBonus = persistent.strataCompleted[1] ? 1.25 : 1.0;
  return 5 * n01Mult * stratumBonus;
}

export function volatileExplosionDamage(
  stratum: StratumId,
  persistent: PersistentState,
  subLevel: SubLevel = 1
): number {
  const e3Bonus = persistent.strataCompleted[3] ? 1.15 : 1.0;
  return Math.round(
    (hpBase(stratum, subLevel) * 0.35 +
      playerBaseDamage(persistent) * (2.2 + 0.5 * persistent.upgrades.N07)) *
      e3Bonus
  );
}

export function critChance(persistent: PersistentState): number {
  const n05Bonus = 0.08 * persistent.upgrades.N05;
  const stratumBonus = persistent.strataCompleted[2] ? 0.12 : 0;
  return Math.min(0.75, n05Bonus + stratumBonus);
}

export function critMultiplier(persistent: PersistentState): number {
  return 2.0 + 0.35 * persistent.upgrades.N05;
}

export function explosionRadius(n07Level: number): number {
  return n07Level >= 4 ? 2 : 1;
}

export function blasterRadius(n07Level: number): number {
  return n07Level >= 3 ? 2 : 1;
}

export function droneStats(persistent: PersistentState): {
  count: number;
  hitsPerSec: number;
  damage: number;
  catalyst: boolean;
} {
  const count = persistent.upgrades.N09;
  const n10 = persistent.upgrades.N10;
  const dmgMult = 1 + 0.22 * n10;
  const spdMult = 1 + 0.14 * n10;
  const e3Bonus = persistent.strataCompleted[3] ? 1.15 : 1.0;
  const overdrive = speedMultiplier(persistent);
  return {
    count,
    hitsPerSec: 1.75 * spdMult * e3Bonus * overdrive,
    damage: playerBaseDamage(persistent) * 0.4 * dmgMult * e3Bonus,
    catalyst: persistent.upgrades.N11 >= 1,
  };
}

export function getUpgradeStatPreview(nodeId: NodeId, persistent: PersistentState): string {
  const lvl = persistent.upgrades[nodeId];
  const maxed = lvl >= UPGRADE_NODES[nodeId].maxLevel;
  const nextLvl = maxed ? lvl : lvl + 1;
  const clone: PersistentState = {
    ...persistent,
    upgrades: { ...persistent.upgrades, [nodeId]: nextLvl },
  };

  switch (nodeId) {
    case 'N01': {
      const cur = playerBaseDamage(persistent).toFixed(1);
      const nxt = playerBaseDamage(clone).toFixed(1);
      return maxed ? `DAÑO BASE: ${cur}` : `DAÑO BASE: ${cur} -> ${nxt}`;
    }
    case 'N02': {
      const cur = maxStability(persistent);
      const nxt = maxStability(clone);
      return maxed ? `ESTABILIDAD: ${cur}` : `ESTABILIDAD: ${cur} -> ${nxt}`;
    }
    case 'N03': {
      const cur = Math.round(salvageFactor(lvl) * 100);
      const nxt = Math.round(salvageFactor(nextLvl) * 100);
      return maxed ? `RESCATE: ${cur}%` : `RESCATE: ${cur}% -> ${nxt}%`;
    }
    case 'N04': {
      const cur = Math.round(descentStepBonus(lvl) * 100);
      const nxt = Math.round(descentStepBonus(nextLvl) * 100);
      return maxed ? `SALTO DESC.: +${cur}%` : `SALTO DESC.: +${cur}% -> +${nxt}%`;
    }
    case 'N05': {
      const curC = Math.round(critChance(persistent) * 100);
      const nxtC = Math.round(critChance(clone) * 100);
      return maxed
        ? `CRIT: ${curC}% (x${critMultiplier(persistent).toFixed(2)})`
        : `CRIT: ${curC}% -> ${nxtC}% (x${critMultiplier(clone).toFixed(2)})`;
    }
    case 'N06': {
      const curG = getGridDimensionsForState(persistent).label;
      const nxtG = getGridDimensionsForState(clone).label;
      return maxed ? `TALADRO ACTIVO (${curG})` : `GRID: ${curG} -> ${nxtG}`;
    }
    case 'N07': {
      const curB = Math.round((1 + 0.08 * lvl) * 100);
      const nxtB = Math.round((1 + 0.08 * nextLvl) * 100);
      const curG = getGridDimensionsForState(persistent).label;
      const nxtG = getGridDimensionsForState(clone).label;
      if (!maxed && curG !== nxtG) {
        return `CADENA: ${curB}% -> ${nxtB}% | GRID ${nxtG}`;
      }
      return maxed ? `CADENA BASE: ${curB}%` : `CADENA BASE: ${curB}% -> ${nxtB}%`;
    }
    case 'N08': {
      const rad = blasterRadius(persistent.upgrades.N07) * 2 + 1;
      return maxed ? `CARGAS ${rad}x${rad} ACTIVAS` : `DESBLOQUEA CARGAS ${rad}x${rad}`;
    }
    case 'N09': {
      const curG = getGridDimensionsForState(persistent).label;
      const nxtG = getGridDimensionsForState(clone).label;
      if (!maxed && curG !== nxtG) {
        return `DRONES: ${lvl}/4 -> ${nextLvl}/4 | GRID ${nxtG}`;
      }
      return maxed ? `DRONES ACTIVOS: ${lvl}/4` : `DRONES: ${lvl}/4 -> ${nextLvl}/4`;
    }
    case 'N10': {
      const cur = droneStats(persistent).damage.toFixed(1);
      const nxt = droneStats(clone).damage.toFixed(1);
      return maxed ? `DAÑO DRON: ${cur}` : `DAÑO DRON: ${cur} -> ${nxt}`;
    }
    case 'N11':
      return maxed ? 'CATALIZADOR ACTIVO (+)' : 'ONDA 35% EN CRUZ (+)';
    case 'N12': {
      const cur = Math.round((1 + 0.14 * lvl) * 100);
      const nxt = Math.round((1 + 0.14 * nextLvl) * 100);
      return maxed ? `VALOR MINA: ${cur}%` : `VALOR MINA: ${cur}% -> ${nxt}%`;
    }
    case 'N13': {
      const cur = Math.round((1 + 0.25 * lvl) * 100);
      const nxt = Math.round((1 + 0.25 * nextLvl) * 100);
      return maxed ? `POTENCIA GEODA: ${cur}%` : `POTENCIA GEODA: ${cur}% -> ${nxt}%`;
    }
    case 'N14':
      return maxed ? 'LLAVE ACTIVA EN E5-3' : 'DESBLOQUEA NÚCLEO EN E5-3';
    case 'N15':
      return maxed
        ? persistent.autoMineEnabled
          ? 'AUTO-PIC ACTIVO [A]'
          : 'AUTO-PIC PAUSADO [A]'
        : 'EXCAVA SIN PULSAR [A]';
  }
}

export function isToolUnlocked(toolId: ToolId, persistent: PersistentState): boolean {
  if (toolId === 'pickaxe') return true;
  if (toolId === 'sweeper') return persistent.upgrades.N06 >= 1;
  return persistent.upgrades.N08 >= 1;
}

export function isNodeUnlocked(nodeId: NodeId, persistent: PersistentState): boolean {
  const def = UPGRADE_NODES[nodeId];
  if (def.requiresStratum5 && persistent.maxStratumUnlocked < 5) {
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
