import './style.css';
import { loadSave } from './systems/storage';
import { GameEngine } from './game/GameEngine';
import { UIController } from './ui/UIController';

const stage = document.getElementById('phone-stage') as HTMLElement;
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

const save = loadSave();

let ui: UIController;

const engine = new GameEngine(stage, canvas, save, {
  onStateChange: (state) => ui?.onStateChange(state),
  onHudUpdate: (snap) => ui?.onHudUpdate(snap),
  onZoneChange: (zone, showSpeedUp) => ui?.onZoneChange(zone, showSpeedUp),
  onPopup: (ev) => ui?.onPopup(ev),
  onGameOver: (stats) => ui?.onGameOver(stats),
  onMissionToast: (toast) => ui?.showToast(toast),
  onSpeedFX: (intensity) => ui?.onSpeedFX(intensity),
  onDangerFX: (intensity) => ui?.onDangerFX(intensity),
  onFlash: (color) => ui?.onFlash(color),
  onFirstMove: () => ui?.onFirstMove(),
  onColorChange: (colorCss, isRainbow) => ui?.onColorChange(colorCss, isRainbow),
});

ui = new UIController(engine, save);
ui.onStateChange('TITLE');
