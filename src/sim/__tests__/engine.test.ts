import { describe, expect, it } from 'vitest';
import { isAnchorCell, isCoreCell } from '../board';
import { CORE_MAX_HP, GATE_QUOTA, TOOLS } from '../catalog';
import { playerBaseDamage } from '../economy';
import {
  buyUpgrade,
  createInitialPersistent,
  descendRun,
  extractRun,
  selectTool,
  startRun,
  stepRun,
} from '../engine';
import { PRNG } from '../prng';
import { deserializeSave, serializeSave } from '../save';

describe('simulation engine', () => {
  it('starts on 10x10 and spawns Core Sanctuary only in Zone 5-3', () => {
    const p = createInitialPersistent();
    const run1 = startRun(p, 1, 10);
    expect(run1.cols).toBe(10);
    expect(run1.rows).toBe(10);
    expect(run1.subLevel).toBe(1);
    expect(run1.tiles).toHaveLength(100);

    p.upgrades.N06 = 1;
    const run2 = startRun(p, 1, 10);
    expect(run2.cols).toBe(14);
    expect(run2.rows).toBe(11);
    expect(run2.tiles).toHaveLength(154);

    p.upgrades.N08 = 1;
    const run3 = startRun(p, 1, 10);
    expect(run3.cols).toBe(18);
    expect(run3.rows).toBe(13);
    expect(run3.tiles).toHaveLength(234);

    p.maxStratumUnlocked = 5;
    p.maxDepthUnlocked = 15;
    const run5_1 = startRun(p, 5, 42, 'pickaxe', 1);
    expect(run5_1.anchorsAlive).toBe(0);
    expect(run5_1.coreHp).toBe(0);

    const run5_3 = startRun(p, 5, 42, 'pickaxe', 3);
    expect(run5_3.cols).toBe(22);
    expect(run5_3.rows).toBe(14);
    expect(run5_3.subLevel).toBe(3);
    expect(run5_3.tiles).toHaveLength(308);
    expect(run5_3.anchorsAlive).toBe(4);
    expect(run5_3.coreHp).toBe(CORE_MAX_HP);

    const anchors = run5_3.tiles.filter((t) => t.type === 'anchor');
    const cores = run5_3.tiles.filter((t) => t.type === 'core');
    expect(anchors).toHaveLength(4);
    expect(cores).toHaveLength(4);
    for (const a of anchors) expect(isAnchorCell(a.col, a.row, run5_3.cols, run5_3.rows)).toBe(true);
    for (const c of cores) expect(isCoreCell(c.col, c.row, run5_3.cols, run5_3.rows)).toBe(true);
  });

  it('penalizes manual unstable hits and neutralizes unstable cleanly via explosions', () => {
    const p = createInitialPersistent();
    const run = startRun(p, 1, 7);
    const prng = new PRNG(7);

    const t0 = run.tiles[0];
    t0.type = 'unstable';
    t0.hp = 18;
    t0.maxHp = 18;

    const beforeE = run.stability;
    const eventsManual = stepRun(
      run,
      p,
      { pointerDown: true, pointerCol: 0, pointerRow: 0 },
      0.016,
      prng
    );
    expect(eventsManual.some((e) => e.type === 'unstable_penalty')).toBe(true);
    expect(run.stability).toBeLessThan(beforeE);

    p.upgrades.N08 = 1;
    const runBlaster = startRun(p, 1, 7, 'blaster');
    selectTool(runBlaster, p, 'blaster');
    runBlaster.toolCooldown = 0;
    const tUnstable = runBlaster.tiles[5 * runBlaster.cols + 5];
    tUnstable.type = 'unstable';
    tUnstable.hp = 16;
    tUnstable.maxHp = 16;
    tUnstable.sweetSpot = false;

    const bagBefore = runBlaster.bag;
    stepRun(runBlaster, p, { pointerDown: true, pointerCol: 5, pointerRow: 5 }, 0.016, prng);
    expect(runBlaster.charges).toHaveLength(1);
    const stabilityAfterPlant = runBlaster.stability;

    const explodeEvents = [];
    for (let i = 0; i < 8; i++) {
      explodeEvents.push(
        ...stepRun(runBlaster, p, { pointerDown: false, pointerCol: null, pointerRow: null }, 0.05, prng)
      );
    }
    expect(explodeEvents.some((e) => e.type === 'unstable_penalty')).toBe(false);
    const cleanBreak = explodeEvents.find(
      (e) => e.type === 'block_break' && e.col === 5 && e.row === 5
    );
    expect(cleanBreak).toBeDefined();
    if (cleanBreak && cleanBreak.type === 'block_break') {
      expect(cleanBreak.cleanUnstable).toBe(true);
      expect(cleanBreak.value).toBe(8);
    }
    expect(runBlaster.bag).toBeGreaterThan(bagBefore);
    expect(runBlaster.stability).toBeCloseTo(stabilityAfterPlant - 2.2 * 0.4, 4);
  });

  it('triggers chain reactions across adjacent volatile veins', () => {
    const p = createInitialPersistent();
    const run = startRun(p, 1, 99);
    const prng = new PRNG(99);

    const v1 = run.tiles[2 * run.cols + 2];
    const v2 = run.tiles[2 * run.cols + 3];
    v1.type = 'volatile';
    v1.hp = 4;
    v1.maxHp = 4;
    v2.type = 'volatile';
    v2.hp = 8;
    v2.maxHp = 8;

    stepRun(run, p, { pointerDown: true, pointerCol: 2, pointerRow: 2 }, 0.016, prng);
    expect(run.pendingExplosions).toHaveLength(1);

    stepRun(run, p, { pointerDown: false, pointerCol: null, pointerRow: null }, 0.08, prng);
    stepRun(run, p, { pointerDown: false, pointerCol: null, pointerRow: null }, 0.08, prng);
    expect(run.maxChainThisRun).toBeGreaterThanOrEqual(2);
  });

  it('damages the 2x2 Core only once per explosion and protects Core until N14', () => {
    const p = createInitialPersistent();
    p.maxStratumUnlocked = 5;
    p.maxDepthUnlocked = 15;
    p.upgrades.N08 = 1;
    const prng = new PRNG(21);

    // Sin N14 el Núcleo desvía los golpes
    const run5 = startRun(p, 5, 21, 'pickaxe', 3);
    const deflects = stepRun(run5, p, { pointerDown: true, pointerCol: 9, pointerRow: 5 }, 0.016, prng);
    expect(deflects.some((e) => e.type === 'core_deflect')).toBe(true);

    // Con N14 y 0 anclajes, una explosión 3x3 centrada en (10,6) golpea las 4 celdas del Núcleo, pero solo aplica daño 1 vez
    p.upgrades.N14 = 1;
    for (const t of run5.tiles) {
      if (t.type === 'anchor') {
        t.type = 'empty';
        t.hp = 0;
      }
    }
    run5.anchorsAlive = 0;
    run5.coreHp = CORE_MAX_HP;
    selectTool(run5, p, 'blaster');
    run5.toolCooldown = 0;

    stepRun(run5, p, { pointerDown: true, pointerCol: 10, pointerRow: 6 }, 0.016, prng);
    for (let i = 0; i < 8; i++) {
      stepRun(run5, p, { pointerDown: false, pointerCol: null, pointerRow: null }, 0.05, prng);
    }
    const expectedBlastDmg = Math.round(playerBaseDamage(p) * TOOLS.blaster.damageMult);
    expect(run5.coreHp).toBe(CORE_MAX_HP - expectedBlastDmg);

    // Victoria al romper el Núcleo con pico
    selectTool(run5, p, 'pickaxe');
    run5.coreHp = 5;
    run5.toolCooldown = 0;
    const breakEvents = stepRun(run5, p, { pointerDown: true, pointerCol: 10, pointerRow: 6 }, 0.016, prng);
    expect(breakEvents.some((e) => e.type === 'core_break')).toBe(true);
    expect(run5.coreVictoryTimer).not.toBeNull();

    for (let i = 0; i < 16; i++) {
      stepRun(run5, p, { pointerDown: false, pointerCol: null, pointerRow: null }, 0.1, prng);
    }
    expect(run5.ended).toBe(true);
    expect(run5.summary?.outcome).toBe('victory');
    expect(p.coreDefeated).toBe(true);
  });

  it('progresses through 3 sub-levels per zone and finishes E5-3 with maxed build', () => {
    const p = createInitialPersistent();
    const run = startRun(p, 1, 12);

    run.clearedCount = Math.ceil(run.totalBreakable * GATE_QUOTA);
    run.gateOpen = true;
    run.bag = 200;
    const desc1 = descendRun(run, p, 13);
    expect(desc1.descended).toBe(true);
    expect(run.stratum).toBe(1);
    expect(run.subLevel).toBe(2);
    expect(p.strataCompleted[1]).toBe(false);

    run.gateOpen = true;
    descendRun(run, p, 14);
    expect(run.subLevel).toBe(3);

    run.gateOpen = true;
    descendRun(run, p, 15);
    expect(run.stratum).toBe(2);
    expect(run.subLevel).toBe(1);
    expect(p.strataCompleted[1]).toBe(true);

    const ext = extractRun(run, p);
    expect(ext.summary.creditsEarned).toBe(Math.round(200 * 1.66));

    // Verificar viabilidad de derrota del Núcleo en E5-3 con build avanzada dentro de una jornada
    const maxP = createInitialPersistent();
    maxP.upgrades = {
      N01: 9,
      N02: 8,
      N03: 4,
      N04: 4,
      N05: 5,
      N06: 1,
      N07: 5,
      N08: 1,
      N09: 4,
      N10: 5,
      N11: 1,
      N12: 6,
      N13: 4,
      N14: 1,
      N15: 1,
    };
    maxP.strataCompleted = { 1: true, 2: true, 3: true, 4: true, 5: false };
    maxP.maxStratumUnlocked = 5;
    maxP.maxDepthUnlocked = 15;

    const runEnd = startRun(maxP, 5, 777, 'pickaxe', 3);
    const prng = new PRNG(777);
    for (let step = 0; step < 600 && !runEnd.ended; step++) {
      const target =
        runEnd.tiles.find((t) => t.type === 'anchor') ??
        runEnd.tiles.find((t) => t.type === 'core');
      stepRun(
        runEnd,
        maxP,
        {
          pointerDown: Boolean(target),
          pointerCol: target ? target.col : null,
          pointerRow: target ? target.row : null,
        },
        0.1,
        prng
      );
    }
    expect(runEnd.ended).toBe(true);
    expect(runEnd.summary?.outcome).toBe('victory');
  });

  it('delivers balanced Run 1 pacing without snowballing', () => {
    const p = createInitialPersistent();
    const run = startRun(p, 1, 101);
    const prng = new PRNG(101);

    for (let step = 0; step < 300 && !run.ended; step++) {
      if (run.stability <= 15) {
        break;
      }
      const target =
        run.tiles.find((t) => t.type === 'ore') ??
        run.tiles.find((t) => t.type === 'volatile') ??
        run.tiles.find((t) => t.type === 'rock');
      stepRun(
        run,
        p,
        {
          pointerDown: Boolean(target),
          pointerCol: target ? target.col : null,
          pointerRow: target ? target.row : null,
        },
        0.1,
        prng
      );
    }

    const { summary } = extractRun(run, p);
    expect(summary.creditsEarned).toBeGreaterThanOrEqual(80);
    expect(summary.creditsEarned).toBeLessThan(400);
    expect(buyUpgrade(p, 'N01').bought).toBe(true);
  });

  it('serializes v2 saves with N15/autoMine and migrates legacy v1 saves safely', () => {
    const p = createInitialPersistent();
    p.credits = 1234;
    p.upgrades.N01 = 6;
    p.upgrades.N15 = 1;
    p.autoMineEnabled = true;
    p.strataCompleted[1] = true;
    p.maxDepthUnlocked = 5;
    p.maxStratumUnlocked = 2;
    p.selectedStartStratum = 2;
    p.selectedStartSubLevel = 2;

    const raw = serializeSave(p);
    const restored = deserializeSave(raw);
    expect(restored).not.toBeNull();
    expect(restored?.saveVersion).toBe(2);
    expect(restored?.credits).toBe(1234);
    expect(restored?.upgrades.N01).toBe(6);
    expect(restored?.upgrades.N15).toBe(1);
    expect(restored?.autoMineEnabled).toBe(true);
    expect(restored?.maxDepthUnlocked).toBe(5);
    expect(restored?.maxStratumUnlocked).toBe(2);
    expect(restored?.selectedStartSubLevel).toBe(2);

    const legacyRaw = JSON.stringify({
      saveVersion: 1,
      credits: 900,
      upgrades: { N01: 3 },
      strataCompleted: { 1: true, 2: false, 3: false, 4: false },
      maxStratumUnlocked: 2,
      selectedStartStratum: 2,
    });
    const migrated = deserializeSave(legacyRaw);
    expect(migrated?.saveVersion).toBe(2);
    expect(migrated?.credits).toBe(900);
    expect(migrated?.upgrades.N01).toBe(3);
    expect(migrated?.upgrades.N15).toBe(0);
    expect(migrated?.autoMineEnabled).toBe(false);
    expect(migrated?.maxStratumUnlocked).toBe(2);
    expect(migrated?.maxDepthUnlocked).toBe(4);

    expect(deserializeSave('{bad json')).toBeNull();
  });
});
