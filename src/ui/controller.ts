import { RetroSynth } from '../audio/synth';
import { JuiceSystem } from '../render/particles';
import { PixelRenderer, type RenderContextState, type ScreenMode } from '../render/renderer';
import type { PixelViewport } from '../render/viewport';
import { NODE_IDS } from '../sim/catalog';
import { isToolUnlocked } from '../sim/economy';
import {
  buyUpgrade,
  createInitialPersistent,
  descendRun,
  extractRun,
  selectTool,
  startRun,
  stepRun,
} from '../sim/engine';
import { PRNG } from '../sim/prng';
import { SAVE_KEY, deserializeSave, serializeSave } from '../sim/save';
import type { NodeId, PersistentState, RunState, StratumId, ToolId } from '../sim/types';
import {
  BUY_NODE_BTN_RECT,
  DESCEND_BTN_RECT,
  EXPORT_BTN_RECT,
  EXTRACT_BTN_RECT,
  FULLSCREEN_BTN_RECT,
  MUTE_BTN_RECT,
  NODE_POSITIONS,
  OVERDRIVE_BTN_RECT,
  RESET_BTN_RECT,
  START_RUN_BTN_RECT,
  STRATUM_SELECT_RECTS,
  TITLE_NEW_BTN_RECT,
  TITLE_PLAY_BTN_RECT,
  TOOL_BTN_RECTS,
  VICTORY_CONTINUE_BTN_RECT,
  VICTORY_OVERDRIVE_BTN_RECT,
  pixelToTile,
  pointInRect,
} from './layout';

export class GameController {
  private readonly viewport: PixelViewport;
  private readonly renderer = new PixelRenderer();
  private readonly juice = new JuiceSystem();
  private readonly synth = new RetroSynth();
  private readonly prng = new PRNG(Date.now() >>> 0);

  private screen: ScreenMode = 'title';
  private persistent: PersistentState;
  private run: RunState | null = null;
  private selectedNode: NodeId = 'N01';
  private preferredTool: ToolId = 'pickaxe';

  private pointerX = -1;
  private pointerY = -1;
  private pointerDown = false;
  private timeSec = 0;
  private resetArmed = false;
  private resetArmedTimer = 0;
  private toastText: string | null = null;
  private toastTimer = 0;

  constructor(viewport: PixelViewport) {
    this.viewport = viewport;
    const loaded = this.loadFromStorage();
    this.persistent = loaded ?? createInitialPersistent();
    this.synth.setMuted(this.persistent.muted);
  }

  private loadFromStorage(): PersistentState | null {
    try {
      return deserializeSave(window.localStorage.getItem(SAVE_KEY));
    } catch {
      return null;
    }
  }

  private saveToStorage(): void {
    try {
      window.localStorage.setItem(SAVE_KEY, serializeSave(this.persistent));
    } catch {
      // Ignorar errores de cuota/modo privado
    }
  }

  private showToast(text: string, duration = 2.0): void {
    this.toastText = text;
    this.toastTimer = duration;
  }

  private beginMining(stratum: StratumId): void {
    this.juice.reset();
    const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    this.run = startRun(this.persistent, stratum, seed, this.preferredTool);
    this.screen = 'mining';
    this.pointerDown = false;
  }

  private toggleMute(): void {
    this.synth.unlock();
    this.persistent.muted = !this.persistent.muted;
    this.synth.setMuted(this.persistent.muted);
    this.saveToStorage();
    this.showToast(this.persistent.muted ? 'AUDIO SILENCIADO' : 'AUDIO ACTIVADO', 1.2);
  }

  private handleGlobalClick(x: number, y: number): boolean {
    if (pointInRect(x, y, MUTE_BTN_RECT)) {
      this.toggleMute();
      return true;
    }
    if (pointInRect(x, y, FULLSCREEN_BTN_RECT)) {
      this.synth.playClick();
      void this.viewport.toggleFullscreen();
      return true;
    }
    return false;
  }

  private triggerExtract(): void {
    if (!this.run || this.run.ended) return;
    const { events } = extractRun(this.run, this.persistent);
    this.synth.handleEvents(events);
    this.saveToStorage();
    this.run = null;
    this.pointerDown = false;
    this.screen = 'workshop';
  }

  private triggerDescend(): void {
    if (!this.run || this.run.ended) return;
    const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    const res = descendRun(this.run, this.persistent, seed);
    if (res.descended) {
      this.juice.reset();
      this.synth.handleEvents(res.events);
      this.saveToStorage();
      this.showToast(`DESCENSO A ESTRATO ${this.run.stratum}`, 1.4);
    } else {
      this.synth.playError();
    }
  }

  private cycleTool(dir: 1 | -1): void {
    if (!this.run) return;
    const order: ToolId[] = ['pickaxe', 'sweeper', 'blaster'];
    const unlocked = order.filter((t) => isToolUnlocked(t, this.persistent));
    if (unlocked.length <= 1) return;
    const idx = unlocked.indexOf(this.run.activeTool);
    const next = unlocked[(idx + dir + unlocked.length) % unlocked.length];
    if (selectTool(this.run, this.persistent, next)) {
      this.preferredTool = next;
      this.synth.playClick();
    }
  }

  onPointerMove(x: number, y: number): void {
    this.pointerX = x;
    this.pointerY = y;
  }

  onPointerDown(x: number, y: number): void {
    this.synth.unlock();
    this.pointerX = x;
    this.pointerY = y;

    if (this.handleGlobalClick(x, y)) return;

    if (this.screen === 'title') {
      if (pointInRect(x, y, TITLE_PLAY_BTN_RECT)) {
        this.synth.playClick();
        if (this.persistent.stats.runsCompleted > 0 || this.persistent.credits > 0) {
          this.screen = 'workshop';
        } else {
          this.beginMining(1);
        }
        return;
      }
      const hasSave = this.persistent.stats.runsCompleted > 0 || this.persistent.credits > 0;
      if (hasSave && pointInRect(x, y, TITLE_NEW_BTN_RECT)) {
        if (!this.resetArmed) {
          this.resetArmed = true;
          this.resetArmedTimer = 3.0;
          this.synth.playClick();
        } else {
          this.resetArmed = false;
          this.persistent = createInitialPersistent();
          this.saveToStorage();
          this.synth.playClick();
          this.beginMining(1);
        }
      }
      return;
    }

    if (this.screen === 'mining' && this.run) {
      if (pointInRect(x, y, EXTRACT_BTN_RECT)) {
        this.triggerExtract();
        return;
      }
      if (pointInRect(x, y, DESCEND_BTN_RECT)) {
        this.triggerDescend();
        return;
      }
      for (const tid of ['pickaxe', 'sweeper', 'blaster'] as const) {
        if (pointInRect(x, y, TOOL_BTN_RECTS[tid])) {
          if (selectTool(this.run, this.persistent, tid)) {
            this.preferredTool = tid;
            this.synth.playClick();
          } else {
            this.synth.playError();
          }
          return;
        }
      }
      if (pixelToTile(x, y)) {
        this.pointerDown = true;
      }
      return;
    }

    if (this.screen === 'workshop') {
      for (const id of NODE_IDS) {
        if (pointInRect(x, y, NODE_POSITIONS[id])) {
          this.selectedNode = id;
          this.synth.playClick();
          return;
        }
      }
      if (pointInRect(x, y, BUY_NODE_BTN_RECT)) {
        const res = buyUpgrade(this.persistent, this.selectedNode);
        if (res.bought && res.event) {
          this.synth.handleEvents([res.event]);
          this.saveToStorage();
          if (this.selectedNode === 'N06') this.preferredTool = 'sweeper';
          if (this.selectedNode === 'N08') this.preferredTool = 'blaster';
        } else {
          this.synth.playError();
        }
        return;
      }
      for (const s of [1, 2, 3, 4] as const) {
        if (pointInRect(x, y, STRATUM_SELECT_RECTS[s])) {
          if (s <= this.persistent.maxStratumUnlocked) {
            this.persistent.selectedStartStratum = s;
            this.saveToStorage();
            this.synth.playClick();
          } else {
            this.synth.playError();
          }
          return;
        }
      }
      if (pointInRect(x, y, START_RUN_BTN_RECT)) {
        this.synth.playClick();
        this.beginMining(this.persistent.selectedStartStratum);
        return;
      }
      if (pointInRect(x, y, OVERDRIVE_BTN_RECT) && this.persistent.coreDefeated) {
        this.persistent.overdriveEnabled = !this.persistent.overdriveEnabled;
        this.saveToStorage();
        this.synth.playClick();
        return;
      }
      if (pointInRect(x, y, EXPORT_BTN_RECT)) {
        this.synth.playClick();
        const json = serializeSave(this.persistent);
        if (navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(json).then(
            () => this.showToast('PARTIDA COPIADA AL PORTAPAPELES', 2.0),
            () => this.showToast('VER CONSOLA / LOCALSTORAGE', 2.0)
          );
        } else {
          this.showToast('GUARDADO EN LOCALSTORAGE', 2.0);
        }
        return;
      }
      if (pointInRect(x, y, RESET_BTN_RECT)) {
        if (!this.resetArmed) {
          this.resetArmed = true;
          this.resetArmedTimer = 3.0;
          this.synth.playClick();
          this.showToast('PULSA DEL OTRA VEZ PARA REINICIAR', 2.2);
        } else {
          this.resetArmed = false;
          this.persistent = createInitialPersistent();
          this.selectedNode = 'N01';
          this.preferredTool = 'pickaxe';
          this.saveToStorage();
          this.synth.playClick();
          this.screen = 'title';
        }
        return;
      }
      return;
    }

    if (this.screen === 'victory') {
      if (pointInRect(x, y, VICTORY_OVERDRIVE_BTN_RECT)) {
        this.persistent.overdriveEnabled = true;
        this.saveToStorage();
        this.synth.playClick();
        this.screen = 'workshop';
        return;
      }
      if (pointInRect(x, y, VICTORY_CONTINUE_BTN_RECT)) {
        this.synth.playClick();
        this.screen = 'workshop';
      }
    }
  }

  onPointerUp(): void {
    this.pointerDown = false;
  }

  onWheel(deltaY: number): void {
    if (this.screen !== 'mining' || !this.run) return;
    this.cycleTool(deltaY > 0 ? 1 : -1);
  }

  onKeyDown(key: string): void {
    this.synth.unlock();
    const k = key.toLowerCase();

    if (k === 'm') {
      this.toggleMute();
      return;
    }
    if (k === 'f') {
      this.synth.playClick();
      void this.viewport.toggleFullscreen();
      return;
    }

    if (this.screen === 'title' && (k === 'enter' || k === ' ')) {
      this.synth.playClick();
      if (this.persistent.stats.runsCompleted > 0 || this.persistent.credits > 0) {
        this.screen = 'workshop';
      } else {
        this.beginMining(1);
      }
      return;
    }

    if (this.screen === 'workshop' && (k === 'enter' || k === ' ')) {
      this.synth.playClick();
      this.beginMining(this.persistent.selectedStartStratum);
      return;
    }

    if (this.screen === 'mining' && this.run) {
      if (k === '1' && selectTool(this.run, this.persistent, 'pickaxe')) {
        this.preferredTool = 'pickaxe';
        this.synth.playClick();
      } else if (k === '2' && selectTool(this.run, this.persistent, 'sweeper')) {
        this.preferredTool = 'sweeper';
        this.synth.playClick();
      } else if (k === '3' && selectTool(this.run, this.persistent, 'blaster')) {
        this.preferredTool = 'blaster';
        this.synth.playClick();
      } else if (k === 'e') {
        this.triggerExtract();
      } else if (k === 'd') {
        this.triggerDescend();
      }
    }
  }

  update(dt: number): void {
    this.timeSec += dt;

    if (this.resetArmed) {
      this.resetArmedTimer -= dt;
      if (this.resetArmedTimer <= 0) {
        this.resetArmed = false;
      }
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastText = null;
      }
    }

    this.juice.update(dt);
    if (this.juice.isFrozen()) {
      return;
    }

    if (this.screen === 'mining' && this.run) {
      const tilePos = pixelToTile(this.pointerX, this.pointerY);
      const events = stepRun(
        this.run,
        this.persistent,
        {
          pointerDown: this.pointerDown,
          pointerCol: tilePos ? tilePos.col : null,
          pointerRow: tilePos ? tilePos.row : null,
        },
        dt,
        this.prng
      );

      if (events.length > 0) {
        this.juice.consumeEvents(events, this.run.stratum);
        this.synth.handleEvents(events);
      }

      if (this.run.ended && this.run.summary) {
        const outcome = this.run.summary.outcome;
        this.saveToStorage();
        this.run = null;
        this.pointerDown = false;
        if (outcome === 'victory') {
          this.screen = 'victory';
        } else {
          this.screen = 'workshop';
          this.showToast('COLAPSO: RESCATE PARCIAL APLICADO', 2.2);
        }
      }
    }
  }

  render(): void {
    const tilePos = this.screen === 'mining' ? pixelToTile(this.pointerX, this.pointerY) : null;
    const state: RenderContextState = {
      screen: this.screen,
      persistent: this.persistent,
      run: this.run,
      selectedNode: this.selectedNode,
      pointerX: this.pointerX,
      pointerY: this.pointerY,
      pointerCol: tilePos ? tilePos.col : null,
      pointerRow: tilePos ? tilePos.row : null,
      timeSec: this.timeSec,
      isFullscreen: this.viewport.isFullscreen(),
      resetArmed: this.resetArmed,
      toastText: this.toastText,
    };
    this.renderer.render(this.viewport.ctx, state, this.juice);
  }
}
