export const LOGICAL_W = 640;
export const LOGICAL_H = 360;

export class PixelViewport {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  private scale = 1;
  private isIntegerScale = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.canvas.width = LOGICAL_W;
    this.canvas.height = LOGICAL_H;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('No se pudo inicializar el contexto 2D del Canvas.');
    }
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
    this.resize();
  }

  resize(): void {
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const rawScale = Math.min(vw / LOGICAL_W, vh / LOGICAL_H);

    if (rawScale >= 2) {
      this.scale = Math.floor(rawScale);
      this.isIntegerScale = true;
    } else {
      this.scale = rawScale;
      this.isIntegerScale = false;
    }

    const displayW = Math.max(1, Math.floor(LOGICAL_W * this.scale));
    const displayH = Math.max(1, Math.floor(LOGICAL_H * this.scale));
    this.canvas.style.width = `${displayW}px`;
    this.canvas.style.height = `${displayH}px`;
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
