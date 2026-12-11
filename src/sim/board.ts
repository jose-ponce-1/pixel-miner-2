import {
  CORE_MAX_HP,
  MAX_GRID_COLS,
  MAX_GRID_ROWS,
  STRATA,
  getSubLevelModifier,
  type DistributionBlock,
} from './catalog';
import { blockMaxHp, getGridDimensionsForState } from './economy';
import { PRNG } from './prng';
import type { BlockType, PersistentState, StratumId, SubLevel, Tile } from './types';

export interface SanctuaryBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
  coreCol: number;
  coreRow: number;
}

export function getSanctuaryBounds(cols = MAX_GRID_COLS, rows = MAX_GRID_ROWS): SanctuaryBounds {
  const left = Math.floor(cols / 2) - 2;
  const top = Math.floor(rows / 2) - 2;
  return {
    left,
    right: left + 3,
    top,
    bottom: top + 3,
    coreCol: left + 1,
    coreRow: top + 1,
  };
}

export function isCoreCell(col: number, row: number, cols = MAX_GRID_COLS, rows = MAX_GRID_ROWS): boolean {
  const b = getSanctuaryBounds(cols, rows);
  return (col === b.coreCol || col === b.coreCol + 1) && (row === b.coreRow || row === b.coreRow + 1);
}

export function isAnchorCell(col: number, row: number, cols = MAX_GRID_COLS, rows = MAX_GRID_ROWS): boolean {
  const b = getSanctuaryBounds(cols, rows);
  return (col === b.left || col === b.right) && (row === b.top || row === b.bottom);
}

export function isSanctuaryCell(col: number, row: number, cols = MAX_GRID_COLS, rows = MAX_GRID_ROWS): boolean {
  const b = getSanctuaryBounds(cols, rows);
  return col >= b.left && col <= b.right && row >= b.top && row <= b.bottom;
}

export function tileIndex(col: number, row: number, cols = MAX_GRID_COLS): number {
  return row * cols + col;
}

export function inBounds(col: number, row: number, cols = MAX_GRID_COLS, rows = MAX_GRID_ROWS): boolean {
  return col >= 0 && col < cols && row >= 0 && row < rows;
}

function getAdjustedDistribution(
  stratum: StratumId,
  subLevel: SubLevel,
  persistent: PersistentState
): Record<DistributionBlock, number> {
  const base = STRATA[stratum].distribution;
  const mod = getSubLevelModifier(stratum, subLevel);
  const oreBonus = 0.02 * persistent.upgrades.N12;
  const geodeMult = 1 + 0.35 * persistent.upgrades.N13;
  const geode = Math.min(0.16, (base.geode + mod.geodeDelta) * geodeMult);
  const ore = Math.min(0.42, base.ore + mod.oreDelta + oreBonus);
  const volatile = Math.min(0.22, base.volatile + mod.volatileDelta);
  const unstable = Math.min(0.24, base.unstable + mod.unstableDelta);
  const rock = Math.max(0.14, 1 - ore - volatile - geode - unstable);
  const sum = rock + ore + volatile + geode + unstable;
  return {
    rock: rock / sum,
    ore: ore / sum,
    volatile: volatile / sum,
    geode: geode / sum,
    unstable: unstable / sum,
  };
}

function rollBlockType(dist: Record<DistributionBlock, number>, prng: PRNG): BlockType {
  const r = prng.next();
  let acc = dist.rock;
  if (r < acc) return 'rock';
  acc += dist.ore;
  if (r < acc) return 'ore';
  acc += dist.volatile;
  if (r < acc) return 'volatile';
  acc += dist.geode;
  if (r < acc) return 'geode';
  return 'unstable';
}

export function assignSweetSpots(tiles: Tile[], count: number, prng: PRNG): void {
  for (const t of tiles) {
    t.sweetSpot = false;
  }
  const candidates = tiles.filter((t) => t.type === 'ore' || t.type === 'geode');
  for (let i = 0; i < count && candidates.length > 0; i++) {
    const idx = prng.int(0, candidates.length - 1);
    const chosen = candidates.splice(idx, 1)[0];
    chosen.sweetSpot = true;
  }
}

export function generateBoard(
  stratum: StratumId,
  persistent: PersistentState,
  prng: PRNG,
  subLevel: SubLevel = 1
): {
  tiles: Tile[];
  cols: number;
  rows: number;
  totalBreakable: number;
  coreHp: number;
  anchorsAlive: number;
} {
  const isFinalSanctuary = stratum === 5 && subLevel === 3;
  const { cols, rows } = getGridDimensionsForState(persistent, stratum);
  const dist = getAdjustedDistribution(stratum, subLevel, persistent);
  const tiles: Tile[] = [];
  let totalBreakable = 0;
  let anchorsAlive = 0;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      let type: BlockType;
      if (isFinalSanctuary && isSanctuaryCell(col, row, cols, rows)) {
        if (isAnchorCell(col, row, cols, rows)) {
          type = 'anchor';
          anchorsAlive++;
        } else if (isCoreCell(col, row, cols, rows)) {
          type = 'core';
        } else {
          type = (col + row) % 2 === 0 ? 'ore' : 'volatile';
        }
      } else {
        type = rollBlockType(dist, prng);
      }

      const hp = blockMaxHp(stratum, type, subLevel);
      if (type !== 'empty' && type !== 'core' && type !== 'anchor') {
        totalBreakable++;
      }
      tiles.push({
        col,
        row,
        type,
        hp,
        maxHp: hp,
        detonating: false,
        sweetSpot: false,
        hitCount: 0,
        variant: prng.int(0, 2) as 0 | 1 | 2,
      });
    }
  }

  const sweetCount = Math.max(2, Math.round((cols * rows) / 60));
  assignSweetSpots(tiles, sweetCount, prng);

  return {
    tiles,
    cols,
    rows,
    totalBreakable,
    coreHp: isFinalSanctuary ? CORE_MAX_HP : 0,
    anchorsAlive,
  };
}
