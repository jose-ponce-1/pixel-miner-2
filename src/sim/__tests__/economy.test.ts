import { describe, expect, it } from 'vitest';
import { NODE_IDS, UPGRADE_NODES } from '../catalog';
import {
  baseRockValue,
  blockMaxHp,
  blockValue,
  canBuyNode,
  chainMultiplier,
  consolidateCredits,
  descentMultiplier,
  descentRecoveryRatio,
  droneStats,
  fromDepthIndex,
  getGridDimensionsForState,
  getMaxUnlockedSubLevelForStratum,
  getNodeCost,
  hpBase,
  isNodeUnlocked,
  maxStability,
  playerBaseDamage,
  roundNice,
  salvageFactor,
  toDepthIndex,
  volatileExplosionDamage,
} from '../economy';
import { createInitialPersistent } from '../engine';

describe('economy formulas', () => {
  it('computes 5x3 zone/sub-level base HP and strictly monotonic rock values', () => {
    expect([1, 2, 3, 4, 5].map((s) => hpBase(s as 1 | 2 | 3 | 4 | 5, 1))).toEqual([
      15, 42, 120, 340, 960,
    ]);
    expect(hpBase(1, 2)).toBe(22);
    expect(hpBase(1, 3)).toBe(32);

    expect([1, 2, 3, 4, 5].map((s) => baseRockValue(s as 1 | 2 | 3 | 4 | 5, 1))).toEqual([
      2, 6, 15, 36, 84,
    ]);
    expect(baseRockValue(1, 3)).toBe(4);
    expect(baseRockValue(5, 3)).toBe(150);

    expect(blockMaxHp(1, 'ore', 1)).toBe(24);
    expect(blockMaxHp(5, 'core', 3)).toBe(22000);
    expect(blockMaxHp(5, 'anchor', 3)).toBe(5500);
  });

  it('converts 15-depth indices and unlocked sub-levels accurately', () => {
    expect(toDepthIndex(1, 1)).toBe(1);
    expect(toDepthIndex(1, 3)).toBe(3);
    expect(toDepthIndex(2, 1)).toBe(4);
    expect(toDepthIndex(5, 3)).toBe(15);

    expect(fromDepthIndex(1)).toEqual({ stratum: 1, subLevel: 1 });
    expect(fromDepthIndex(4)).toEqual({ stratum: 2, subLevel: 1 });
    expect(fromDepthIndex(15)).toEqual({ stratum: 5, subLevel: 3 });

    const p = createInitialPersistent();
    expect(getMaxUnlockedSubLevelForStratum(p, 1)).toBe(1);
    expect(getMaxUnlockedSubLevelForStratum(p, 2)).toBe(0);

    p.maxDepthUnlocked = 5;
    p.maxStratumUnlocked = 2;
    expect(getMaxUnlockedSubLevelForStratum(p, 1)).toBe(3);
    expect(getMaxUnlockedSubLevelForStratum(p, 2)).toBe(2);
    expect(getMaxUnlockedSubLevelForStratum(p, 3)).toBe(0);
  });

  it('rounds upgrade costs cleanly with roundNice', () => {
    expect(roundNice(60)).toBe(60);
    expect(roundNice(129)).toBe(130);
    expect(roundNice(1380)).toBe(1400);
    expect(roundNice(16240)).toBe(16000);
    expect(getNodeCost('N01', 0)).toBe(80);
    expect(getNodeCost('N01', 1)).toBe(200);
    expect(getNodeCost('N06', 0)).toBe(1600);
    expect(getNodeCost('N14', 0)).toBe(420000);
    expect(getNodeCost('N15', 0)).toBe(350);
  });

  it('calculates capped multipliers, diminishing descent recovery, and nerfed drones', () => {
    expect(chainMultiplier(1, 0)).toBeCloseTo(1.0);
    expect(chainMultiplier(3, 0)).toBeCloseTo(1.21);
    expect(chainMultiplier(20, 5)).toBe(2.0);

    expect(descentMultiplier(0, 0)).toBe(1);
    expect(descentMultiplier(1, 0)).toBeCloseTo(1.22);
    expect(descentMultiplier(2, 0)).toBeCloseTo(1.44);
    expect(descentMultiplier(20, 4)).toBe(3.5);

    expect(descentRecoveryRatio(0, 0)).toBeCloseTo(0.18);
    expect(descentRecoveryRatio(0, 1)).toBeCloseTo(0.1296);
    expect(descentRecoveryRatio(0, 10)).toBeCloseTo(0.06);

    expect(salvageFactor(0)).toBeCloseTo(0.35);
    expect(salvageFactor(3)).toBeCloseTo(0.65);

    const p = createInitialPersistent();
    expect(consolidateCredits(200, 1, 'extract', p)).toBe(244);
    expect(consolidateCredits(200, 0, 'collapse', p)).toBe(70);
    expect(volatileExplosionDamage(1, p, 1)).toBe(16);

    p.upgrades.N09 = 2;
    expect(droneStats(p)).toEqual({
      count: 2,
      hitsPerSec: 1.75,
      damage: 2.0,
      catalyst: false,
    });
  });

  it('scales grid dimensions across progression tiers and Zone 5', () => {
    const p = createInitialPersistent();
    expect(getGridDimensionsForState(p, 1)).toEqual({ tier: 1, cols: 10, rows: 10, label: '10x10' });

    p.upgrades.N06 = 1;
    expect(getGridDimensionsForState(p, 1)).toEqual({ tier: 2, cols: 14, rows: 11, label: '14x11' });

    p.upgrades.N07 = 2;
    expect(getGridDimensionsForState(p, 2)).toEqual({ tier: 3, cols: 18, rows: 13, label: '18x13' });

    p.upgrades.N08 = 1;
    p.upgrades.N09 = 2;
    expect(getGridDimensionsForState(p, 1)).toEqual({ tier: 4, cols: 22, rows: 14, label: '22x14' });

    const pFresh = createInitialPersistent();
    expect(getGridDimensionsForState(pFresh, 5)).toEqual({ tier: 4, cols: 22, rows: 14, label: '22x14' });
  });

  it('enforces the 15-node upgrade tree prerequisites including N15 Auto-Mine', () => {
    expect(NODE_IDS).toHaveLength(15);
    const p = createInitialPersistent();
    expect(isNodeUnlocked('N01', p)).toBe(true);
    expect(isNodeUnlocked('N02', p)).toBe(false);
    expect(isNodeUnlocked('N14', p)).toBe(false);
    expect(isNodeUnlocked('N15', p)).toBe(false);

    p.credits = 100;
    expect(canBuyNode('N01', p)).toBe(true);
    p.upgrades.N01 = 1;
    expect(isNodeUnlocked('N02', p)).toBe(true);
    expect(isNodeUnlocked('N05', p)).toBe(true);
    expect(isNodeUnlocked('N12', p)).toBe(true);
    expect(isNodeUnlocked('N15', p)).toBe(true);
    expect(isNodeUnlocked('N09', p)).toBe(false);

    p.upgrades.N01 = 2;
    expect(isNodeUnlocked('N09', p)).toBe(true);
    expect(playerBaseDamage(p)).toBeCloseTo(8.45);

    p.upgrades.N02 = 3;
    p.strataCompleted[2] = true;
    expect(maxStability(p)).toBe(Math.round((100 + 75) * 1.2));

    p.strataCompleted[4] = true;
    expect(blockValue(1, 'ore', p)).toBe(Math.round(2 * 5 * 1.25));

    // N14 requiere E5 + N08 + N09 Nv2
    p.upgrades.N08 = 1;
    p.upgrades.N09 = 2;
    p.maxStratumUnlocked = 4;
    expect(isNodeUnlocked('N14', p)).toBe(false);
    p.maxStratumUnlocked = 5;
    expect(isNodeUnlocked('N14', p)).toBe(true);
    expect(UPGRADE_NODES.N14.c0).toBe(420000);
  });
});
