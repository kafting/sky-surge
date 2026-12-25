import { GameState } from '../types';

export interface InputCallbacks {
  getState: () => GameState;
  onUnlockAudio: () => void;
  onSteerDelta: (deltaX: number) => void;
  onKeySteer: (axis: number) => void;
  onJump: () => void;
  onPauseToggle: () => void;
  onHangarRotate: (deltaRad: number) => void;
}

const STEER_SENSITIVITY = 9.4;

export class InputController {
  private el: HTMLElement;
  private cb: InputCallbacks;
  private activePointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private lastX = 0;
  private startTime = 0;
  private movedDist = 0;
  private swipeJumpFired = false;
  private keys = new Set<string>();

  constructor(el: HTMLElement, cb: InputCallbacks) {
    this.el = el;
    this.cb = cb;

    this.el.addEventListener('pointerdown', this.onPointerDown, { passive: false });
    window.addEventListener('pointermove', this.onPointerMove, { passive: false });
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  public destroy(): void {
    this.el.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  }

  public pollKeyboard(): void {
    let axis = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) axis -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) axis += 1;
    this.cb.onKeySteer(axis);
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.cb.onUnlockAudio();
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, [data-ui-stop], .hangar-strip, .modal-card')) return;

    const state = this.cb.getState();
    if (state !== 'PLAYING' && state !== 'HANGAR') return;

    this.activePointerId = e.pointerId;
    this.startX = this.lastX = e.clientX;
    this.startY = e.clientY;
    this.startTime = performance.now();
    this.movedDist = 0;
    this.swipeJumpFired = false;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.activePointerId === null || e.pointerId !== this.activePointerId) return;

    const state = this.cb.getState();
    const dx = e.clientX - this.lastX;
    this.lastX = e.clientX;
    this.movedDist += Math.abs(dx);

    if (state === 'HANGAR') {
      this.cb.onHangarRotate(dx * 0.011);
      return;
    }

    if (state !== 'PLAYING') return;
    e.preventDefault();

    const w = Math.max(260, this.el.clientWidth || 390);
    this.cb.onSteerDelta((dx / w) * STEER_SENSITIVITY);

    if (!this.swipeJumpFired && e.clientY - this.startY < -36) {
      this.swipeJumpFired = true;
      this.cb.onJump();
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.activePointerId === null || e.pointerId !== this.activePointerId) return;
    const state = this.cb.getState();
    const elapsed = performance.now() - this.startTime;

    if (
      state === 'PLAYING' &&
      !this.swipeJumpFired &&
      elapsed < 210 &&
      Math.hypot(e.clientX - this.startX, e.clientY - this.startY) < 16 &&
      this.movedDist < 18
    ) {
      this.cb.onJump();
    }

    this.activePointerId = null;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.cb.onUnlockAudio();
    if (
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown'
    ) {
      e.preventDefault();
    }
    this.keys.add(e.code);

    if (e.repeat) return;

    const state = this.cb.getState();
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (state === 'PLAYING' || state === 'PAUSED') this.cb.onPauseToggle();
      return;
    }

    if (state === 'PLAYING' && (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW')) {
      this.cb.onJump();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };
}
