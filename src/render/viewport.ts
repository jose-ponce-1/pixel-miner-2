export const LOGICAL_W = 800;
export const LOGICAL_H = 450;
export const RENDER_SCALE = 2;

export class PixelViewport {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  private scale = 1;
  private isIntegerScale = false;
  private renderScale = RENDER_SCALE;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderScale = this.computeRenderScale();
    this.canvas.width = Math.round(LOGICAL_W * this.renderScale);
    this.canvas.height = Math.round(LOGICAL_H * this.renderScale);

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('No se pudo inicializar el contexto 2D del Canvas.');
    }
    this.ctx = ctx;
    this.ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    this.resize();
  }

  private computeRenderScale(): number {
    const dpr =
      typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
        ? window.devicePixelRatio
        : 1;
    return Math.max(2, Math.min(3, Math.round(dpr * 2) / 2));
  }

  getRenderScale(): number {
    return this.renderScale;
  }

  resize(): void {
    const nextRenderScale = this.computeRenderScale();
    if (nextRenderScale !== this.renderScale) {
      this.renderScale = nextRenderScale;
      this.canvas.width = Math.round(LOGICAL_W * this.renderScale);
      this.canvas.height = Math.round(LOGICAL_H * this.renderScale);
    }

    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    this.scale = Math.min(vw / LOGICAL_W, vh / LOGICAL_H);
    this.isIntegerScale = Number.isInteger(this.scale);

    const displayW = Math.max(1, Math.floor(LOGICAL_W * this.scale));
    const displayH = Math.max(1, Math.floor(LOGICAL_H * this.scale));
    this.canvas.style.width = `${displayW}px`;
    this.canvas.style.height = `${displayH}px`;
    this.ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  getScaleInfo(): { scale: number; integer: boolean } {
    return { scale: this.scale, integer: this.isIntegerScale };
  }

  clientToLogical(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { x: -1, y: -1 };
    }
    const x = Math.floor(((clientX - rect.left) / rect.width) * LOGICAL_W);
    const y = Math.floor(((clientY - rect.top) / rect.height) * LOGICAL_H);
    return { x, y };
  }

  isFullscreen(): boolean {
    return Boolean(document.fullscreenElement);
  }

  async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        const target = this.canvas.parentElement ?? document.documentElement;
        await target.requestFullscreen();
      }
    } catch {
      // Ignorar si el navegador bloquea Fullscreen sin gesto o en entorno restringido
    }
  }
}
