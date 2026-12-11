import { PixelViewport } from './render/viewport';
import { GameController } from './ui/controller';
import { attachInput } from './ui/input';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas');
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Elemento #game-canvas no encontrado.');
  }

  const viewport = new PixelViewport(canvas);
  const controller = new GameController(viewport);

  attachInput(viewport, {
    onPointerMove: (x, y) => controller.onPointerMove(x, y),
    onPointerDown: (x, y) => controller.onPointerDown(x, y),
    onPointerUp: () => controller.onPointerUp(),
    onWheel: (deltaY) => controller.onWheel(deltaY),
    onKeyDown: (key) => controller.onKeyDown(key),
  });

  let lastMs = performance.now();
  const frame = (nowMs: number) => {
    const dt = Math.min(0.05, Math.max(0, (nowMs - lastMs) / 1000));
    lastMs = nowMs;
    controller.update(dt);
    controller.render();
    window.requestAnimationFrame(frame);
  };

  window.requestAnimationFrame(frame);
}

bootstrap();
