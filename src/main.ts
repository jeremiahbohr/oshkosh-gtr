/**
 * Thin composition root for OSHKOSH GTR (3D Third-Person Open-World Sandbox).
 *
 * Wires together the independent deep modules:
 * - WorldSimulation (pure headless game logic — unchanged across 2.5D/3D renderers!)
 * - ThirdPersonCamera + ThreeRenderer (3D WebGL skyline, vehicles & customizable protagonist)
 * - SynthAudio (procedural Web Audio synthwave radio & SFX)
 * - SaveClient (local Node/SQLite primary + IndexedDB fallback)
 * - HudController (DOM overlay, radar frame, crosshair & modals)
 * - WelcomeScreen (GTA Title Screen, Save-Slot Launcher & Live 3D Avatar Creator)
 */

import { GameAnalytics } from './analytics/Analytics';
import { SynthAudio } from './audio/SynthAudio';
import { CITY_META, DEFAULT_STARTING_CITY, isPlaneVehicle } from './engine/Catalog';
import { WorldSimulation } from './engine/WorldSimulation';
import { parseSaveFile, SaveClient, serializeSaveFile } from './persistence/SaveClient';
import { AssetRegistry } from './render/AssetRegistry';
import { type GraphicsPresetId, nextGraphicsPreset } from './render/GraphicsQuality';
import { ThirdPersonCamera } from './render/ThirdPersonCamera';
import { ThreeRenderer } from './render/ThreeRenderer';
import type { CityId, InputState, MissionId } from './shared/types';
import { GamepadControls, type GamepadMenuContext } from './ui/GamepadControls';
import { HudController } from './ui/HudController';
import { TouchControls } from './ui/TouchControls';
import { WelcomeScreen } from './ui/WelcomeScreen';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement | null;
const hudRoot = document.getElementById('hud-root') as HTMLElement;

const audio = new SynthAudio();
const saveClient = new SaveClient();
const assets = new AssetRegistry();
// Anonymous gameplay counts (GoatCounter). Off until a site code is set in src/analytics/config.ts.
const analytics = new GameAnalytics();

const keys = new Set<string>();
let mouseLeftDown = false;
let mouseRightDown = false;
let pendingInteract = false;
let pendingWeaponSlot: number | null = null;
let pendingWeaponCycle = 0;
let lastPointerX = 0;
let lastPointerY = 0;
let mouseScreenX = window.innerWidth * 0.5;
let mouseScreenY = window.innerHeight * 0.5;
let aimMode: 'mouse' | 'rotation' = 'rotation';

const world = new WorldSimulation(
  {
    onOpenPoiModal: (poi) => {
      analytics.visit(poi.kind);
      world.state.paused = true;
      if (document.pointerLockElement) document.exitPointerLock?.();
      void hud.openPoiModal(poi, world.state);
    },
  },
  DEFAULT_STARTING_CITY,
);

try {
  if (localStorage.getItem('neon_vice_lane_assist') === '0') {
    world.setDrivingAssist(false);
  }
} catch {
  // Ignore storage restrictions
}

function toggleLaneAssist(): void {
  const on = world.toggleDrivingAssist();
  try {
    localStorage.setItem('neon_vice_lane_assist', on ? '1' : '0');
  } catch {
    // Ignore storage restrictions
  }
  hud.pushToast(
    on ? 'LANE ASSIST: ON (AUTO-CENTERING)' : 'LANE ASSIST: OFF (MANUAL STEERING)',
    'neon',
    2000,
  );
}

function applyGraphicsPreset(id: GraphicsPresetId, announce = true): void {
  if (!renderer) return;
  const cfg = renderer.setGraphicsPreset(id);
  hud.setGraphicsPreset(cfg.id);
  if (announce) {
    hud.pushToast(`GRAPHICS: ${cfg.label} [G]`, 'neon', 2400);
  }
}

function cycleGraphicsPreset(): void {
  if (!renderer) return;
  const next = nextGraphicsPreset(renderer.getGraphicsPreset(), 1);
  applyGraphicsPreset(next, true);
}

const camera = new ThirdPersonCamera(window.innerWidth / Math.max(1, window.innerHeight));

function cycleCameraView(): void {
  const mode = camera.cycleViewMode();
  const inCar = Boolean(world.state.player.vehicleId);
  const label =
    mode === 'first_person'
      ? inCar
        ? 'CAMERA: HOOD CAM [V]'
        : 'CAMERA: FIRST-PERSON [V]'
      : mode === 'close'
        ? 'CAMERA: CLOSE ACTION CAM [V]'
        : 'CAMERA: THIRD-PERSON CHASE [V]';
  hud.pushToast(label, 'neon', 2000);
}

// Tablet touch controls (virtual stick + buttons + drag-to-look). Hidden unless played by touch.
const touch = new TouchControls(canvas, {
  onLook: (dx, dy) => {
    camera.addLookDelta(dx, dy);
    aimMode = 'rotation';
  },
  onInteract: () => {
    pendingInteract = true;
  },
  onCycleWeapon: () => {
    pendingWeaponCycle += 1;
  },
  onCycleCamera: () => cycleCameraView(),
  onToggleMap: () => toggleMapMenu(),
});

// Local Wisconsin stations drop out in San Bohr City; keep the radio labels in step when that happens.
audio.onAutoRetune = (station) => {
  hud.setRadioStatus(station.name, audio.isMuted());
  welcome.setRadioStatus(station.name, audio.isMuted());
};

function cycleRadio(delta: number): void {
  const station = audio.cycleRadio(delta);
  hud.setRadioStatus(station.name, audio.isMuted());
  hud.pushToast(`RADIO: ${station.name}`, 'neon', 1800);
}

// Game controller (Gamepad API). Feeds the same input path as keys, mouse and touch.
const gamepad = new GamepadControls({
  onLook: (dx, dy) => {
    camera.addLookDelta(dx, dy);
    aimMode = 'rotation';
    analytics.noteInput();
  },
  onInteract: () => {
    pendingInteract = true;
  },
  onCycleWeapon: (delta) => {
    pendingWeaponCycle += delta;
  },
  onCycleCamera: () => cycleCameraView(),
  onPause: () => togglePauseMenu(),
  onMap: () => toggleMapMenu(),
  onPhone: () => togglePhoneMenu(),
  onRadio: (delta) => cycleRadio(delta),
  onLaneAssist: () => toggleLaneAssist(),
  onConnected: () => {
    analytics.noteInput('controller');
    hud.pushToast('CONTROLLER CONNECTED', 'neon', 2200);
  },
  onDisconnected: () => hud.pushToast('CONTROLLER DISCONNECTED', 'alert', 2200),
});

/** What the controller should drive while a menu or the title screen is open. */
function gamepadMenuContext(): GamepadMenuContext | null {
  if (hud.isModalOpen()) {
    const host = hudRoot.querySelector<HTMLElement>('#hud-modal-host');
    if (!host) return null;
    const mode = hud.getModalMode();
    return {
      container: host,
      minigame: mode === 'arcade' || mode === 'cornhole' || mode === 'titletown',
      onBack: () => togglePauseMenu(),
    };
  }
  if (welcome.isOpen()) {
    const root = document.getElementById('welcome-screen-root');
    if (!root) return null;
    return {
      container: root,
      minigame: false,
      onBack: () => root.querySelector<HTMLElement>('#welcome-load-back, #creator-back')?.click(),
    };
  }
  return null;
}

/** Over-the-shoulder aim: right mouse held, the touch AIM toggle, or the controller's left trigger. */
function isAimHeld(): boolean {
  return mouseRightDown || touch.isAiming() || gamepad.aim;
}
let renderer: ThreeRenderer | null = null;
let lastRenderedCityId: CityId = world.city.cityId;
let isCityLoading = false;

function beginCityTransition(city: typeof world.city): void {
  if (!renderer || isCityLoading) return;
  isCityLoading = true;
  const meta = CITY_META[city.cityId];
  const title =
    city.cityId === 'lambeau_north'
      ? 'LOADING LAMBEAU...'
      : city.cityId === 'oshkosh'
        ? 'LOADING OSHKOSH CITY...'
        : `LOADING ${meta.name}...`;
  hud.showCityLoading(title, meta.subtitle);
  keys.clear();
  mouseLeftDown = false;
  mouseRightDown = false;
  pendingInteract = false;
  touch.reset();

  const r = renderer;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      r.loadCity(city);
      lastRenderedCityId = city.cityId;
      camera.snapBehind(world.state.player.x, world.state.player.y, world.state.player.angle);
      hud.hideCityLoading();
      isCityLoading = false;
      lastFrameTime = performance.now();
      accumulator = 0;
    });
  });
}

async function applyImportedSaveFile(rawJson: string): Promise<{ ok: boolean; message: string }> {
  const snap = parseSaveFile(rawJson);
  if (!snap) {
    return { ok: false, message: 'Invalid save file format. Choose an exported .json backup.' };
  }
  const summary = await saveClient.saveSlot('slot_1', snap);
  hud.setBackendStatus(summary.backend);
  world.loadSaveSnapshot(snap);
  if (world.city.cityId !== lastRenderedCityId) {
    renderer?.loadCity(world.city);
    lastRenderedCityId = world.city.cityId;
  }
  camera.snapBehind(world.state.player.x, world.state.player.y, world.state.player.angle);
  const label = (snap.player?.name || 'Player').toUpperCase();
  hud.pushToast(`IMPORTED SAVE: ${label} IN ${CITY_META[world.city.cityId].name}!`, 'success', 3600);
  return { ok: true, message: `Imported ${label}'s save into Campaign Slot 1.` };
}

function downloadSaveBackupFile(): void {
  const snap = world.exportSaveSnapshot(`${world.state.player.name || 'Player'} Backup`);
  const json = serializeSaveFile(snap);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const cleanName = (world.state.player.name || 'player')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'player';
  const dateStamp = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = url;
  link.download = `oshkosh-gtr-save-${cleanName}-${dateStamp}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  hud.pushToast('EXPORTED .JSON SAVE BACKUP', 'success', 2600);
}

const hud = new HudController(hudRoot, {
  onTogglePause: () => togglePauseMenu(),
  onToggleGuide: () => toggleGuideMenu(),
  onToggleMap: () => toggleMapMenu(),
  onTogglePhone: () => togglePhoneMenu(),
  onStartMission: (missionId: MissionId) => {
    const res = world.startCampaignMission(missionId);
    const uiEvents = world.drainUiEvents();
    if (uiEvents.length > 0) {
      hud.ingestEvents(uiEvents);
      audio.playEvents(uiEvents);
    }
    if (res.ok) {
      analytics.mission(missionId, 'start');
      hud.closeModal();
      world.state.paused = false;
    }
    return res;
  },
  onAbortMission: () => {
    const abortingId = world.state.activeMission?.id ?? null;
    const res = world.abortActiveMission();
    if (res.ok && abortingId) analytics.mission(abortingId, 'abort');
    const uiEvents = world.drainUiEvents();
    if (uiEvents.length > 0) {
      hud.ingestEvents(uiEvents);
      audio.playEvents(uiEvents);
    }
    return res;
  },
  onStartArcadeGame: (cost) => {
    const res = world.startArcadeMinigame(cost);
    const uiEvents = world.drainUiEvents();
    if (uiEvents.length > 0) {
      hud.ingestEvents(uiEvents);
      audio.playEvents(uiEvents);
    }
    return res;
  },
  onFinishArcadeGame: (result) => {
    const res = world.completeArcadeMinigame(result);
    const uiEvents = world.drainUiEvents();
    if (uiEvents.length > 0) {
      analytics.ingest(uiEvents);
      hud.ingestEvents(uiEvents);
      audio.playEvents(uiEvents);
    }
    return res;
  },
  onMinigameStart: (game) => analytics.minigameStart(game),
  onMinigameEnd: (game, won) => analytics.minigameEnd(game, won),
  onCycleRadio: () => {
    const station = audio.cycleRadio();
    hud.setRadioStatus(station.name, audio.isMuted());
    hud.pushToast(`TUNED TO ${station.name}`, 'neon', 2000);
  },
  onToggleMute: () => {
    const muted = audio.toggleMute();
    hud.setRadioStatus(audio.getCurrentStation().name, muted);
  },
  onToggleLaneAssist: () => toggleLaneAssist(),
  onSetGraphicsPreset: (preset) => applyGraphicsPreset(preset, true),
  onShopAction: (actionId) => {
    const res = world.performShopAction(actionId);
    const uiEvents = world.drainUiEvents();
    if (uiEvents.length > 0) {
      hud.ingestEvents(uiEvents);
      audio.playEvents(uiEvents);
      if (uiEvents.some((ev) => ev.type === 'interior_transition')) {
        hud.closeModal();
        world.state.paused = false;
        camera.snapBehind(world.state.player.x, world.state.player.y, world.state.player.angle);
      }
    }
    return res;
  },
  onSaveSlot: async (slotId, slotName) => {
    const snap = world.exportSaveSnapshot(slotName);
    const summary = await saveClient.saveSlot(slotId, snap);
    hud.setBackendStatus(summary.backend);
  },
  onLoadSlot: async (slotId) => {
    const snap = await saveClient.loadSlot(slotId);
    if (snap) {
      world.loadSaveSnapshot(snap);
      if (world.city.cityId !== lastRenderedCityId) {
        renderer?.loadCity(world.city);
        lastRenderedCityId = world.city.cityId;
      }
      camera.snapBehind(world.state.player.x, world.state.player.y, world.state.player.angle);
      hud.pushToast(`LOADED SAVE: ${snap.slotName.toUpperCase()}`, 'success');
    }
  },
  onDeleteSlot: async (slotId) => {
    await saveClient.deleteSlot(slotId);
  },
  onExportSave: () => {
    downloadSaveBackupFile();
  },
  onImportSave: async (rawJson) => applyImportedSaveFile(rawJson),
  onNewGame: () => {
    openNewGameAvatarCreator();
  },
  onOpenAvatarCreator: () => {
    world.state.paused = true;
    welcome.openWardrobeCreator(world.state.player.name, world.state.player.avatar);
  },
  onReturnToTitle: () => {
    world.state.paused = true;
    void welcome.openTitle();
  },
  onSetGpsWaypoint: (x, y, label) => {
    world.setGpsWaypoint(x, y, label);
    const active = world.state.gpsWaypoint;
    if (active) {
      hud.pushToast(`📍 GPS SET: ${(active.label || 'CUSTOM WAYPOINT').toUpperCase()}`, 'neon', 2600);
    }
  },
  onClearGpsWaypoint: () => {
    world.clearGpsWaypoint();
    hud.pushToast('📍 GPS WAYPOINT CLEARED', 'neon', 1800);
  },
  onRefreshSlots: async () => saveClient.listSlots(),
});

const welcome = new WelcomeScreen(document.body, {
  onContinue: async (slotId) => {
    const snap = await saveClient.loadSlot(slotId);
    if (snap) {
      world.loadSaveSnapshot(snap);
      renderer?.loadCity(world.city);
      lastRenderedCityId = world.city.cityId;
      world.state.paused = false;
      analytics.startGame('saved-game');
      camera.snapBehind(world.state.player.x, world.state.player.y, world.state.player.angle);
      hud.pushToast(
        `WELCOME BACK TO ${CITY_META[world.city.cityId].name}, ${world.state.player.name.toUpperCase()}!`,
        'success',
        3800,
      );
    }
  },
  onLoadSlot: async (slotId) => {
    const snap = await saveClient.loadSlot(slotId);
    if (snap) {
      world.loadSaveSnapshot(snap);
      renderer?.loadCity(world.city);
      lastRenderedCityId = world.city.cityId;
      world.state.paused = false;
      analytics.startGame('saved-game');
      camera.snapBehind(world.state.player.x, world.state.player.y, world.state.player.angle);
      hud.pushToast(
        `LOADED ${world.state.player.name.toUpperCase()} — ${snap.slotName.toUpperCase()}`,
        'success',
        3800,
      );
    }
  },
  onDeleteSlot: async (slotId) => {
    await saveClient.deleteSlot(slotId);
  },
  onImportSave: async (rawJson) => {
    const res = await applyImportedSaveFile(rawJson);
    if (res.ok) {
      world.state.paused = false;
      analytics.startGame('saved-game');
    }
    return res;
  },
  onRefreshSlots: async () => saveClient.listSlots(),
  onPreviewProfile: (name, avatar) => {
    world.updatePlayerProfile({ name, avatar });
  },
  onPreviewCity: (cityId) => {
    world.resetNewGame({
      name: world.state.player.name,
      avatar: world.state.player.avatar,
      cityId,
    });
    world.state.timeOfDay = 15.6;
    renderer?.loadCity(world.city);
    lastRenderedCityId = world.city.cityId;
  },
  onStartNewGame: (name, avatar, cityId) => {
    world.resetNewGame({ name, avatar, cityId });
    analytics.startGame('new-game', cityId);
    renderer?.loadCity(world.city);
    lastRenderedCityId = world.city.cityId;
    world.state.paused = false;
    camera.snapBehind(world.state.player.x, world.state.player.y, world.state.player.angle);
    hud.pushToast(
      `WELCOME TO ${CITY_META[world.city.cityId].name}, ${world.state.player.name.toUpperCase()}! PRESS [H] FOR CONTROLS • [E] TO DRIVE!`,
      'neon',
      4500,
    );
  },
  onSaveWardrobe: (name, avatar) => {
    world.updatePlayerProfile({ name, avatar });
    world.state.paused = false;
    camera.snapBehind(world.state.player.x, world.state.player.y, world.state.player.angle);
    hud.pushToast(`WARDROBE SAVED FOR ${world.state.player.name.toUpperCase()}!`, 'success', 2800);
  },
  onCancelWardrobe: (prevName, prevAvatar) => {
    world.updatePlayerProfile({ name: prevName, avatar: prevAvatar });
    world.state.paused = false;
    camera.snapBehind(world.state.player.x, world.state.player.y, world.state.player.angle);
  },
  onModeChange: (mode, context) => {
    const inGameplay = mode === 'hidden';
    hud.setHudVisible(inGameplay);
    if (!inGameplay) {
      if (mode === 'creator' && context === 'new_game') {
        world.resetNewGame({ cityId: welcome.getDraftCityId() });
        world.state.timeOfDay = 15.6;
        renderer?.loadCity(world.city);
        lastRenderedCityId = world.city.cityId;
      }
      world.state.paused = true;
      keys.clear();
      mouseLeftDown = false;
      mouseRightDown = false;
      if (document.pointerLockElement) document.exitPointerLock?.();
    }
  },
  onCycleRadio: (delta = 1) => {
    const station = audio.cycleRadio(delta);
    const muted = audio.isMuted();
    hud.setRadioStatus(station.name, muted);
    return { name: station.name, muted };
  },
  onToggleMute: () => {
    const muted = audio.toggleMute();
    const name = audio.getCurrentStation().name;
    hud.setRadioStatus(name, muted);
    return { name, muted };
  },
});

function openNewGameAvatarCreator(): void {
  welcome.openNewGameCreator();
}

function togglePauseMenu(): void {
  if (hud.isModalOpen()) {
    hud.closeModal();
    world.state.paused = false;
  } else {
    world.state.paused = true;
    if (document.pointerLockElement) document.exitPointerLock?.();
    void hud.openPauseModal(world.state);
  }
}

function toggleGuideMenu(): void {
  if (hud.getModalMode() === 'guide') {
    hud.closeModal();
    world.state.paused = false;
  } else {
    world.state.paused = true;
    if (document.pointerLockElement) document.exitPointerLock?.();
    hud.openGuideModal(world.state);
    try {
      localStorage.setItem('neon_vice_seen_guide', '1');
    } catch {
      // Ignore storage restrictions
    }
  }
}

function toggleMapMenu(): void {
  if (hud.getModalMode() === 'map') {
    hud.closeModal();
    world.state.paused = false;
  } else {
    world.state.paused = true;
    if (document.pointerLockElement) document.exitPointerLock?.();
    hud.openMapModal(world.state, world.city);
  }
}

function togglePhoneMenu(): void {
  if (hud.getModalMode() === 'phone') {
    hud.closeModal();
    world.state.paused = false;
  } else {
    world.state.paused = true;
    if (document.pointerLockElement) document.exitPointerLock?.();
    hud.openPhoneModal(world.state);
  }
}

function handleResize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.setViewport(w, h);
  renderer?.resize(w, h);
}

window.addEventListener('resize', handleResize);
handleResize();
camera.snapBehind(world.state.player.x, world.state.player.y, world.state.player.angle);

window.addEventListener('pointerdown', () => audio.unlock(), { passive: true });
window.addEventListener('touchstart', () => audio.unlock(), { passive: true });

// Keyboard listeners
window.addEventListener('keydown', (e) => {
  audio.unlock();
  const code = e.code;
  if (welcome.isOpen()) {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
      if (code === 'KeyR' || code === 'BracketRight' || code === 'BracketLeft') {
        const delta = code === 'BracketLeft' || (code === 'KeyR' && e.shiftKey) ? -1 : 1;
        const station = audio.cycleRadio(delta);
        const muted = audio.isMuted();
        hud.setRadioStatus(station.name, muted);
        welcome.setRadioStatus(station.name, muted);
      }
    }
    return;
  }

  if (code === 'Escape') {
    e.preventDefault();
    togglePauseMenu();
    return;
  }

  if (code === 'KeyH' || (e.key === '?' && !e.ctrlKey && !e.metaKey)) {
    e.preventDefault();
    toggleGuideMenu();
    return;
  }

  if (code === 'KeyM') {
    e.preventDefault();
    toggleMapMenu();
    return;
  }

  if (code === 'KeyP') {
    e.preventDefault();
    togglePhoneMenu();
    return;
  }

  const tag = (e.target as HTMLElement | null)?.tagName;
  if (
    tag !== 'INPUT' &&
    tag !== 'TEXTAREA' &&
    (code === 'KeyR' || code === 'BracketRight' || code === 'BracketLeft')
  ) {
    const delta = code === 'BracketLeft' || (code === 'KeyR' && e.shiftKey) ? -1 : 1;
    cycleRadio(delta);
    return;
  }

  if (hud.isModalOpen()) return;

  if (code === 'KeyE' || code === 'KeyF') {
    if (!keys.has(code)) pendingInteract = true;
  } else if (code === 'KeyK') {
    if (!keys.has(code)) {
      const wMode = world.toggleWeather();
      const isMidwest = world.city.cityId !== 'leonida_bay';
      const label =
        wMode === 'snow'
          ? 'WEATHER: OSHKOSH SNOWSTORM'
          : wMode === 'rain'
            ? isMidwest
              ? 'WEATHER: FOX VALLEY RAINSTORM'
              : 'WEATHER: TROPICAL RAINSTORM'
            : world.state.isWinterSeason
              ? 'WEATHER: CRISP WISCONSIN WINTER SUN'
              : isMidwest
                ? 'WEATHER: CLEAR WINNEBAGO SKIES'
                : 'WEATHER: CLEAR MIAMI SUN';
      hud.pushToast(label, 'neon', 2000);
    }
  } else if (code === 'KeyL') {
    if (!keys.has(code)) toggleLaneAssist();
  } else if (code === 'KeyG') {
    if (!keys.has(code)) cycleGraphicsPreset();
  } else if (code === 'KeyV') {
    if (!keys.has(code)) cycleCameraView();
  } else if (code === 'Digit1') pendingWeaponSlot = 1;
  else if (code === 'Digit2') pendingWeaponSlot = 2;
  else if (code === 'Digit3') pendingWeaponSlot = 3;
  else if (code === 'Digit4') pendingWeaponSlot = 4;
  else if (code === 'Digit5') pendingWeaponSlot = 5;
  else if (code === 'Digit6') pendingWeaponSlot = 6;
  else if (code === 'Digit7') pendingWeaponSlot = 7;
  else if (code === 'Digit8') pendingWeaponSlot = 8;
  else if (code === 'Tab') {
    e.preventDefault();
    pendingWeaponCycle += e.shiftKey ? -1 : 1;
  }

  keys.add(code);
});

window.addEventListener(
  'wheel',
  (e) => {
    if (welcome.isOpen() || hud.isModalOpen()) return;
    if (Math.abs(e.deltaY) > 4) {
      pendingWeaponCycle += e.deltaY > 0 ? 1 : -1;
    }
  },
  { passive: true },
);

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('blur', () => {
  keys.clear();
  mouseLeftDown = false;
  mouseRightDown = false;
});

// 3D GTA Mouse-Look: Pointer Lock on canvas click OR right-click drag fallback
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('mousedown', (e) => {
  audio.unlock();
  if (welcome.isOpen() || hud.isModalOpen()) return;

  lastPointerX = e.clientX;
  lastPointerY = e.clientY;

  if (e.button === 0) {
    mouseLeftDown = true;
  } else if (e.button === 2) {
    mouseRightDown = true;
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouseLeftDown = false;
  if (e.button === 2) mouseRightDown = false;
});

window.addEventListener('mousemove', (e) => {
  if (welcome.isOpen() || hud.isModalOpen()) return;

  if (document.pointerLockElement === canvas) {
    camera.addLookDelta(e.movementX, e.movementY);
    aimMode = 'rotation';
  } else if (mouseRightDown) {
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    camera.addLookDelta(dx, dy);
    aimMode = 'rotation';
  } else {
    mouseScreenX = e.clientX;
    mouseScreenY = e.clientY;
    aimMode = 'mouse';
  }
});

// Non-intrusive auto-save every 60 seconds
setInterval(() => {
  if (!renderer || world.state.paused) return;
  const snap = world.exportSaveSnapshot('Quick Auto-Save');
  void saveClient.saveSlot('autosave', snap).then((summary) => {
    hud.setBackendStatus(summary.backend);
  });
}, 60_000);

const FIXED_DT = 1 / 60;
let accumulator = 0;
let lastFrameTime = performance.now();

function collectAimTargets(): Array<{ x: number; y: number; radius: number; isNpc?: boolean }> {
  const { player, npcs, vehicles, interior } = world.state;
  const inInterior = interior !== 'none';
  const targets: Array<{ x: number; y: number; radius: number; isNpc?: boolean }> = [];
  for (const n of npcs) {
    if (inInterior ? !n.isIndoor : Boolean(n.isIndoor)) continue;
    targets.push({ x: n.x, y: n.y, radius: 13, isNpc: true });
  }
  if (!inInterior) {
    for (const v of vehicles) {
      if (v.id === player.vehicleId || v.sinking) continue;
      targets.push({ x: v.x, y: v.y, radius: v.kind === 'street_bike' ? 14 : 22 });
    }
  }
  return targets;
}

/** True while the player sits in one of the EAA airplanes. */
function isPilotingPlane(): boolean {
  const id = world.state.player.vehicleId;
  if (!id) return false;
  const v = world.state.vehicles.find((veh) => veh.id === id);
  return Boolean(v && isPlaneVehicle(v.kind));
}

function buildInputSnapshot(): InputState {
  const p = world.state.player;
  const inVehicle = Boolean(p.vehicleId);
  const inPlane = isPilotingPlane();
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aiming = isAimHeld();

  let aimWorld: { x: number; y: number; aimZone: 'upper' | 'lower' };
  // Touch play aims at the screen centre (with the same aim assist as pointer-lock).
  if (
    inVehicle ||
    aiming ||
    touch.active ||
    gamepad.active ||
    document.pointerLockElement === canvas
  ) {
    aimWorld = camera.getScreenAimWorldPoint(
      w * 0.5,
      h * 0.5,
      w,
      h,
      p.x,
      p.y,
      inVehicle ? undefined : collectAimTargets(),
    );
  } else if (aimMode === 'mouse') {
    aimWorld = camera.getScreenAimWorldPoint(
      mouseScreenX,
      mouseScreenY,
      w,
      h,
      p.x,
      p.y,
      collectAimTargets(),
    );
  } else {
    aimWorld = {
      x: p.x + Math.cos(p.angle) * 240,
      y: p.y + Math.sin(p.angle) * 240,
      aimZone: 'upper',
    };
  }

  // Right hand (Arrow keys) moves Jon Jon & drives cars; left hand (A/D/W/S) rotates 3D camera!
  // The touch stick adds into the same axes. In a car or a boat it goes through the touch driving
  // curve (dead zones, gentler steering ramp); on foot and in planes it is used as is.
  touch.updateDrive(FIXED_DT, inVehicle && !inPlane);
  const clampAxis = (v: number): number => Math.max(-1, Math.min(1, v));
  const rawRight = clampAxis(
    (keys.has('ArrowRight') ? 1 : 0) -
      (keys.has('ArrowLeft') ? 1 : 0) +
      touch.driveSteer +
      gamepad.moveX,
  );
  const rawForward = clampAxis(
    (keys.has('ArrowUp') ? 1 : 0) -
      (keys.has('ArrowDown') ? 1 : 0) +
      touch.driveThrottle -
      gamepad.moveY +
      gamepad.throttle -
      gamepad.brake,
  );

  let moveX: number;
  let moveY: number;

  if (inVehicle) {
    // Vehicle expects moveX = steering (-1 left, +1 right), moveY = -throttle (-1 gas, +1 brake)
    moveX = rawRight;
    moveY = -rawForward;
  } else {
    // On foot: project arrows onto the 3D camera's horizontal yaw so Up always walks forward!
    if (camera.viewMode === 'first_person') {
      p.angle = camera.yaw;
    }
    const fwdX = Math.cos(camera.yaw);
    const fwdY = Math.sin(camera.yaw);
    const rightX = -fwdY;
    const rightY = fwdX;
    moveX = fwdX * rawForward + rightX * rawRight;
    moveY = fwdY * rawForward + rightY * rawRight;
  }

  // Airplanes: Space / W / CLIMB pull the nose up, Shift / S / DIVE push it down.
  const climbHeld = keys.has('Space') || keys.has('KeyW') || touch.handbrake || gamepad.handbrake;
  const diveHeld =
    keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyS') || touch.boost || gamepad.boost;
  const pitchInput = inPlane ? (climbHeld ? 1 : 0) - (diveHeld ? 1 : 0) : 0;

  const input: InputState = {
    moveX,
    moveY,
    pitchInput,
    handbrake: !inPlane && (keys.has('Space') || touch.handbrake || gamepad.handbrake),
    boost: !inPlane && (keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.boost || gamepad.boost),
    fire: mouseLeftDown || keys.has('KeyJ') || touch.fire || gamepad.fire,
    isAiming: aiming,
    interactPressed: pendingInteract,
    aimWorldX: aimWorld.x,
    aimWorldY: aimWorld.y,
    aimZone: aimWorld.aimZone,
    weaponSlotPressed: pendingWeaponSlot,
    weaponCycleDelta: pendingWeaponCycle,
  };

  pendingInteract = false;
  pendingWeaponSlot = null;
  pendingWeaponCycle = 0;
  return input;
}

function frame(now: number): void {
  if (!renderer) return;
  const frameDt = Math.min((now - lastFrameTime) / 1000, 0.1);
  lastFrameTime = now;

  touch.setInVehicle(Boolean(world.state.player.vehicleId), isPilotingPlane());
  touch.setVisible(
    !isCityLoading && !welcome.isOpen() && !hud.isModalOpen() && !world.state.paused,
  );

  if (isCityLoading) {
    requestAnimationFrame(frame);
    return;
  }

  gamepad.poll(frameDt, Boolean(world.state.player.vehicleId), gamepadMenuContext());
  if (
    gamepad.moveX !== 0 ||
    gamepad.moveY !== 0 ||
    gamepad.throttle > 0 ||
    gamepad.brake > 0 ||
    gamepad.fire ||
    gamepad.boost
  ) {
    analytics.noteInput();
  }
  const modalMode = hud.getModalMode();
  analytics.tick(frameDt, {
    playing: !welcome.isOpen(),
    cityId: world.city.cityId,
    interior: world.state.interior,
    minigameOpen:
      hud.isModalOpen() &&
      (modalMode === 'arcade' || modalMode === 'cornhole' || modalMode === 'titletown'),
  });

  // Left-hand 360° keyboard camera orbit (A / D or Q / C) and pitch tilt (W / S) — no mouse required!
  if (!world.state.paused) {
    if (world.state.bustedSequence && !world.state.bustedSequence.respawned) {
      // Dramatic slow-mo GTA orbit around frustrated Jon Jon while getting arrested!
      camera.addLookDelta(240 * frameDt, 0);
    } else {
      const yawSpeed = 880 * frameDt; // Full 360° spin in ~2.5s
      const pitchSpeed = 420 * frameDt;
      const rotatedByKeys =
        keys.has('KeyA') ||
        keys.has('KeyQ') ||
        keys.has('KeyD') ||
        keys.has('KeyC') ||
        keys.has('KeyW') ||
        keys.has('KeyS');
      if (keys.has('KeyA') || keys.has('KeyQ')) camera.addLookDelta(-yawSpeed, 0);
      if (keys.has('KeyD') || keys.has('KeyC')) camera.addLookDelta(yawSpeed, 0);
      // In an airplane W / S fly the plane instead of tilting the camera.
      const flying = isPilotingPlane();
      if (keys.has('KeyW') && !flying) camera.addLookDelta(0, -pitchSpeed);
      if (keys.has('KeyS') && !flying) camera.addLookDelta(0, pitchSpeed);
      if (
        rotatedByKeys ||
        keys.has('ArrowLeft') ||
        keys.has('ArrowRight') ||
        keys.has('ArrowUp') ||
        keys.has('ArrowDown')
      ) {
        if (!world.state.player.vehicleId) {
          aimMode = 'rotation';
        }
      }
    }

    accumulator += frameDt;
    while (accumulator >= FIXED_DT) {
      const events = world.step(FIXED_DT, buildInputSnapshot());
      analytics.ingest(events);
      renderer.ingestEvents(events, camera);
      hud.ingestEvents(events);
      audio.playEvents(events);
      accumulator -= FIXED_DT;

      if (world.city.cityId !== lastRenderedCityId) {
        beginCityTransition(world.city);
        requestAnimationFrame(frame);
        return;
      }

      if (events.some((ev) => ev.type === 'respawn' || ev.type === 'interior_transition')) {
        camera.snapBehind(world.state.player.x, world.state.player.y, world.state.player.angle);
      }

      if (events.some((ev) => ev.type === 'mission_complete')) {
        const snap = world.exportSaveSnapshot('Quick Auto-Save');
        void saveClient.saveSlot('autosave', snap);
      }
    }
  }

  const p = world.state.player;
  const activeCar = p.vehicleId
    ? world.state.vehicles.find((v) => v.id === p.vehicleId) ?? null
    : null;
  const speed = activeCar ? activeCar.speed : Math.hypot(p.vx, p.vy);
  const boosting =
    Boolean(activeCar) &&
    (keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.boost || gamepad.boost) &&
    (activeCar?.nitro ?? 0) > 4;

  const welcomeMode = welcome.getMode();
  if (welcomeMode === 'title' || welcomeMode === 'load') {
    const titleFocus =
      world.city.cityId === 'oshkosh' ? { x: 4360, y: 3100 } : { x: 3550, y: 2450 };
    camera.updateTitleOrbit(titleFocus.x, titleFocus.y, now * 0.001);
    audio.step(frameDt, world.state, true, 0);
    canvas.classList.remove('custom-reticle');
    renderer.render(world.state, world.city, camera, frameDt, false, titleFocus);
    requestAnimationFrame(frame);
    return;
  }

  if (welcomeMode === 'creator') {
    const view = welcome.getPreviewView();
    camera.updateAvatarPreview(p.x, p.y, p.angle, view.spin, p.z, view.zoom);
    audio.step(frameDt, world.state, true, 0);
    canvas.classList.remove('custom-reticle');
    renderer.render(world.state, world.city, camera, frameDt, false, undefined, true);
    requestAnimationFrame(frame);
    return;
  }

  camera.update(
    p.x,
    p.y,
    activeCar ? activeCar.angle : p.angle,
    speed,
    Boolean(activeCar),
    boosting,
    isAimHeld(),
    world.city,
    frameDt,
    world.state.interior,
    activeCar ? activeCar.z : p.z,
    activeCar?.kind ?? null,
  );
  audio.step(frameDt, world.state, true, renderer.getRainBlend());
  const aimHeld = isAimHeld();
  renderer.render(world.state, world.city, camera, frameDt, aimHeld);

  // Compute exact 60Hz crosshair screen coordinates (tracks mouse OR Jon Jon's keyboard rotation!)
  const hasRangedWeapon =
    !activeCar && p.activeWeapon !== 'fists' && p.activeWeapon !== 'stun_baton';
  const showCrosshair = !hud.isModalOpen() && (hasRangedWeapon || (aimHeld && !activeCar));
  canvas.classList.toggle('custom-reticle', showCrosshair);

  let crosshairPos = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5, visible: showCrosshair };
  if (showCrosshair) {
    if (aimHeld || touch.active || gamepad.active || document.pointerLockElement === canvas) {
      crosshairPos = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5, visible: true };
    } else if (aimMode === 'mouse') {
      crosshairPos = { x: mouseScreenX, y: mouseScreenY, visible: true };
    } else {
      const projected = camera.projectWorldToScreen(
        p.x + Math.cos(p.angle) * 240,
        p.y + Math.sin(p.angle) * 240,
        15,
        window.innerWidth,
        window.innerHeight,
      );
      crosshairPos = {
        x: Math.max(24, Math.min(window.innerWidth - 24, projected.x)),
        y: Math.max(24, Math.min(window.innerHeight - 24, projected.y)),
        visible: projected.visible,
      };
    }
  }
  hud.update(world.state, aimHeld, crosshairPos, (wx, wy, wz) =>
    camera.projectWorldToScreen(wx, wy, wz, window.innerWidth, window.innerHeight),
  );

  requestAnimationFrame(frame);
}

async function boot(): Promise<void> {
  const splash = document.createElement('div');
  splash.className = 'loading-splash';
  splash.innerHTML = `
    <div class="loading-title">OSHKOSH GTR</div>
    <div class="loading-sub" id="loading-sub">LOADING 3D CITY ASSETS...</div>
    <div class="loading-bar-track"><div class="loading-bar-fill" id="loading-fill"></div></div>
  `;
  document.body.appendChild(splash);
  const subEl = splash.querySelector('#loading-sub') as HTMLElement | null;
  const fillEl = splash.querySelector('#loading-fill') as HTMLElement | null;

  await assets.preloadAll((loaded, total) => {
    const pct = Math.round((loaded / Math.max(1, total)) * 100);
    if (subEl) subEl.textContent = `LOADING 3D CITY ASSETS (${loaded} / ${total}) — ${pct}%`;
    if (fillEl) fillEl.style.width = `${pct}%`;
  });

  if (subEl) subEl.textContent = `BUILDING ${CITY_META[world.city.cityId].name} 3D WORLD...`;
  world.state.paused = true;
  world.state.timeOfDay = 18.4;
  hud.setHudVisible(false);

  const titleFocus =
    world.city.cityId === 'oshkosh' ? { x: 4360, y: 3100 } : { x: 3550, y: 2450 };

  try {
    renderer = new ThreeRenderer(canvas, world.city, minimapCanvas, assets);
    hud.setGraphicsPreset(renderer.getGraphicsPreset());
    handleResize();
    camera.updateTitleOrbit(titleFocus.x, titleFocus.y, 0);
    // Render first panoramic skyline frame before fading out splash!
    renderer.render(world.state, world.city, camera, 1 / 60, false, titleFocus);
  } catch (err) {
    console.error('[OSHKOSH GTR] WebGL initialization failed:', err);
    splash.innerHTML = `
      <div class="webgl-error-card">
        <div class="loading-title" style="font-size:28px;margin-bottom:8px">GRAPHICS UNAVAILABLE</div>
        <p class="webgl-error-copy">
          Oshkosh GTR requires <strong>WebGL 3D hardware acceleration</strong> to run in your browser.
          Enable graphics acceleration in your browser settings or try the latest Chrome, Edge, or Firefox on desktop.
        </p>
        <button class="btn btn-pink" id="webgl-retry-btn">RETRY LAUNCH</button>
      </div>
    `;
    splash.querySelector('#webgl-retry-btn')?.addEventListener('click', () => {
      window.location.reload();
    });
    return;
  }

  hud.setRadioStatus(audio.getCurrentStation().name, audio.isMuted());
  welcome.setRadioStatus(audio.getCurrentStation().name, audio.isMuted());
  hud.update(world.state);

  const backend = await saveClient.getBackendStatus();
  hud.setBackendStatus(backend);
  await welcome.openTitle();

  // Tapping the on-screen "[E] ..." prompt also interacts (it is only tappable in touch mode).
  hudRoot.querySelector('#hud-interact')?.addEventListener('click', () => {
    if (!welcome.isOpen() && !hud.isModalOpen()) pendingInteract = true;
  });

  const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;
  if (isTouchDevice || window.innerWidth < 768) {
    const notice = document.createElement('div');
    notice.className = 'mobile-controls-banner';
    const smallScreen = Math.min(window.innerWidth, window.innerHeight) < 600;
    const message = !isTouchDevice
      ? 'Best experienced on a desktop browser with keyboard + mouse controls.'
      : smallScreen
        ? 'Touch controls are on. A tablet in landscape works best.'
        : 'Touch controls: left thumb moves, drag the view to look, buttons on the right act.';
    notice.innerHTML = `
      <span>${message}</span>
      <button type="button" class="mobile-controls-close" aria-label="Dismiss notice">✕</button>
    `;
    notice.querySelector('.mobile-controls-close')?.addEventListener('click', () => notice.remove());
    document.body.appendChild(notice);
    if (isTouchDevice) setTimeout(() => notice.remove(), 15_000);
  }

  splash.classList.add('fade-out');
  setTimeout(() => splash.remove(), 380);

  lastFrameTime = performance.now();
  requestAnimationFrame(frame);
}

void boot();
