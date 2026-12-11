import type { PixelViewport } from '../render/viewport';

export interface InputCallbacks {
  onPointerMove: (x: number, y: number) => void;
  onPointerDown: (x: number, y: number) => void;
  onPointerUp: () => void;
  onWheel: (deltaY: number) => void;
  onKeyDown: (key: string) => boolean | void;
  onVisibilityHidden?: () => void;
  onVisibilityChange?: (hidden: boolean) => void;
}

export function attachInput(viewport: PixelViewport, callbacks: InputCallbacks): () => void {
  const { canvas } = viewport;

  const handlePointerMove = (e: PointerEvent) => {
    const pos = viewport.clientToLogical(e.clientX, e.clientY);
    callbacks.onPointerMove(pos.x, pos.y);
  };

  const handlePointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    canvas.setPointerCapture?.(e.pointerId);
    const pos = viewport.clientToLogical(e.clientX, e.clientY);
    callbacks.onPointerDown(pos.x, pos.y);
  };

  const handlePointerUp = (e: PointerEvent) => {
    if (canvas.hasPointerCapture?.(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    callbacks.onPointerUp();
  };

  const handleWheel = (e: WheelEvent) => {
    e.preventDefault();
    callbacks.onWheel(e.deltaY);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    if (
      e.target instanceof HTMLElement &&
      (e.target.closest('dialog[open]') ||
        e.target.tagName === 'TEXTAREA' ||
        e.target.tagName === 'INPUT')
    ) {
      return;
    }
    if (callbacks.onKeyDown(e.key) === true) {
      e.preventDefault();
    }
  };

  const handleResize = () => viewport.resize();
  const handleVisibilityChange = () => {
    callbacks.onVisibilityChange?.(document.hidden);
    if (document.hidden) {
      callbacks.onVisibilityHidden?.();
    }
  };

  canvas.addEventListener('pointermove', handlePointerMove);
  canvas.addEventListener('pointerdown', handlePointerDown);
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerUp);
  canvas.addEventListener('wheel', handleWheel, { passive: false });
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('resize', handleResize);
  document.addEventListener('fullscreenchange', handleResize);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return () => {
    canvas.removeEventListener('pointermove', handlePointerMove);
    canvas.removeEventListener('pointerdown', handlePointerDown);
    window.removeEventListener('pointerup', handlePointerUp);
    window.removeEventListener('pointercancel', handlePointerUp);
    canvas.removeEventListener('wheel', handleWheel);
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('resize', handleResize);
    document.removeEventListener('fullscreenchange', handleResize);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  };
}
