import { NODE_IDS, UPGRADE_NODES } from './catalog';
import { createInitialPersistent } from './engine';
import type { PersistentState, StratumId } from './types';

export const SAVE_KEY = 'zero_core_save_v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampStratum(value: unknown): StratumId {
  if (value === 2 || value === 3 || value === 4) return value;
  return 1;
}

export function serializeSave(persistent: PersistentState): string {
  return JSON.stringify(persistent);
}

export function deserializeSave(raw: string | null): PersistentState | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.saveVersion !== 1) {
      return null;
    }

    const base = createInitialPersistent();
    base.credits = typeof parsed.credits === 'number' && Number.isFinite(parsed.credits)
      ? Math.max(0, Math.floor(parsed.credits))
      : 0;

    if (isRecord(parsed.upgrades)) {
      for (const id of NODE_IDS) {
        const val = parsed.upgrades[id];
        if (typeof val === 'number' && Number.isFinite(val)) {
          base.upgrades[id] = Math.min(UPGRADE_NODES[id].maxLevel, Math.max(0, Math.floor(val)));
        }
      }
    }

    if (isRecord(parsed.strataCompleted)) {
      base.strataCompleted[1] = Boolean(parsed.strataCompleted['1']);
      base.strataCompleted[2] = Boolean(parsed.strataCompleted['2']);
      base.strataCompleted[3] = Boolean(parsed.strataCompleted['3']);
      base.strataCompleted[4] = Boolean(parsed.strataCompleted['4']);
    }

    base.maxStratumUnlocked = clampStratum(parsed.maxStratumUnlocked);
    const startStratum = clampStratum(parsed.selectedStartStratum);
    base.selectedStartStratum =
      startStratum <= base.maxStratumUnlocked ? startStratum : base.maxStratumUnlocked;

    base.coreDefeated = Boolean(parsed.coreDefeated);
    base.overdriveEnabled = Boolean(parsed.overdriveEnabled) && base.coreDefeated;
    base.muted = Boolean(parsed.muted);

    if (isRecord(parsed.stats)) {
      base.stats.playTimeSec =
        typeof parsed.stats.playTimeSec === 'number' && Number.isFinite(parsed.stats.playTimeSec)
          ? Math.max(0, parsed.stats.playTimeSec)
          : 0;
      base.stats.runsCompleted =
        typeof parsed.stats.runsCompleted === 'number' && Number.isFinite(parsed.stats.runsCompleted)
          ? Math.max(0, Math.floor(parsed.stats.runsCompleted))
          : 0;
      base.stats.totalBlocksBroken =
        typeof parsed.stats.totalBlocksBroken === 'number' &&
        Number.isFinite(parsed.stats.totalBlocksBroken)
          ? Math.max(0, Math.floor(parsed.stats.totalBlocksBroken))
          : 0;
      base.stats.totalCreditsEarned =
        typeof parsed.stats.totalCreditsEarned === 'number' &&
        Number.isFinite(parsed.stats.totalCreditsEarned)
          ? Math.max(0, Math.floor(parsed.stats.totalCreditsEarned))
          : 0;
      base.stats.maxChain =
        typeof parsed.stats.maxChain === 'number' && Number.isFinite(parsed.stats.maxChain)
          ? Math.max(0, Math.floor(parsed.stats.maxChain))
          : 0;
    }

    return base;
  } catch {
    return null;
  }
}
