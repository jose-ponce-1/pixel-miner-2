import { RetroSynth } from '../audio/synth';
import { PALETTE, SPARKLE_RAINBOW } from '../render/palette';
import { JuiceSystem } from '../render/particles';
import { PixelRenderer, type RenderContextState, type ScreenMode } from '../render/renderer';
import type { PixelViewport } from '../render/viewport';
import { NODE_IDS, getSubLevelModifier } from '../sim/catalog';
import {
  canBuyNode,
  getGridDimensionsForState,
  getMaxUnlockedSubLevelForStratum,
  isToolUnlocked,
} from '../sim/economy';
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
import type {
  NodeId,
  PersistentState,
  RunState,
  RunSummary,
  StratumId,
  SubLevel,
  ToolId,
} from '../sim/types';
import {
  AUTO_MINE_BTN_RECT,
  BUY_NODE_BTN_RECT,
  DESCEND_BTN_RECT,
  EXPORT_BTN_RECT,
  EXTRACT_BTN_RECT,
  FULLSCREEN_BTN_RECT,
  IMPORT_BTN_RECT,
  MUSIC_BTN_RECT,
  MUTE_BTN_RECT,
  NODE_POSITIONS,
  OVERDRIVE_BTN_RECT,
  PAUSE_EXTRACT_BTN_RECT,
  PAUSE_MUSIC_DEC_RECT,
  PAUSE_MUSIC_INC_RECT,
  PAUSE_RESUME_BTN_RECT,
  PAUSE_SFX_DEC_RECT,
  PAUSE_SFX_INC_RECT,
  RESET_BTN_RECT,
  START_RUN_BTN_RECT,
  STRATUM_SELECT_RECTS,
  SUBLEVEL_SELECT_RECTS,
  SUMMARY_CLOSE_BTN_RECT,
  TITLE_NEW_BTN_RECT,
  TOOL_BTN_RECTS,
  VICTORY_CONTINUE_BTN_RECT,
  VICTORY_OVERDRIVE_BTN_RECT,
  computeGridLayout,
  getTitlePlayBtnRect,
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
  private uiPointerDown = false;
  private pendingImportOpen = false;
  private timeSec = 0;
  private resetArmed = false;
  private resetArmedTimer = 0;
  private paused = false;
  private extractArmed = false;
  private extractArmedTimer = 0;
  private lastClickedNode: NodeId | null = null;
  private lastClickedNodeMs = 0;
  private importDialog: HTMLDialogElement | null = null;
  private importTextarea: HTMLTextAreaElement | null = null;
  private importErrorEl: HTMLElement | null = null;
  private toastText: string | null = null;
  private toastTimer = 0;
  private lastCursor = 'default';
  private displayedBank = 0;
  private displayedBag = 0;
  private gateFlash = 0;
  private transitionTimer = 0;
  private readonly transitionDuration = 0.22;
  private descentBanner: { zone: string; mod: string; timer: number; duration: number } | null =
    null;
  private summaryOverlay: RunSummary | null = null;

  constructor(viewport: PixelViewport) {
    this.viewport = viewport;
    const loaded = this.loadFromStorage();
    this.persistent = loaded ?? createInitialPersistent();
    this.displayedBank = this.persistent.credits;
    this.synth.setMuted(this.persistent.muted);
    this.initImportDialog();
  }

  private initImportDialog(): void {
    if (typeof document === 'undefined') return;
    const dialog = document.getElementById('import-dialog');
    const textarea = document.getElementById('import-json');
    const errorEl = document.getElementById('import-error');
    const pasteBtn = document.getElementById('import-paste-btn');
    const confirmBtn = document.getElementById('import-confirm-btn');

    if (!(dialog instanceof HTMLDialogElement) || !(textarea instanceof HTMLTextAreaElement)) {
      return;
    }

    this.importDialog = dialog;
    this.importTextarea = textarea;
    this.importErrorEl = errorEl instanceof HTMLElement ? errorEl : null;

    const showImportError = (msg: string) => {
      if (!this.importErrorEl) return;
      this.importErrorEl.textContent = msg;
      this.importErrorEl.classList.add('is-visible');
    };
    const clearImportError = () => {
      if (!this.importErrorEl) return;
      this.importErrorEl.textContent = '\u00A0';
      this.importErrorEl.classList.remove('is-visible');
    };

    // Respaldo de cierre al hacer clic fuera si el navegador aún no soporta closedby="any"
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e);
      });
      dialog.addEventListener('pointerup', (e) => {
        const wasOutside = pressedOutside;
        pressedOutside = false;
        if (wasOutside && outside(e)) {
          dialog.close();
        }
      });
      dialog.addEventListener('close', () => {
        pressedOutside = false;
      });
    }

    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
      textarea.value = '';
      clearImportError();
    });

    textarea.addEventListener('input', () => {
      clearImportError();
    });

    if (pasteBtn) {
      pasteBtn.addEventListener('click', () => {
        if (navigator.clipboard?.readText) {
          void navigator.clipboard.readText().then(
            (text) => {
              textarea.value = text;
              clearImportError();
              textarea.focus();
            },
            () => {
              showImportError('NO SE PUDO LEER EL PORTAPAPELES. PEGA CON CTRL+V.');
              textarea.focus();
            }
          );
        } else {
          showImportError('PEGA EL JSON EN EL RECUADRO CON CTRL+V.');
          textarea.focus();
        }
      });
    }

    if (confirmBtn) {
      confirmBtn.addEventListener('click', () => {
        const imported = deserializeSave(textarea.value.trim());
        if (!imported) {
          this.synth.playError();
          showImportError('JSON INVÁLIDO O VERSIÓN NO COMPATIBLE.');
          textarea.focus();
          return;
        }
        this.persistent = imported;
        this.displayedBank = imported.credits;
        this.displayedBag = 0;
        this.selectedNode = 'N01';
        this.preferredTool = isToolUnlocked(this.preferredTool, imported) ? this.preferredTool : 'pickaxe';
        this.synth.setMuted(imported.muted);
        this.paused = false;
        this.resetArmed = false;
        this.extractArmed = false;
        this.summaryOverlay = null;
        this.descentBanner = null;
        this.gateFlash = 0;
        this.lastClickedNode = null;
        this.saveToStorage();
        dialog.close('imported');
        this.synth.playClick();
        this.juice.spawnUiBurst(400, 225, SPARKLE_RAINBOW, 32);
        this.showToast('¡PARTIDA IMPORTADA!', 3.0);
      });
    }
  }

  private openImportDialog(): void {
    if (!this.importDialog || !this.importTextarea) {
      this.showToast('IMPORTACIÓN NO DISPONIBLE EN ESTE NAVEGADOR', 2.8);
      return;
    }
    if (this.importDialog.open) return;
    this.importTextarea.value = '';
    if (this.importErrorEl) {
      this.importErrorEl.textContent = '\u00A0';
      this.importErrorEl.classList.remove('is-visible');
    }
    this.importDialog.returnValue = '';
    this.importDialog.showModal();
    this.importTextarea.focus();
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

  private showToast(text: string, duration = 3.0): void {
    this.toastText = text;
    this.toastTimer = duration;
  }

  private startScreenTransition(): void {
    this.transitionTimer = this.transitionDuration;
  }

  private beginMining(stratum: StratumId, subLevel: SubLevel = 1): void {
    const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    this.run = startRun(this.persistent, stratum, seed, this.preferredTool, subLevel);
    this.juice.reset(this.run.cols, this.run.rows);
    this.screen = 'mining';
    this.pointerDown = false;
    this.paused = false;
    this.extractArmed = false;
    this.displayedBag = 0;
    this.gateFlash = 0;
    this.summaryOverlay = null;
    this.lastClickedNode = null;
    this.startScreenTransition();
    const mod = getSubLevelModifier(this.run.stratum, this.run.subLevel);
    this.descentBanner = {
      zone: `E${this.run.stratum}-${this.run.subLevel}`,
      mod: mod.name,
      timer: 1.5,
      duration: 1.5,
    };
  }

  private togglePause(): void {
    if (this.screen !== 'mining' || !this.run || this.run.ended) return;
    this.paused = !this.paused;
    this.pointerDown = false;
    this.extractArmed = false;
    this.synth.playClick();
  }

  onVisibilityChange(hidden: boolean): void {
    this.synth.setTabHidden(hidden);
    if (hidden) {
      this.uiPointerDown = false;
      this.pendingImportOpen = false;
    }
    if (hidden && this.screen === 'mining' && this.run && !this.run.ended && !this.paused) {
      this.paused = true;
      this.pointerDown = false;
    }
  }

  private toggleMusicMute(): void {
    this.synth.unlock();
    const muted = this.synth.toggleMusicMuted();
    this.showToast(muted ? 'MÚSICA SILENCIADA' : 'MÚSICA ACTIVADA', 2.0);
  }

  private toggleMute(): void {
    this.synth.unlock();
    this.persistent.muted = !this.persistent.muted;
    this.synth.setMuted(this.persistent.muted);
    this.saveToStorage();
    this.showToast(this.persistent.muted ? 'AUDIO SILENCIADO' : 'AUDIO ACTIVADO', 2.2);
  }

  private toggleAutoMine(): void {
    if (this.persistent.upgrades.N15 < 1) {
      this.synth.playError();
      return;
    }
    this.persistent.autoMineEnabled = !this.persistent.autoMineEnabled;
    this.saveToStorage();
    this.synth.playClick();
    this.showToast(
      this.persistent.autoMineEnabled ? 'AUTO-EXCAVACIÓN: ON' : 'AUTO-EXCAVACIÓN: OFF',
      2.2
    );
  }

  private handleGlobalClick(x: number, y: number): boolean {
    if (pointInRect(x, y, MUSIC_BTN_RECT)) {
      this.toggleMusicMute();
      return true;
    }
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
    if (this.run.bag <= 0 && !this.extractArmed) {
      this.extractArmed = true;
      this.extractArmedTimer = 3.0;
      this.synth.playClick();
      this.showToast('BOTÍN EN 0: PULSA [E] OTRA VEZ PARA SALIR', 2.8);
      return;
    }
    this.extractArmed = false;
    this.paused = false;
    this.toastText = null;
    this.toastTimer = 0;
    this.descentBanner = null;
    this.gateFlash = 0;
    const { summary, events } = extractRun(this.run, this.persistent);
    this.synth.handleEvents(events);
    this.saveToStorage();
    this.run = null;
    this.pointerDown = false;
    this.displayedBag = 0;
    this.summaryOverlay = summary.blocksBroken > 0 || summary.creditsEarned > 0 ? summary : null;
    this.startScreenTransition();
    this.screen = 'workshop';
  }

  private triggerDescend(): void {
    if (!this.run || this.run.ended) return;
    const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    const res = descendRun(this.run, this.persistent, seed);
    if (res.descended) {
      this.extractArmed = false;
      this.gateFlash = 0;
      this.juice.reset(this.run.cols, this.run.rows);
      this.synth.handleEvents(res.events);
      this.saveToStorage();
      this.startScreenTransition();
      const mod = getSubLevelModifier(this.run.stratum, this.run.subLevel);
      this.descentBanner = {
        zone: `E${this.run.stratum}-${this.run.subLevel}`,
        mod: mod.name,
        timer: 1.5,
        duration: 1.5,
      };
      this.showToast(`DESCENSO A E${this.run.stratum}-${this.run.subLevel}: ${mod.name}`, 2.6);
    } else {
      this.synth.playError();
    }
  }

  private tryBuySelectedNode(): void {
    const prevTier = getGridDimensionsForState(this.persistent);
    const res = buyUpgrade(this.persistent, this.selectedNode);
    if (res.bought && res.event) {
      this.synth.handleEvents([res.event]);
      this.saveToStorage();
      if (this.selectedNode === 'N06') this.preferredTool = 'sweeper';
      if (this.selectedNode === 'N08') this.preferredTool = 'blaster';
      if (this.selectedNode === 'N15') {
        this.persistent.autoMineEnabled = true;
        this.saveToStorage();
        this.showToast('¡AUTO-EXCAVACIÓN ACTIVADA [A]!', 3.2);
      }
      const nodeRect = NODE_POSITIONS[this.selectedNode];
      this.juice.spawnUiBurst(
        nodeRect.x + nodeRect.w / 2,
        nodeRect.y + nodeRect.h / 2,
        [PALETTE.GOLD_BRIGHT, PALETTE.EMERALD_BRIGHT, PALETTE.CYAN_BRIGHT, PALETTE.TEXT_LIGHT],
        26
      );
      const nextTier = getGridDimensionsForState(this.persistent);
      if (nextTier.tier > prevTier.tier) {
        const roman = (['', 'I', 'II', 'III', 'IV'] as const)[nextTier.tier];
        this.juice.spawnUiBurst(258, 410, SPARKLE_RAINBOW, 34);
        this.showToast(
          `¡TABLERO EXPANDIDO A NIVEL ${roman}! (${nextTier.label.replace('x', '×')})`,
          3.2
        );
      }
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
    this.uiPointerDown = true;

    if (this.handleGlobalClick(x, y)) return;

    if (this.screen === 'title') {
      const hasSave = this.persistent.stats.runsCompleted > 0 || this.persistent.credits > 0;
      const playRect = getTitlePlayBtnRect(hasSave);
      if (pointInRect(x, y, playRect)) {
        this.synth.playClick();
        if (hasSave) {
          this.startScreenTransition();
          this.screen = 'workshop';
        } else {
          this.beginMining(1);
        }
        return;
      }
      if (hasSave && pointInRect(x, y, TITLE_NEW_BTN_RECT)) {
        if (!this.resetArmed) {
          this.resetArmed = true;
          this.resetArmedTimer = 3.0;
          this.synth.playClick();
        } else {
          this.resetArmed = false;
          this.persistent = createInitialPersistent();
          this.displayedBank = 0;
          this.saveToStorage();
          this.synth.playClick();
          this.beginMining(1);
        }
      }
      return;
    }

    if (this.screen === 'mining' && this.run) {
      if (this.paused) {
        if (pointInRect(x, y, PAUSE_MUSIC_DEC_RECT)) {
          this.synth.adjustMusicVolume(-0.2);
          return;
        }
        if (pointInRect(x, y, PAUSE_MUSIC_INC_RECT)) {
          this.synth.adjustMusicVolume(0.2);
          return;
        }
        if (pointInRect(x, y, PAUSE_SFX_DEC_RECT)) {
          this.synth.adjustSfxVolume(-0.2);
          return;
        }
        if (pointInRect(x, y, PAUSE_SFX_INC_RECT)) {
          this.synth.adjustSfxVolume(0.2);
          return;
        }
        if (pointInRect(x, y, PAUSE_RESUME_BTN_RECT)) {
          this.togglePause();
          return;
        }
        if (pointInRect(x, y, PAUSE_EXTRACT_BTN_RECT)) {
          this.triggerExtract();
        }
        return;
      }
      if (pointInRect(x, y, EXTRACT_BTN_RECT)) {
        this.triggerExtract();
        return;
      }
      if (pointInRect(x, y, DESCEND_BTN_RECT)) {
        this.triggerDescend();
        return;
      }
      if (pointInRect(x, y, AUTO_MINE_BTN_RECT)) {
        this.toggleAutoMine();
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
      if (pixelToTile(x, y, this.run.cols, this.run.rows)) {
        this.pointerDown = true;
      }
      return;
    }

    if (this.screen === 'workshop') {
      if (this.summaryOverlay) {
        if (pointInRect(x, y, SUMMARY_CLOSE_BTN_RECT)) {
          this.synth.playClick();
          this.summaryOverlay = null;
        }
        return;
      }
      for (const id of NODE_IDS) {
        if (pointInRect(x, y, NODE_POSITIONS[id])) {
          const nowMs = performance.now();
          if (this.lastClickedNode === id && nowMs - this.lastClickedNodeMs <= 350) {
            this.lastClickedNode = null;
            this.selectedNode = id;
            this.tryBuySelectedNode();
          } else {
            this.selectedNode = id;
            this.lastClickedNode = id;
            this.lastClickedNodeMs = nowMs;
            this.synth.playClick();
          }
          return;
        }
      }
      this.lastClickedNode = null;
      if (pointInRect(x, y, BUY_NODE_BTN_RECT)) {
        this.tryBuySelectedNode();
        return;
      }
      for (const s of [1, 2, 3, 4, 5] as const) {
        if (pointInRect(x, y, STRATUM_SELECT_RECTS[s])) {
          if (s <= this.persistent.maxStratumUnlocked) {
            this.persistent.selectedStartStratum = s;
            const maxSub = Math.max(1, getMaxUnlockedSubLevelForStratum(this.persistent, s));
            if (this.persistent.selectedStartSubLevel > maxSub) {
              this.persistent.selectedStartSubLevel = maxSub as SubLevel;
            }
            this.saveToStorage();
            this.synth.playClick();
          } else {
            this.synth.playError();
          }
          return;
        }
      }
      for (const lv of [1, 2, 3] as SubLevel[]) {
        if (pointInRect(x, y, SUBLEVEL_SELECT_RECTS[lv])) {
          const maxSub = getMaxUnlockedSubLevelForStratum(
            this.persistent,
            this.persistent.selectedStartStratum
          );
          if (lv <= maxSub) {
            this.persistent.selectedStartSubLevel = lv;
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
        this.beginMining(
          this.persistent.selectedStartStratum,
          this.persistent.selectedStartSubLevel
        );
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
            () => this.showToast('PARTIDA COPIADA AL PORTAPAPELES', 3.0),
            () => this.showToast('VER CONSOLA / LOCALSTORAGE', 3.0)
          );
        } else {
          this.showToast('GUARDADO EN LOCALSTORAGE', 3.0);
        }
        return;
      }
      if (pointInRect(x, y, IMPORT_BTN_RECT)) {
        this.synth.playClick();
        this.pendingImportOpen = true;
        return;
      }
      if (pointInRect(x, y, RESET_BTN_RECT)) {
        if (!this.resetArmed) {
          this.resetArmed = true;
          this.resetArmedTimer = 3.6;
          this.synth.playClick();
          this.showToast('PULSA DEL OTRA VEZ PARA REINICIAR', 3.2);
        } else {
          this.resetArmed = false;
          this.persistent = createInitialPersistent();
          this.displayedBank = 0;
          this.selectedNode = 'N01';
          this.preferredTool = 'pickaxe';
          this.saveToStorage();
          this.synth.playClick();
          this.startScreenTransition();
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
        this.startScreenTransition();
        this.screen = 'workshop';
        return;
      }
      if (pointInRect(x, y, VICTORY_CONTINUE_BTN_RECT)) {
        this.synth.playClick();
        this.startScreenTransition();
        this.screen = 'workshop';
      }
    }
  }

  onPointerUp(): void {
    const shouldOpenImport =
      this.pendingImportOpen &&
      this.screen === 'workshop' &&
      !this.summaryOverlay &&
      pointInRect(this.pointerX, this.pointerY, IMPORT_BTN_RECT);
    this.pendingImportOpen = false;
    this.pointerDown = false;
    this.uiPointerDown = false;
    if (shouldOpenImport) {
      window.setTimeout(() => this.openImportDialog(), 0);
    }
  }

  onWheel(deltaY: number): void {
    if (this.screen !== 'mining' || !this.run || this.paused) return;
    this.cycleTool(deltaY > 0 ? 1 : -1);
  }

  onKeyDown(key: string): boolean | void {
    if (this.importDialog?.open) return;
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
        this.startScreenTransition();
        this.screen = 'workshop';
      } else {
        this.beginMining(1);
      }
      return;
    }

    if (this.screen === 'workshop') {
      if (this.summaryOverlay) {
        if (k === 'enter' || k === ' ' || k === 'escape') {
          this.synth.playClick();
          this.summaryOverlay = null;
        }
        return;
      }
      if (k === 'enter' || k === ' ') {
        this.synth.playClick();
        this.beginMining(
          this.persistent.selectedStartStratum,
          this.persistent.selectedStartSubLevel
        );
        return;
      }
      if (k === 'b') {
        this.tryBuySelectedNode();
        return;
      }
      if (k === 'i') {
        this.synth.playClick();
        this.openImportDialog();
        return true;
      }
    }

    if (this.screen === 'mining' && this.run) {
      if (k === 'escape' || k === 'p') {
        this.togglePause();
        return;
      }
      if (this.paused) {
        if (k === 'e') {
          this.triggerExtract();
        }
        return;
      }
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
      } else if (k === 'a') {
        this.toggleAutoMine();
      }
    }
  }

  update(dt: number): void {
    this.timeSec += dt;

    const bankTarget = this.persistent.credits;
    const bankDiff = bankTarget - this.displayedBank;
    if (Math.abs(bankDiff) < 0.5) {
      this.displayedBank = bankTarget;
    } else {
      this.displayedBank += bankDiff * Math.min(1, dt * 14);
    }

    const bagTarget = this.run ? this.run.bag : 0;
    const bagDiff = bagTarget - this.displayedBag;
    if (Math.abs(bagDiff) < 0.5) {
      this.displayedBag = bagTarget;
    } else {
      this.displayedBag += bagDiff * Math.min(1, dt * 16);
    }

    if (this.transitionTimer > 0) {
      this.transitionTimer = Math.max(0, this.transitionTimer - dt);
    }
    if (this.gateFlash > 0) {
      this.gateFlash = Math.max(0, this.gateFlash - dt * 1.6);
    }
    if (this.descentBanner) {
      this.descentBanner.timer -= dt;
      if (this.descentBanner.timer <= 0) {
        this.descentBanner = null;
      }
    }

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
    if (!this.paused && this.extractArmed) {
      this.extractArmedTimer -= dt;
      if (this.extractArmedTimer <= 0 || (this.run && this.run.bag > 0)) {
        this.extractArmed = false;
      }
    }

    this.synth.updateMusic(dt, {
      screen: this.screen,
      stratum: this.run ? this.run.stratum : this.persistent.selectedStartStratum,
      frenzy: Boolean(this.run && this.run.frenzyTimer > 0),
      paused: this.paused,
    });

    if (this.screen === 'mining' && this.run && this.paused) {
      return;
    }

    this.juice.update(dt);
    if (this.juice.isFrozen()) {
      return;
    }

    if (this.screen === 'mining' && this.run) {
      const tilePos = pixelToTile(this.pointerX, this.pointerY, this.run.cols, this.run.rows);
      const autoMineActive =
        this.persistent.upgrades.N15 >= 1 &&
        this.persistent.autoMineEnabled &&
        tilePos !== null;
      const events = stepRun(
        this.run,
        this.persistent,
        {
          pointerDown: this.pointerDown || autoMineActive,
          pointerCol: tilePos ? tilePos.col : null,
          pointerRow: tilePos ? tilePos.row : null,
        },
        dt,
        this.prng
      );

      if (events.length > 0) {
        if (events.some((ev) => ev.type === 'gate_open')) {
          this.gateFlash = 1.0;
        }
        const layout = computeGridLayout(this.run.cols, this.run.rows);
        this.juice.consumeEvents(events, this.run.stratum, layout);
        this.synth.handleEvents(events);
      }

      if (this.run.ended && this.run.summary) {
        const summary = this.run.summary;
        this.saveToStorage();
        this.run = null;
        this.pointerDown = false;
        this.paused = false;
        this.extractArmed = false;
        this.descentBanner = null;
        this.gateFlash = 0;
        this.displayedBag = 0;
        this.startScreenTransition();
        if (summary.outcome === 'victory') {
          this.summaryOverlay = null;
          this.screen = 'victory';
        } else {
          this.summaryOverlay = summary;
          this.screen = 'workshop';
        }
      }
    }
  }

  private computeDesiredCursor(tilePos: { col: number; row: number } | null): string {
    const x = this.pointerX;
    const y = this.pointerY;
    if (
      pointInRect(x, y, MUSIC_BTN_RECT) ||
      pointInRect(x, y, MUTE_BTN_RECT) ||
      pointInRect(x, y, FULLSCREEN_BTN_RECT)
    ) {
      return 'pointer';
    }

    if (this.screen === 'title') {
      const hasSave = this.persistent.stats.runsCompleted > 0 || this.persistent.credits > 0;
      if (pointInRect(x, y, getTitlePlayBtnRect(hasSave))) return 'pointer';
      if (hasSave && pointInRect(x, y, TITLE_NEW_BTN_RECT)) return 'pointer';
      return 'default';
    }

    if (this.screen === 'mining' && this.run) {
      if (this.paused) {
        if (
          pointInRect(x, y, PAUSE_MUSIC_DEC_RECT) ||
          pointInRect(x, y, PAUSE_MUSIC_INC_RECT) ||
          pointInRect(x, y, PAUSE_SFX_DEC_RECT) ||
          pointInRect(x, y, PAUSE_SFX_INC_RECT) ||
          pointInRect(x, y, PAUSE_RESUME_BTN_RECT) ||
          pointInRect(x, y, PAUSE_EXTRACT_BTN_RECT)
        ) {
          return 'pointer';
        }
        return 'default';
      }
      if (pointInRect(x, y, EXTRACT_BTN_RECT)) return 'pointer';
      const isFinalSanctuary = this.run.stratum === 5 && this.run.subLevel === 3;
      if (this.run.gateOpen && !isFinalSanctuary && pointInRect(x, y, DESCEND_BTN_RECT)) {
        return 'pointer';
      }
      if (this.persistent.upgrades.N15 >= 1 && pointInRect(x, y, AUTO_MINE_BTN_RECT)) {
        return 'pointer';
      }
      for (const tid of ['pickaxe', 'sweeper', 'blaster'] as const) {
        if (isToolUnlocked(tid, this.persistent) && pointInRect(x, y, TOOL_BTN_RECTS[tid])) {
          return 'pointer';
        }
      }
      if (tilePos) return 'crosshair';
      return 'default';
    }

    if (this.screen === 'workshop') {
      if (this.summaryOverlay) {
        return pointInRect(x, y, SUMMARY_CLOSE_BTN_RECT) ? 'pointer' : 'default';
      }
      for (const id of NODE_IDS) {
        if (pointInRect(x, y, NODE_POSITIONS[id])) return 'pointer';
      }
      if (canBuyNode(this.selectedNode, this.persistent) && pointInRect(x, y, BUY_NODE_BTN_RECT)) {
        return 'pointer';
      }
      for (const s of [1, 2, 3, 4, 5] as const) {
        if (s <= this.persistent.maxStratumUnlocked && pointInRect(x, y, STRATUM_SELECT_RECTS[s])) {
          return 'pointer';
        }
      }
      const maxSub = getMaxUnlockedSubLevelForStratum(
        this.persistent,
        this.persistent.selectedStartStratum
      );
      for (const lv of [1, 2, 3] as SubLevel[]) {
        if (lv <= maxSub && pointInRect(x, y, SUBLEVEL_SELECT_RECTS[lv])) {
          return 'pointer';
        }
      }
      if (pointInRect(x, y, START_RUN_BTN_RECT)) return 'pointer';
      if (this.persistent.coreDefeated && pointInRect(x, y, OVERDRIVE_BTN_RECT)) return 'pointer';
      if (
        pointInRect(x, y, EXPORT_BTN_RECT) ||
        pointInRect(x, y, IMPORT_BTN_RECT) ||
        pointInRect(x, y, RESET_BTN_RECT)
      ) {
        return 'pointer';
      }
      return 'default';
    }

    if (this.screen === 'victory') {
      if (
        pointInRect(x, y, VICTORY_OVERDRIVE_BTN_RECT) ||
        pointInRect(x, y, VICTORY_CONTINUE_BTN_RECT)
      ) {
        return 'pointer';
      }
    }

    return 'default';
  }

  private updateCursor(tilePos: { col: number; row: number } | null): void {
    const desired = this.computeDesiredCursor(tilePos);
    if (desired !== this.lastCursor) {
      this.lastCursor = desired;
      this.viewport.canvas.style.cursor = desired;
    }
  }

  render(): void {
    const tilePos =
      this.screen === 'mining' && this.run
        ? pixelToTile(this.pointerX, this.pointerY, this.run.cols, this.run.rows)
        : null;
    this.updateCursor(tilePos);
    const vols = this.synth.getVolumes();
    const state: RenderContextState = {
      screen: this.screen,
      persistent: this.persistent,
      run: this.run,
      selectedNode: this.selectedNode,
      pointerX: this.pointerX,
      pointerY: this.pointerY,
      pointerCol: tilePos ? tilePos.col : null,
      pointerRow: tilePos ? tilePos.row : null,
      pointerDown: this.uiPointerDown,
      timeSec: this.timeSec,
      renderScale: this.viewport.getRenderScale(),
      isFullscreen: this.viewport.isFullscreen(),
      resetArmed: this.resetArmed,
      paused: this.paused,
      extractArmed: this.extractArmed,
      toastText: this.toastText,
      displayedBank: Math.round(this.displayedBank),
      displayedBag: Math.round(this.displayedBag),
      musicMuted: vols.musicMuted,
      musicVolume: vols.music,
      sfxVolume: vols.sfx,
      gateFlash: this.gateFlash,
      transitionAlpha:
        this.transitionTimer > 0 ? this.transitionTimer / this.transitionDuration : 0,
      descentBanner: this.descentBanner
        ? {
            zone: this.descentBanner.zone,
            mod: this.descentBanner.mod,
            progress: 1 - this.descentBanner.timer / this.descentBanner.duration,
          }
        : null,
      summaryOverlay: this.summaryOverlay,
    };
    this.renderer.render(this.viewport.ctx, state, this.juice);
  }
}
