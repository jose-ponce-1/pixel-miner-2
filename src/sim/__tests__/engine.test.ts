import { describe, expect, it } from 'vitest';
import { isAnchorCell, isCoreCell } from '../board';
import { CORE_MAX_HP, GRID_COLS, GRID_ROWS } from '../catalog';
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
  it('generates 22x14 grid and Stratum 4 sanctuary with 4 anchors + core', () => {
    const p = createInitialPersistent();
    p.maxStratumUnlocked = 4;
    const run = startRun(p, 4, 42);
    expect(run.tiles).toHaveLength(GRID_COLS * GRID_ROWS);
    expect(run.anchorsAlive).toBe(4);
    expect(run.coreHp).toBe(CORE_MAX_HP);

    const anchors = run.tiles.filter((t) => t.type === 'anchor');
    const cores = run.tiles.filter((t) => t.type === 'core');
    expect(anchors).toHaveLength(4);
    expect(cores).toHaveLength(4);
    for (const a of anchors) expect(isAnchorCell(a.col, a.row)).toBe(true);
    for (const c of cores) expect(isCoreCell(c.col, c.row)).toBe(true);
  });

  it('penalizes manual unstable hits and neutralizes unstable cleanly via explosions/drones', () => {
    const p = createInitialPersistent();
    const run = startRun(p, 1, 7);
    const prng = new PRNG(7);

    // Forzar una celda unstable en (0,0) y una volatile en (1,0)
    const t0 = run.tiles[0];
    t0.type = 'unstable';
    t0.hp = 14;
    t0.maxHp = 14;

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

    // Ahora probar limpieza por carga sísmica en (5,5)
    p.upgrades.N08 = 1;
    selectTool(run, p, 'blaster');
    run.toolCooldown = 0;
    const tUnstable = run.tiles[5 * GRID_COLS + 5];
    tUnstable.type = 'unstable';
    tUnstable.hp = 14;
    tUnstable.maxHp = 14;
    tUnstable.sweetSpot = false;

    const bagBefore = run.bag;
    stepRun(run, p, { pointerDown: true, pointerCol: 5, pointerRow: 5 }, 0.016, prng);
    expect(run.charges).toHaveLength(1);
    const stabilityAfterPlant = run.stability;

    // Avanzar en pasos de 0.05s para detonar carga (0.35s)
    const explodeEvents = [];
    for (let i = 0; i < 8; i++) {
      explodeEvents.push(
        ...stepRun(run, p, { pointerDown: false, pointerCol: null, pointerRow: null }, 0.05, prng)
      );
    }
    // Solo drenaje pasivo, sin penalización de unstable
    expect(explodeEvents.some((e) => e.type === 'unstable_penalty')).toBe(false);
    const cleanBreak = explodeEvents.find(
      (e) => e.type === 'block_break' && e.col === 5 && e.row === 5
    );
    expect(cleanBreak).toBeDefined();
    if (cleanBreak && cleanBreak.type === 'block_break') {
      expect(cleanBreak.cleanUnstable).toBe(true);
      expect(cleanBreak.value).toBe(10);
    }
    expect(run.bag).toBeGreaterThan(bagBefore);
    expect(run.stability).toBeCloseTo(stabilityAfterPlant - 2.0 * 0.4, 4);
  });

  it('triggers chain reactions across adjacent volatile veins', () => {
    const p = createInitialPersistent();
    const run = startRun(p, 1, 99);
    const prng = new PRNG(99);

    const v1 = run.tiles[2 * GRID_COLS + 2];
    const v2 = run.tiles[2 * GRID_COLS + 3];
    v1.type = 'volatile';
    v1.hp = 4;
    v1.maxHp = 4;
    v2.type = 'volatile';
    v2.hp = 8;
    v2.maxHp = 8;

    stepRun(run, p, { pointerDown: true, pointerCol: 2, pointerRow: 2 }, 0.016, prng);
    expect(run.pendingExplosions).toHaveLength(1);

    // Primera detonación tras 0.12s -> rompe v2 y encola eslabón 2
    stepRun(run, p, { pointerDown: false, pointerCol: null, pointerRow: null }, 0.08, prng);
    stepRun(run, p, { pointerDown: false, pointerCol: null, pointerRow: null }, 0.08, prng);
    expect(run.maxChainThisRun).toBeGreaterThanOrEqual(2);
  });

  it('opens gate at 35% cleared, allows descent with multiplier and protects Core until N14', () => {
    const p = createInitialPersistent();
    p.maxStratumUnlocked = 4;
    const run = startRun(p, 1, 12);
    const prng = new PRNG(12);

    // Romper 110 bloques para superar el 35%
    run.clearedCount = Math.ceil(run.totalBreakable * 0.35);
    run.gateOpen = true;
    run.bag = 200;

    const desc = descendRun(run, p, 13);
    expect(desc.descended).toBe(true);
    expect(run.stratum).toBe(2);
    expect(run.descents).toBe(1);
    expect(p.strataCompleted[1]).toBe(true);

    const ext = extractRun(run, p);
    expect(ext.summary.creditsEarned).toBe(300);

    // En estrato 4 sin N14 el Núcleo desvía los golpes
    const run4 = startRun(p, 4, 21);
    const deflects = stepRun(run4, p, { pointerDown: true, pointerCol: 9, pointerRow: 5 }, 0.016, prng);
    expect(deflects.some((e) => e.type === 'core_deflect')).toBe(true);

    // Con N14 y 4 anclajes destruidos el Núcleo cae
    p.upgrades.N14 = 1;
    for (const t of run4.tiles) {
      if (t.type === 'anchor') {
        t.type = 'empty';
        t.hp = 0;
      }
    }
    run4.anchorsAlive = 0;
    run4.coreHp = 5;
    run4.toolCooldown = 0;
    const breakEvents = stepRun(run4, p, { pointerDown: true, pointerCol: 10, pointerRow: 6 }, 0.016, prng);
    expect(breakEvents.some((e) => e.type === 'core_break')).toBe(true);
    expect(run4.coreVictoryTimer).not.toBeNull();

    // Avanzar 1.5s para completar victoria
    stepRun(run4, p, { pointerDown: false, pointerCol: null, pointerRow: null }, 0.1, prng);
    for (let i = 0; i < 15; i++) {
      stepRun(run4, p, { pointerDown: false, pointerCol: null, pointerRow: null }, 0.1, prng);
    }
    expect(run4.ended).toBe(true);
    expect(run4.summary?.outcome).toBe('victory');
    expect(p.coreDefeated).toBe(true);
  });

  it('delivers fast initial pacing in Run 1 so N01 and N02 are affordable immediately', () => {
    const p = createInitialPersistent();
    const run = startRun(p, 1, 101);
    const prng = new PRNG(101);

    // Simular jugador activo apuntando siempre a menas o rocas disponibles durante 35s
    for (let step = 0; step < 350 && !run.ended; step++) {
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
    expect(summary.creditsEarned).toBeGreaterThanOrEqual(135);
    expect(buyUpgrade(p, 'N01').bought).toBe(true);
    expect(buyUpgrade(p, 'N02').bought).toBe(true);
  });

  it('serializes and deserializes save data safely', () => {
    const p = createInitialPersistent();
    p.credits = 1234;
    p.upgrades.N01 = 3;
    p.strataCompleted[1] = true;
    p.maxStratumUnlocked = 2;

    const raw = serializeSave(p);
    const restored = deserializeSave(raw);
    expect(restored).not.toBeNull();
    expect(restored?.credits).toBe(1234);
    expect(restored?.upgrades.N01).toBe(3);
    expect(restored?.maxStratumUnlocked).toBe(2);
    expect(deserializeSave('{bad json')).toBeNull();
  });
});
