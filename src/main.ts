import '@fontsource/chakra-petch/700.css';
import { PixelViewport } from './render/viewport';
import { GameController } from './ui/controller';
import { attachInput } from './ui/input';

async function bootstrap(): Promise<void> {
  if (document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, 350)),
    ]);
  }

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
    onVisibilityChange: (hidden) => controller.onVisibilityChange(hidden),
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

void bootstrap();
