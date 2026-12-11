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
  getNodeCost,
  hpBase,
  isNodeUnlocked,
  maxStability,
  playerBaseDamage,
  roundNice,
  salvageFactor,
} from '../economy';
import { createInitialPersistent } from '../engine';

describe('economy formulas', () => {
  it('computes exact stratum base HP and rock values', () => {
    expect([1, 2, 3, 4].map((s) => hpBase(s as 1 | 2 | 3 | 4))).toEqual([12, 34, 94, 263]);
    expect([1, 2, 3, 4].map((s) => baseRockValue(s as 1 | 2 | 3 | 4))).toEqual([2, 7, 25, 86]);
    expect(blockMaxHp(1, 'ore')).toBe(19);
    expect(blockMaxHp(4, 'core')).toBe(3500);
    expect(blockMaxHp(4, 'anchor')).toBe(800);
  });

  it('rounds upgrade costs cleanly with roundNice', () => {
    expect(roundNice(60)).toBe(60);
    expect(roundNice(129)).toBe(130);
    expect(roundNice(1380)).toBe(1400);
    expect(roundNice(16240)).toBe(16000);
    expect(getNodeCost('N01', 0)).toBe(60);
    expect(getNodeCost('N01', 1)).toBe(130);
    expect(getNodeCost('N06', 0)).toBe(850);
    expect(getNodeCost('N14', 0)).toBe(45000);
  });

  it('calculates chain, descent and salvage multipliers accurately', () => {
    expect(chainMultiplier(1, 0)).toBeCloseTo(1.0);
    expect(chainMultiplier(3, 0)).toBeCloseTo(1.3225);
    expect(chainMultiplier(20, 4)).toBe(4.0);

    expect(descentMultiplier(0, 0)).toBe(1);
    expect(descentMultiplier(1, 0)).toBeCloseTo(1.5);
    expect(descentMultiplier(2, 0)).toBeCloseTo(2.25);
    expect(descentMultiplier(3, 0)).toBeCloseTo(3.375);

    expect(salvageFactor(0)).toBeCloseTo(0.35);
    expect(salvageFactor(3)).toBeCloseTo(0.65);

    const p = createInitialPersistent();
    expect(consolidateCredits(200, 1, 'extract', p)).toBe(300);
    expect(consolidateCredits(200, 0, 'collapse', p)).toBe(70);
  });

  it('enforces the 14-node upgrade tree prerequisites and bonuses', () => {
    expect(NODE_IDS).toHaveLength(14);
    const p = createInitialPersistent();
    expect(isNodeUnlocked('N01', p)).toBe(true);
    expect(isNodeUnlocked('N02', p)).toBe(false);
    expect(isNodeUnlocked('N14', p)).toBe(false);

    p.credits = 100;
    expect(canBuyNode('N01', p)).toBe(true);
    p.upgrades.N01 = 1;
    expect(isNodeUnlocked('N02', p)).toBe(true);
    expect(isNodeUnlocked('N05', p)).toBe(true);
    expect(isNodeUnlocked('N12', p)).toBe(true);
    expect(isNodeUnlocked('N09', p)).toBe(false);

    p.upgrades.N01 = 2;
    expect(isNodeUnlocked('N09', p)).toBe(true);
    expect(playerBaseDamage(p)).toBe(9);

    p.upgrades.N02 = 3;
    p.strataCompleted[2] = true;
    expect(maxStability(p)).toBe(Math.round((100 + 60) * 1.2));

    p.strataCompleted[3] = true;
    expect(blockValue(1, 'ore', p)).toBe(Math.round(2 * 8 * 1.35));

    // N14 requiere E4 + N08 + N09 Nv2
    p.upgrades.N08 = 1;
    p.upgrades.N09 = 2;
    p.maxStratumUnlocked = 3;
    expect(isNodeUnlocked('N14', p)).toBe(false);
    p.maxStratumUnlocked = 4;
    expect(isNodeUnlocked('N14', p)).toBe(true);
    expect(UPGRADE_NODES.N14.c0).toBe(45000);
  });
});
