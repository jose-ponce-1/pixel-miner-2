import {
  CORE_MAX_HP,
  GRID_COLS,
  GRID_ROWS,
  STRATA,
  type DistributionBlock,
} from './catalog';
import { blockMaxHp } from './economy';
import { PRNG } from './prng';
import type { BlockType, PersistentState, StratumId, Tile } from './types';

export const SANCTUARY_COLS = [9, 10, 11, 12] as const;
export const SANCTUARY_ROWS = [5, 6, 7, 8] as const;

export function isCoreCell(col: number, row: number): boolean {
  return (col === 10 || col === 11) && (row === 6 || row === 7);
}

export function isAnchorCell(col: number, row: number): boolean {
  return (col === 9 || col === 12) && (row === 5 || row === 8);
}

export function isSanctuaryCell(col: number, row: number): boolean {
  return col >= 9 && col <= 12 && row >= 5 && row <= 8;
}

export function tileIndex(col: number, row: number): number {
  return row * GRID_COLS + col;
}

export function inBounds(col: number, row: number): boolean {
  return col >= 0 && col < GRID_COLS && row >= 0 && row < GRID_ROWS;
}

function getAdjustedDistribution(
  stratum: StratumId,
  persistent: PersistentState
): Record<DistributionBlock, number> {
  const base = STRATA[stratum].distribution;
  const oreBonus = 0.04 * persistent.upgrades.N12;
  const geodeMult = 1 + 0.5 * persistent.upgrades.N13;
  const geode = Math.min(0.14, base.geode * geodeMult);
  const ore = Math.min(0.4, base.ore + oreBonus);
  const volatile = base.volatile;
  const unstable = base.unstable;
  const rock = Math.max(0.15, 1 - ore - volatile - geode - unstable);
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
  prng: PRNG
): { tiles: Tile[]; totalBreakable: number; coreHp: number; anchorsAlive: number } {
  const dist = getAdjustedDistribution(stratum, persistent);
  const tiles: Tile[] = [];
  let totalBreakable = 0;
  let anchorsAlive = 0;

  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      let type: BlockType;
      if (stratum === 4 && isSanctuaryCell(col, row)) {
        if (isAnchorCell(col, row)) {
          type = 'anchor';
          anchorsAlive++;
        } else if (isCoreCell(col, row)) {
          type = 'core';
        } else {
          type = (col + row) % 2 === 0 ? 'ore' : 'volatile';
        }
      } else {
        type = rollBlockType(dist, prng);
      }

      const hp = blockMaxHp(stratum, type);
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
      });
    }
  }

  assignSweetSpots(tiles, 3, prng);

  return {
    tiles,
    totalBreakable,
    coreHp: stratum === 4 ? CORE_MAX_HP : 0,
    anchorsAlive,
  };
}
