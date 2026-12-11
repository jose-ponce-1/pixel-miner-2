import {
  assignSweetSpots,
  generateBoard,
  getSanctuaryBounds,
  inBounds,
  isSanctuaryCell,
  tileIndex,
} from './board';
import {
  CHAIN_FUSE_TIME,
  CHARGE_FUSE_TIME,
  CORE_MAX_HP,
  CORE_PULSE_INTERVAL,
  CORE_VICTORY_DELAY,
  GRID_COLS,
  GRID_ROWS,
  MAX_ACTIVE_CHARGES,
  TOOLS,
  TOTAL_DEPTHS,
  UPGRADE_NODES,
  VOLATILE_FUSE_TIME,
  getSubLevelModifier,
} from './catalog';
import {
  blasterRadius,
  blockMaxHp,
  blockValue,
  canBuyNode,
  chainMultiplier,
  consolidateCredits,
  critChance,
  critMultiplier,
  descentMultiplier,
  descentRecoveryRatio,
  droneStats,
  explosionRadius,
  fromDepthIndex,
  getNodeCost,
  isToolUnlocked,
  maxStability,
  passiveDrain,
  playerBaseDamage,
  salvageFactor,
  speedMultiplier,
  toDepthIndex,
  unstableMitigation,
  volatileExplosionDamage,
} from './economy';
import { PRNG } from './prng';
import type {
  BlockType,
  DamageSource,
  Drone,
  GeodeEffect,
  NodeId,
  PersistentState,
  RunInput,
  RunState,
  RunSummary,
  SimEvent,
  StratumId,
  SubLevel,
  Tile,
  ToolId,
} from './types';

export function createInitialPersistent(): PersistentState {
  return {
    saveVersion: 2,
    credits: 0,
    upgrades: {
      N01: 0,
      N02: 0,
      N03: 0,
      N04: 0,
      N05: 0,
      N06: 0,
      N07: 0,
      N08: 0,
      N09: 0,
      N10: 0,
      N11: 0,
      N12: 0,
      N13: 0,
      N14: 0,
      N15: 0,
    },
    strataCompleted: {
      1: false,
      2: false,
      3: false,
      4: false,
      5: false,
    },
    maxDepthUnlocked: 1,
    maxStratumUnlocked: 1,
    selectedStartStratum: 1,
    selectedStartSubLevel: 1,
    coreDefeated: false,
    overdriveEnabled: false,
    autoMineEnabled: false,
    muted: false,
    stats: {
      playTimeSec: 0,
      runsCompleted: 0,
      totalBlocksBroken: 0,
      totalCreditsEarned: 0,
      maxChain: 0,
    },
    lastRunSummary: null,
  };
}

function spawnDrones(persistent: PersistentState, cols: number, rows: number): Drone[] {
  const { count } = droneStats(persistent);
  const drones: Drone[] = [];
  for (let i = 0; i < count; i++) {
    drones.push({
      id: i + 1,
      x: cols / 2 + (i - 1) * 1.5,
      y: rows / 2 + (i % 2 === 0 ? -1.5 : 1.5),
      vx: 0,
      vy: 0,
      targetCol: -1,
      targetRow: -1,
      attackCooldown: 0.25 * i,
    });
  }
  return drones;
}

export function startRun(
  persistent: PersistentState,
  stratum: StratumId,
  seed: number,
  preferredTool: ToolId = 'pickaxe',
  subLevel: SubLevel = 1
): RunState {
  const prng = new PRNG(seed);
  const maxAllowedDepth = Math.max(
    persistent.maxDepthUnlocked,
    toDepthIndex(persistent.maxStratumUnlocked, 1)
  );
  const requestedDepth = toDepthIndex(stratum, subLevel);
  const safeDepth = Math.min(requestedDepth, maxAllowedDepth);
  const { stratum: safeStratum, subLevel: safeSubLevel } = fromDepthIndex(safeDepth);

  const board = generateBoard(safeStratum, persistent, prng, safeSubLevel);
  const maxE = maxStability(persistent);
  const activeTool = isToolUnlocked(preferredTool, persistent) ? preferredTool : 'pickaxe';
  const isFinalSanctuary = safeStratum === 5 && safeSubLevel === 3;

  return {
    tiles: board.tiles,
    cols: board.cols,
    rows: board.rows,
    stratum: safeStratum,
    subLevel: safeSubLevel,
    descents: 0,
    stability: maxE,
    maxStability: maxE,
    bag: 0,
    clearedCount: 0,
    totalBreakable: board.totalBreakable,
    gateOpen: false,
    frenzyTimer: 0,
    toolCooldown: 0,
    pickaxeStreak: 0,
    sweetSpotTimer: 2.5,
    corePulseTimer: CORE_PULSE_INTERVAL,
    coreHp: board.coreHp,
    coreMaxHp: isFinalSanctuary ? CORE_MAX_HP : 0,
    anchorsAlive: board.anchorsAlive,
    charges: [],
    nextChargeId: 1,
    pendingExplosions: [],
    drones: spawnDrones(persistent, board.cols, board.rows),
    activeTool,
    lastPointerCol: null,
    lastPointerRow: null,
    dragDirX: 1,
    dragDirY: 0,
    oreComboCount: 0,
    oreComboTimer: 0,
    runTime: 0,
    blocksBrokenThisRun: 0,
    maxChainThisRun: 0,
    coreVictoryTimer: null,
    ended: false,
    summary: null,
  };
}

export function buyUpgrade(
  persistent: PersistentState,
  nodeId: NodeId
): { bought: boolean; event: SimEvent | null } {
  if (!canBuyNode(nodeId, persistent)) {
    return { bought: false, event: null };
  }
  const current = persistent.upgrades[nodeId];
  const cost = getNodeCost(nodeId, current);
  persistent.credits -= cost;
  persistent.upgrades[nodeId] = current + 1;

  if (persistent.upgrades[nodeId] > UPGRADE_NODES[nodeId].maxLevel) {
    persistent.upgrades[nodeId] = UPGRADE_NODES[nodeId].maxLevel;
  }

  return {
    bought: true,
    event: {
      type: 'upgrade_buy',
      nodeId,
      newLevel: persistent.upgrades[nodeId],
      cost,
    },
  };
}

function getTile(run: RunState, col: number, row: number): Tile | null {
  if (!inBounds(col, row, run.cols, run.rows)) return null;
  return run.tiles[tileIndex(col, row, run.cols)];
}

function checkGateOpen(run: RunState, events: SimEvent[]): void {
  if (run.gateOpen) return;
  if (run.totalBreakable <= 0) return;
  const quota = getSubLevelModifier(run.stratum, run.subLevel).gateQuota;
  const quotaMet = run.clearedCount / run.totalBreakable >= quota;
  const isFinalSanctuary = run.stratum === 5 && run.subLevel === 3;
  if (!isFinalSanctuary && quotaMet) {
    run.gateOpen = true;
    events.push({ type: 'gate_open', stratum: run.stratum, subLevel: run.subLevel });
  } else if (isFinalSanctuary && quotaMet && run.anchorsAlive === 0) {
    run.gateOpen = true;
    events.push({ type: 'gate_open', stratum: 5, subLevel: 3 });
  }
}

function applyGeodeEffect(
  run: RunState,
  persistent: PersistentState,
  tile: Tile,
  prng: PRNG,
  events: SimEvent[]
): void {
  const power = 1 + 0.25 * persistent.upgrades.N13;
  const effects: GeodeEffect[] = ['gems', 'air', 'frenzy', 'quake'];
  const effect = prng.pick(effects);

  if (effect === 'gems') {
    const bonus = Math.round(
      blockValue(run.stratum, 'rock', persistent, false, run.subLevel) * 12 * power
    );
    run.bag += bonus;
    events.push({ type: 'geode', col: tile.col, row: tile.row, effect, amount: bonus });
    return;
  }

  if (effect === 'air') {
    const heal = Math.round(run.maxStability * Math.min(0.22, 0.12 * power));
    run.stability = Math.min(run.maxStability, run.stability + heal);
    events.push({ type: 'geode', col: tile.col, row: tile.row, effect, amount: heal });
    return;
  }

  if (effect === 'frenzy') {
    const duration = 5.0 * power;
    run.frenzyTimer = Math.max(run.frenzyTimer, duration);
    events.push({ type: 'geode', col: tile.col, row: tile.row, effect, amount: duration });
    return;
  }

  // quake: -45% HP (escalado hasta 75%) en 5x5
  const ratio = Math.min(0.75, 0.45 * power);
  let hitCount = 0;
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      if (dc === 0 && dr === 0) continue;
      const target = getTile(run, tile.col + dc, tile.row + dr);
      if (!target || target.type === 'empty') continue;
      if (target.type === 'core' || target.type === 'anchor') continue;
      const dmg = Math.max(1, Math.round(target.maxHp * ratio));
      damageTile(run, persistent, target, dmg, 'quake', false, 1, prng, events);
      hitCount++;
    }
  }
  events.push({ type: 'geode', col: tile.col, row: tile.row, effect, amount: hitCount });
}

function damageTile(
  run: RunState,
  persistent: PersistentState,
  tile: Tile,
  rawDamage: number,
  source: DamageSource,
  isCrit: boolean,
  chainStep: number,
  prng: PRNG,
  events: SimEvent[]
): boolean {
  if (tile.type === 'empty') return false;

  // Protección del Núcleo y Anclajes en Zona 5-3
  if (tile.type === 'anchor' && persistent.upgrades.N14 < 1) {
    events.push({ type: 'core_deflect', col: tile.col, row: tile.row, reason: 'locked' });
    return false;
  }
  if (tile.type === 'core') {
    if (persistent.upgrades.N14 < 1) {
      events.push({ type: 'core_deflect', col: tile.col, row: tile.row, reason: 'locked' });
      return false;
    }
    if (run.anchorsAlive > 0) {
      events.push({ type: 'core_deflect', col: tile.col, row: tile.row, reason: 'shielded' });
      return false;
    }
  }

  const dmg = Math.max(1, Math.round(rawDamage));
  const blockType = tile.type;
  tile.hitCount++;

  // Penalización manual al golpear Roca Inestable
  if (blockType === 'unstable' && (source === 'pickaxe' || source === 'sweeper')) {
    const mit = unstableMitigation(persistent.upgrades.N03);
    const hitPenalty = 2 * mit;
    run.stability = Math.max(0, run.stability - hitPenalty);
    events.push({
      type: 'unstable_penalty',
      col: tile.col,
      row: tile.row,
      energyLost: hitPenalty,
      broken: false,
    });
  }

  events.push({
    type: 'hit',
    col: tile.col,
    row: tile.row,
    blockType,
    damage: dmg,
    crit: isCrit,
    source,
  });

  // El Núcleo comparte una barra de HP entre sus 4 celdas
  if (blockType === 'core') {
    run.coreHp = Math.max(0, run.coreHp - dmg);
    for (const t of run.tiles) {
      if (t.type === 'core') {
        t.hp = run.coreHp;
      }
    }
    if (run.coreHp <= 0 && run.coreVictoryTimer === null) {
      const coreCredits = blockValue(5, 'core', persistent, false, 3);
      run.bag += coreCredits;
      run.blocksBrokenThisRun += 4;
      for (const t of run.tiles) {
        if (t.type === 'core') {
          t.type = 'empty';
          t.hp = 0;
        }
      }
      run.coreVictoryTimer = CORE_VICTORY_DELAY;
      events.push({
        type: 'core_break',
        col: tile.col,
        row: tile.row,
        bonusCredits: coreCredits,
      });
    }
    return true;
  }

  tile.hp -= dmg;
  if (tile.hp > 0) {
    return true;
  }

  // Bloque destruido
  tile.hp = 0;
  const wasSweetSpot = tile.sweetSpot;
  tile.sweetSpot = false;
  tile.type = 'empty';

  if (blockType === 'anchor') {
    run.anchorsAlive = Math.max(0, run.anchorsAlive - 1);
    const val = blockValue(5, 'anchor', persistent, false, 3);
    run.bag += val;
    run.blocksBrokenThisRun++;
    events.push({
      type: 'block_break',
      col: tile.col,
      row: tile.row,
      blockType,
      value: val,
      source,
      oreCombo: 0,
      cleanUnstable: false,
      chainStep: 0,
    });
    if (run.anchorsAlive === 0) {
      events.push({ type: 'core_shield_break' });
    }
    checkGateOpen(run, events);
    return true;
  }

  run.clearedCount++;
  run.blocksBrokenThisRun++;

  const cleanUnstable =
    blockType === 'unstable' &&
    source !== 'pickaxe' &&
    source !== 'sweeper';

  if (blockType === 'unstable' && !cleanUnstable) {
    const mit = unstableMitigation(persistent.upgrades.N03);
    const breakPenalty = 12 * mit;
    run.stability = Math.max(0, run.stability - breakPenalty);
    events.push({
      type: 'unstable_penalty',
      col: tile.col,
      row: tile.row,
      energyLost: breakPenalty,
      broken: true,
    });
  }

  // Valor del bloque
  let val = blockValue(run.stratum, blockType, persistent, cleanUnstable, run.subLevel);
  if (source === 'explosion') {
    const cMult = chainMultiplier(chainStep, persistent.upgrades.N07);
    val = Math.round(val * cMult);
  }
  if (wasSweetSpot) {
    val = Math.round(val * 1.25);
  }
  run.bag += val;

  // Racha de menas (< 1.5 s)
  let oreCombo = 0;
  if (blockType === 'ore') {
    run.oreComboCount = run.oreComboTimer > 0 ? run.oreComboCount + 1 : 1;
    run.oreComboTimer = 1.5;
    oreCombo = run.oreComboCount;
  }

  events.push({
    type: 'block_break',
    col: tile.col,
    row: tile.row,
    blockType,
    value: val,
    source,
    oreCombo,
    cleanUnstable,
    chainStep: source === 'explosion' ? chainStep : 0,
  });

  if (blockType === 'volatile' && !tile.detonating) {
    tile.detonating = true;
    const nextChain = source === 'explosion' || source === 'charge' ? chainStep + 1 : 1;
    run.maxChainThisRun = Math.max(run.maxChainThisRun, nextChain);
    run.pendingExplosions.push({
      col: tile.col,
      row: tile.row,
      timer: nextChain > 1 ? CHAIN_FUSE_TIME : VOLATILE_FUSE_TIME,
      chainStep: nextChain,
      radius: explosionRadius(persistent.upgrades.N07),
      damage: volatileExplosionDamage(run.stratum, persistent, run.subLevel),
      source: 'explosion',
    });
  } else if (blockType === 'geode') {
    applyGeodeEffect(run, persistent, tile, prng, events);
  }

  checkGateOpen(run, events);
  return true;
}

function getSweeperTargets(run: RunState, persistent: PersistentState, col: number, row: number): Tile[] {
  const coords: Array<[number, number]> = [[col, row]];
  if (persistent.upgrades.N07 >= 2) {
    coords.push([col + 1, row], [col - 1, row], [col, row + 1], [col, row - 1]);
  } else {
    const dx = run.dragDirX;
    const dy = run.dragDirY;
    if (Math.abs(dx) >= Math.abs(dy)) {
      const stepX = dx >= 0 ? 1 : -1;
      coords.push([col + stepX, row], [col, row - 1]);
    } else {
      const stepY = dy >= 0 ? 1 : -1;
      coords.push([col, row + stepY], [col + 1, row]);
    }
  }
  const result: Tile[] = [];
  for (const [c, r] of coords) {
    const t = getTile(run, c, r);
    if (t && t.type !== 'empty') {
      result.push(t);
    }
  }
  return result;
}

function handlePlayerTool(
  run: RunState,
  persistent: PersistentState,
  input: RunInput,
  prng: PRNG,
  events: SimEvent[]
): void {
  if (input.pointerCol !== null && input.pointerRow !== null) {
    if (run.lastPointerCol !== null && run.lastPointerRow !== null) {
      const dx = input.pointerCol - run.lastPointerCol;
      const dy = input.pointerRow - run.lastPointerRow;
      if (dx !== 0 || dy !== 0) {
        run.dragDirX = dx;
        run.dragDirY = dy;
      }
    }
    run.lastPointerCol = input.pointerCol;
    run.lastPointerRow = input.pointerRow;
  }

  if (!input.pointerDown || input.pointerCol === null || input.pointerRow === null) {
    return;
  }
  if (run.toolCooldown > 0) return;

  const col = input.pointerCol;
  const row = input.pointerRow;
  const target = getTile(run, col, row);
  const frenzyMult = run.frenzyTimer > 0 ? 2.0 : 1.0;
  const speedMult = speedMultiplier(persistent);
  const baseDmg = playerBaseDamage(persistent) * frenzyMult;

  if (run.activeTool === 'pickaxe') {
    if (!target || target.type === 'empty') return;
    const tool = TOOLS.pickaxe;
    run.toolCooldown = 1 / (tool.hitsPerSec * speedMult);

    if (run.frenzyTimer <= 0) {
      run.stability = Math.max(0, run.stability - tool.energyCost);
    }

    if (target.type === 'unstable') {
      run.pickaxeStreak = 0;
    } else {
      run.pickaxeStreak++;
    }

    const guaranteedFifth = run.pickaxeStreak >= 5 && target.type !== 'unstable';
    if (guaranteedFifth) {
      run.pickaxeStreak = 0;
    }

    const isCrit =
      target.type !== 'unstable' &&
      (target.sweetSpot || guaranteedFifth || prng.chance(critChance(persistent)));
    const mult = isCrit ? critMultiplier(persistent) : 1.0;
    damageTile(
      run,
      persistent,
      target,
      baseDmg * tool.damageMult * mult,
      'pickaxe',
      isCrit,
      1,
      prng,
      events
    );
    return;
  }

  if (run.activeTool === 'sweeper') {
    const targets = getSweeperTargets(run, persistent, col, row);
    if (targets.length === 0) return;
    const tool = TOOLS.sweeper;
    run.toolCooldown = 1 / (tool.hitsPerSec * speedMult);

    if (run.frenzyTimer <= 0) {
      run.stability = Math.max(0, run.stability - tool.energyCost);
    }

    for (const t of targets) {
      const isCrit = t.type !== 'unstable' && prng.chance(critChance(persistent) * 0.5);
      const mult = isCrit ? critMultiplier(persistent) : 1.0;
      damageTile(
        run,
        persistent,
        t,
        baseDmg * tool.damageMult * mult,
        'sweeper',
        isCrit,
        1,
        prng,
        events
      );
    }
    return;
  }

  // blaster: Lanzacargas Sísmicas
  if (run.charges.length >= MAX_ACTIVE_CHARGES) return;
  if (!inBounds(col, row, run.cols, run.rows)) return;
  const alreadyHere = run.charges.some((c) => c.col === col && c.row === row);
  if (alreadyHere) return;

  const tool = TOOLS.blaster;
  run.toolCooldown = 1 / (tool.hitsPerSec * speedMult);
  if (run.frenzyTimer <= 0) {
    run.stability = Math.max(0, run.stability - tool.energyCost);
  }
  run.charges.push({
    id: run.nextChargeId++,
    col,
    row,
    timer: CHARGE_FUSE_TIME,
    maxTimer: CHARGE_FUSE_TIME,
  });
  events.push({ type: 'charge_plant', col, row });
}

function triggerExplosion(
  run: RunState,
  persistent: PersistentState,
  col: number,
  row: number,
  radius: number,
  damage: number,
  chainStep: number,
  source: 'explosion' | 'charge',
  prng: PRNG,
  events: SimEvent[]
): void {
  run.maxChainThisRun = Math.max(run.maxChainThisRun, chainStep);
  events.push({
    type: 'chain_explosion',
    col,
    row,
    chainStep,
    radius,
    source,
  });

  let coreHitThisBlast = false;
  for (let dr = -radius; dr <= radius; dr++) {
    for (let dc = -radius; dc <= radius; dc++) {
      const target = getTile(run, col + dc, row + dr);
      if (!target || target.type === 'empty') continue;
      if (target.type === 'core') {
        if (coreHitThisBlast) continue;
        coreHitThisBlast = true;
      }
      damageTile(run, persistent, target, damage, source, false, chainStep, prng, events);
    }
  }
}

function findDroneTarget(run: RunState, persistent: PersistentState, drone: Drone, catalyst: boolean): Tile | null {
  let bestTile: Tile | null = null;
  let bestScore = -Infinity;

  for (const tile of run.tiles) {
    if (tile.type === 'empty') continue;
    if ((tile.type === 'anchor' || tile.type === 'core') && persistent.upgrades.N14 < 1) {
      continue;
    }
    if (tile.type === 'core' && run.anchorsAlive > 0) {
      continue;
    }

    let priority = 10;
    if (tile.type === 'ore') priority = 90;
    else if (tile.type === 'unstable') priority = 75;
    else if (tile.type === 'geode') priority = 70;
    else if (tile.type === 'anchor') priority = 95;
    else if (tile.type === 'core') priority = 110;
    else if (tile.type === 'volatile') {
      if (catalyst) {
        const nearOre = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([dc, dr]) => {
          const n = getTile(run, tile.col + dc, tile.row + dr);
          return n?.type === 'ore';
        });
        priority = nearOre ? 105 : 40;
      } else {
        priority = 25;
      }
    }

    const tx = tile.col + 0.5;
    const ty = tile.row + 0.5;
    const dist = Math.hypot(tx - drone.x, ty - drone.y);
    const score = priority - dist * 1.8;
    if (score > bestScore) {
      bestScore = score;
      bestTile = tile;
    }
  }

  return bestTile;
}

function stepDrones(
  run: RunState,
  persistent: PersistentState,
  dt: number,
  prng: PRNG,
  events: SimEvent[]
): void {
  if (run.drones.length === 0) return;
  const stats = droneStats(persistent);
  const moveSpeed = 6.2 * (1 + 0.14 * persistent.upgrades.N10) * speedMultiplier(persistent);

  for (const drone of run.drones) {
    drone.attackCooldown = Math.max(0, drone.attackCooldown - dt);
    const currentTarget = getTile(run, drone.targetCol, drone.targetRow);
    const target =
      currentTarget && currentTarget.type !== 'empty'
        ? currentTarget
        : findDroneTarget(run, persistent, drone, stats.catalyst);

    if (!target) continue;
    drone.targetCol = target.col;
    drone.targetRow = target.row;

    const tx = target.col + 0.5;
    const ty = target.row + 0.5;
    const dx = tx - drone.x;
    const dy = ty - drone.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 0.35) {
      const step = Math.min(dist, moveSpeed * dt);
      drone.vx = (dx / dist) * moveSpeed;
      drone.vy = (dy / dist) * moveSpeed;
      drone.x += (dx / dist) * step;
      drone.y += (dy / dist) * step;
    } else {
      drone.vx = 0;
      drone.vy = 0;
      if (drone.attackCooldown <= 0) {
        drone.attackCooldown = 1 / stats.hitsPerSec;
        const wasAlive = target.type !== 'empty';
        damageTile(run, persistent, target, stats.damage, 'drone', false, 1, prng, events);
        // Protocolo Catalizador: si rompe un bloque aplica 35% de daño en cruz (+)
        if (stats.catalyst && wasAlive && target.type === 'empty') {
          for (const [dc, dr] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const adj = getTile(run, target.col + dc, target.row + dr);
            if (adj && adj.type !== 'empty') {
              damageTile(run, persistent, adj, stats.damage * 0.35, 'drone', false, 1, prng, events);
            }
          }
        }
      }
    }
  }
}

function stepCorePulse(run: RunState, _persistent: PersistentState, dt: number, prng: PRNG, events: SimEvent[]): void {
  if (run.stratum !== 5 || run.subLevel !== 3 || run.coreHp <= 0) return;
  run.corePulseTimer -= dt;
  if (run.corePulseTimer > 0) return;
  run.corePulseTimer = CORE_PULSE_INTERVAL;

  let affected = 0;
  const rockTiles = run.tiles.filter((t) => t.type === 'rock');
  for (let i = 0; i < 2 && rockTiles.length > 0; i++) {
    const idx = prng.int(0, rockTiles.length - 1);
    const chosen = rockTiles.splice(idx, 1)[0];
    chosen.type = 'unstable';
    const ratio = chosen.hp / Math.max(1, chosen.maxHp);
    chosen.maxHp = blockMaxHp(5, 'unstable', 3);
    chosen.hp = Math.max(1, Math.round(chosen.maxHp * ratio));
    chosen.sweetSpot = false;
    affected++;
  }

  const bounds = getSanctuaryBounds(run.cols, run.rows);
  const emptyNearSanctuary = run.tiles.filter(
    (t) =>
      t.type === 'empty' &&
      !isSanctuaryCell(t.col, t.row, run.cols, run.rows) &&
      t.col >= bounds.left - 2 &&
      t.col <= bounds.right + 2 &&
      t.row >= bounds.top - 2 &&
      t.row <= bounds.bottom + 2
  );
  for (let i = 0; i < 2 && emptyNearSanctuary.length > 0; i++) {
    const idx = prng.int(0, emptyNearSanctuary.length - 1);
    const chosen = emptyNearSanctuary.splice(idx, 1)[0];
    chosen.type = 'volatile';
    chosen.maxHp = blockMaxHp(5, 'volatile', 3);
    chosen.hp = chosen.maxHp;
    chosen.detonating = false;
    run.clearedCount = Math.max(0, run.clearedCount - 1);
    affected++;
  }

  events.push({ type: 'core_pulse', affectedCount: affected });
}

function finalizeRun(
  run: RunState,
  persistent: PersistentState,
  outcome: 'extract' | 'collapse' | 'victory',
  events: SimEvent[]
): RunSummary {
  const newlyCompletedStrata: StratumId[] = [];
  if (run.gateOpen) {
    if (run.subLevel === 3 && !persistent.strataCompleted[run.stratum]) {
      persistent.strataCompleted[run.stratum] = true;
      newlyCompletedStrata.push(run.stratum);
      events.push({ type: 'stratum_complete', stratum: run.stratum });
    }
    const nextDepth = Math.min(TOTAL_DEPTHS, toDepthIndex(run.stratum, run.subLevel) + 1);
    if (nextDepth > persistent.maxDepthUnlocked) {
      persistent.maxDepthUnlocked = nextDepth;
      const next = fromDepthIndex(nextDepth);
      if (persistent.maxStratumUnlocked < next.stratum) {
        persistent.maxStratumUnlocked = next.stratum;
      }
    }
  }
  if (outcome === 'victory') {
    if (!persistent.strataCompleted[5]) {
      persistent.strataCompleted[5] = true;
      newlyCompletedStrata.push(5);
      events.push({ type: 'stratum_complete', stratum: 5 });
    }
    persistent.maxDepthUnlocked = TOTAL_DEPTHS;
    persistent.maxStratumUnlocked = 5;
    persistent.coreDefeated = true;
  }

  const mult = descentMultiplier(run.descents, persistent.upgrades.N04);
  const creditsEarned = consolidateCredits(run.bag, run.descents, outcome, persistent);

  persistent.credits += creditsEarned;
  persistent.stats.playTimeSec += run.runTime;
  persistent.stats.runsCompleted += 1;
  persistent.stats.totalBlocksBroken += run.blocksBrokenThisRun;
  persistent.stats.totalCreditsEarned += creditsEarned;
  persistent.stats.maxChain = Math.max(persistent.stats.maxChain, run.maxChainThisRun);

  const summary: RunSummary = {
    outcome,
    stratumReached: run.stratum,
    subLevelReached: run.subLevel,
    descents: run.descents,
    bag: run.bag,
    multiplier: mult,
    creditsEarned,
    blocksBroken: run.blocksBrokenThisRun,
    maxChain: run.maxChainThisRun,
    durationSec: run.runTime,
    newlyCompletedStrata,
  };

  persistent.lastRunSummary = summary;
  run.ended = true;
  run.summary = summary;
  return summary;
}

export function extractRun(
  run: RunState,
  persistent: PersistentState
): { summary: RunSummary; events: SimEvent[] } {
  const events: SimEvent[] = [];
  if (run.ended && run.summary) {
    return { summary: run.summary, events };
  }
  const summary = finalizeRun(run, persistent, 'extract', events);
  events.push({
    type: 'extract',
    creditsEarned: summary.creditsEarned,
    descents: run.descents,
    bag: run.bag,
  });
  return { summary, events };
}

export function descendRun(
  run: RunState,
  persistent: PersistentState,
  seed: number
): { descended: boolean; events: SimEvent[] } {
  const events: SimEvent[] = [];
  if (run.ended || !run.gateOpen || (run.stratum === 5 && run.subLevel === 3)) {
    return { descended: false, events };
  }

  const fromStratum = run.stratum;
  const fromSubLevel = run.subLevel;
  const currentDepth = toDepthIndex(fromStratum, fromSubLevel);
  const nextDepth = Math.min(TOTAL_DEPTHS, currentDepth + 1);
  const { stratum: nextStratum, subLevel: nextSubLevel } = fromDepthIndex(nextDepth);

  if (fromSubLevel === 3 && !persistent.strataCompleted[fromStratum]) {
    persistent.strataCompleted[fromStratum] = true;
    events.push({ type: 'stratum_complete', stratum: fromStratum });
  }
  if (persistent.maxDepthUnlocked < nextDepth) {
    persistent.maxDepthUnlocked = nextDepth;
  }
  if (persistent.maxStratumUnlocked < nextStratum) {
    persistent.maxStratumUnlocked = nextStratum;
  }

  const newMaxE = maxStability(persistent);
  const recovery = Math.round(
    newMaxE * descentRecoveryRatio(persistent.upgrades.N04, run.descents)
  );
  run.maxStability = newMaxE;
  run.stability = Math.min(newMaxE, run.stability + recovery);
  run.stratum = nextStratum;
  run.subLevel = nextSubLevel;
  run.descents += 1;

  const prng = new PRNG(seed);
  const board = generateBoard(nextStratum, persistent, prng, nextSubLevel);
  const isFinalSanctuary = nextStratum === 5 && nextSubLevel === 3;
  run.tiles = board.tiles;
  run.cols = board.cols;
  run.rows = board.rows;
  run.clearedCount = 0;
  run.totalBreakable = board.totalBreakable;
  run.gateOpen = false;
  run.coreHp = board.coreHp;
  run.coreMaxHp = isFinalSanctuary ? CORE_MAX_HP : 0;
  run.anchorsAlive = board.anchorsAlive;
  run.corePulseTimer = CORE_PULSE_INTERVAL;
  run.charges = [];
  run.pendingExplosions = [];
  run.drones = spawnDrones(persistent, board.cols, board.rows);

  const mult = descentMultiplier(run.descents, persistent.upgrades.N04);
  events.push({
    type: 'descend',
    fromStratum,
    fromSubLevel,
    toStratum: nextStratum,
    toSubLevel: nextSubLevel,
    energyRestored: recovery,
    multiplier: mult,
  });

  return { descended: true, events };
}

export function stepRun(
  run: RunState,
  persistent: PersistentState,
  input: RunInput,
  dt: number,
  prng: PRNG
): SimEvent[] {
  const events: SimEvent[] = [];
  if (run.ended || dt <= 0) return events;

  const clampedDt = Math.min(dt, 0.1);
  run.runTime += clampedDt;

  // Secuencia climática tras derrotar el Núcleo Cero
  if (run.coreVictoryTimer !== null) {
    run.coreVictoryTimer = Math.max(0, run.coreVictoryTimer - clampedDt);
    if (run.coreVictoryTimer <= 0) {
      finalizeRun(run, persistent, 'victory', events);
    }
    return events;
  }

  // Timers
  run.toolCooldown = Math.max(0, run.toolCooldown - clampedDt);
  run.frenzyTimer = Math.max(0, run.frenzyTimer - clampedDt);
  run.oreComboTimer = Math.max(0, run.oreComboTimer - clampedDt);
  if (run.oreComboTimer <= 0) {
    run.oreComboCount = 0;
  }

  run.sweetSpotTimer -= clampedDt;
  if (run.sweetSpotTimer <= 0) {
    run.sweetSpotTimer = 2.5;
    const sweetCount = Math.max(2, Math.round((run.cols * run.rows) / 60));
    assignSweetSpots(run.tiles, sweetCount, prng);
  }

  // Drenaje pasivo
  run.stability = Math.max(0, run.stability - passiveDrain(run.stratum, run.subLevel) * clampedDt);

  // Herramienta del jugador
  handlePlayerTool(run, persistent, input, prng, events);

  // Cargas sísmicas plantadas
  for (let i = run.charges.length - 1; i >= 0; i--) {
    const c = run.charges[i];
    c.timer -= clampedDt;
    if (c.timer <= 0) {
      run.charges.splice(i, 1);
      const dmg = playerBaseDamage(persistent) * TOOLS.blaster.damageMult;
      const rad = blasterRadius(persistent.upgrades.N07);
      triggerExplosion(run, persistent, c.col, c.row, rad, dmg, 1, 'charge', prng, events);
    }
  }

  // Explosiones en cadena pendientes
  for (let i = run.pendingExplosions.length - 1; i >= 0; i--) {
    const exp = run.pendingExplosions[i];
    exp.timer -= clampedDt;
    if (exp.timer <= 0) {
      run.pendingExplosions.splice(i, 1);
      triggerExplosion(
        run,
        persistent,
        exp.col,
        exp.row,
        exp.radius,
        exp.damage,
        exp.chainStep,
        exp.source,
        prng,
        events
      );
    }
  }

  // Drones autónomos
  stepDrones(run, persistent, clampedDt, prng, events);

  // Latido del Núcleo Cero en Zona 5-3
  stepCorePulse(run, persistent, clampedDt, prng, events);

  // Comprobar colapso por falta de estabilidad
  if (run.stability <= 0 && run.coreVictoryTimer === null) {
    const ratio = salvageFactor(persistent.upgrades.N03);
    const summary = finalizeRun(run, persistent, 'collapse', events);
    events.push({
      type: 'collapse',
      creditsEarned: summary.creditsEarned,
      salvageRatio: ratio,
      bag: run.bag,
    });
  }

  return events;
}

export function selectTool(run: RunState, persistent: PersistentState, toolId: ToolId): boolean {
  if (!isToolUnlocked(toolId, persistent)) return false;
  run.activeTool = toolId;
  return true;
}

export function getExpectedQuotaBlocks(
  totalBreakable: number,
  stratum: StratumId = 1,
  subLevel: SubLevel = 1
): number {
  return Math.ceil(totalBreakable * getSubLevelModifier(stratum, subLevel).gateQuota);
}

export function getTileAt(run: RunState, col: number, row: number): Tile | null {
  return getTile(run, col, row);
}

export function getGridDimensions(run?: RunState): { cols: number; rows: number } {
  return run ? { cols: run.cols, rows: run.rows } : { cols: GRID_COLS, rows: GRID_ROWS };
}
