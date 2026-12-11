/**
 * WelcomeScreen — Dedicated GTA Title Screen, Save-Slot Launcher, and Live 3D Avatar Creator.
 *
 * Renders cleanly over the live 3D WebGL Leonida Bay viewport (zero extra WebGL contexts!):
 * - `'title'` mode: Cinematic GTA title menu + Quick Play controls over an orbiting 3D aerial vista.
 * - `'load'` mode: Full campaign save-slot browser with Load & Delete actions.
 * - `'creator'` mode: Right-docked interactive Male/Female 3D Avatar Creator leaving the left viewport
 *   open so the player sees their customized 3D protagonist update in real time (front-facing by default).
 */

import {
  AVATAR_BODY_TYPES,
  AVATAR_FACE_STYLES_BY_GENDER,
  AVATAR_GENDERS,
  AVATAR_HAIR_STYLES_BY_GENDER,
  AVATAR_SWATCHES,
  CITY_META,
  createRandomPlayerAvatar,
  DEFAULT_PLAYER_AVATAR,
  DEFAULT_STARTING_CITY,
  DISTRICT_META,
  normalizePlayerAvatar,
  RANDOM_PROTAGONIST_NAMES_BY_GENDER,
} from '../engine/Catalog';
import type {
  AvatarBodyType,
  AvatarFaceStyle,
  AvatarGender,
  AvatarHairStyle,
  CityId,
  PlayerAvatarConfig,
  SaveSlotSummary,
} from '../shared/types';

export type WelcomeScreenMode = 'hidden' | 'title' | 'load' | 'creator';
export type CreatorContext = 'new_game' | 'wardrobe';
export type CreatorZoomMode = 'body' | 'face';

export interface WelcomeScreenCallbacks {
  onContinue: (slotId: string) => Promise<void>;
  onLoadSlot: (slotId: string) => Promise<void>;
  onDeleteSlot: (slotId: string) => Promise<void>;
  onImportSave?: (rawJson: string) => Promise<{ ok: boolean; message: string }>;
  onRefreshSlots: () => Promise<SaveSlotSummary[]>;
  onPreviewProfile: (name: string, avatar: PlayerAvatarConfig) => void;
  onPreviewCity?: (cityId: CityId) => void;
  onStartNewGame: (name: string, avatar: PlayerAvatarConfig, cityId: CityId) => void;
  onSaveWardrobe: (name: string, avatar: PlayerAvatarConfig) => void;
  onCancelWardrobe: (prevName: string, prevAvatar: PlayerAvatarConfig) => void;
  onModeChange: (mode: WelcomeScreenMode, context?: CreatorContext) => void;
  onCycleRadio: (delta?: number) => { name: string; muted: boolean };
  onToggleMute: () => { name: string; muted: boolean };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatPlayTime(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const rem = total % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m ${rem}s`;
}

export class WelcomeScreen {
  private readonly host: HTMLElement;
  private readonly callbacks: WelcomeScreenCallbacks;

  private mode: WelcomeScreenMode = 'hidden';
  private creatorContext: CreatorContext = 'new_game';
  private slots: SaveSlotSummary[] = [];
  private busy = false;
  private statusNote = '';

  // Live Avatar Creator draft state
  private draftCityId: CityId = DEFAULT_STARTING_CITY;
  private draftName = '';
  private userTypedName = false;
  private draftAvatar: PlayerAvatarConfig = { ...DEFAULT_PLAYER_AVATAR };
  private originalName = 'Player';
  private originalAvatar: PlayerAvatarConfig = { ...DEFAULT_PLAYER_AVATAR };

  // Manual front-facing turntable preview (zero auto-spin!)
  private previewSpin = 0;
  private zoomMode: CreatorZoomMode = 'body';
  private draggingPreview = false;
  private dragStartX = 0;
  private radioName = 'RADIO';
  private radioMuted = false;

  constructor(parent: HTMLElement, callbacks: WelcomeScreenCallbacks) {
    this.callbacks = callbacks;
    this.host = document.createElement('div');
    this.host.id = 'welcome-screen-root';
    this.host.className = 'welcome-root';
    parent.appendChild(this.host);

    // Allow smooth click-and-drag rotation on the left 3D showcase area in Creator mode
    window.addEventListener('mousemove', (e) => {
      if (!this.draggingPreview || this.mode !== 'creator') return;
      const dx = e.clientX - this.dragStartX;
      this.dragStartX = e.clientX;
      this.previewSpin += dx * 0.01;
    });
    window.addEventListener('mouseup', () => {
      this.draggingPreview = false;
    });
  }

  getMode(): WelcomeScreenMode {
    return this.mode;
  }

  isOpen(): boolean {
    return this.mode !== 'hidden';
  }

  getDraftCityId(): CityId {
    return this.draftCityId;
  }

  getPreviewView(): { spin: number; zoom: CreatorZoomMode } {
    return { spin: this.previewSpin, zoom: this.zoomMode };
  }

  async openTitle(): Promise<void> {
    this.mode = 'title';
    this.statusNote = '';
    this.callbacks.onModeChange(this.mode);
    this.render();
    this.slots = await this.callbacks.onRefreshSlots().catch(() => []);
    if (this.mode === 'title') {
      this.render();
    }
  }

  openNewGameCreator(): void {
    this.creatorContext = 'new_game';
    this.draftCityId = DEFAULT_STARTING_CITY;
    const names = RANDOM_PROTAGONIST_NAMES_BY_GENDER.male;
    this.draftName = names[Math.floor(Math.random() * names.length)];
    this.userTypedName = false;
    this.draftAvatar = { ...DEFAULT_PLAYER_AVATAR };
    this.previewSpin = 0; // Start cleanly front-facing!
    this.zoomMode = 'body';
    this.mode = 'creator';
    this.callbacks.onModeChange(this.mode, this.creatorContext);
    this.callbacks.onPreviewProfile(this.draftName, this.draftAvatar);
    this.render();
  }

  openWardrobeCreator(currentName: string, currentAvatar: PlayerAvatarConfig): void {
    this.creatorContext = 'wardrobe';
    this.originalName = currentName;
    this.originalAvatar = normalizePlayerAvatar(currentAvatar);
    this.draftName = currentName;
    this.userTypedName = true;
    this.draftAvatar = normalizePlayerAvatar(currentAvatar);
    this.previewSpin = 0; // Start cleanly front-facing!
    this.zoomMode = 'body';
    this.mode = 'creator';
    this.callbacks.onModeChange(this.mode, this.creatorContext);
    this.callbacks.onPreviewProfile(this.draftName, this.draftAvatar);
    this.render();
  }

  hide(): void {
    this.mode = 'hidden';
    this.draggingPreview = false;
    this.host.innerHTML = '';
    this.host.className = 'welcome-root';
    this.callbacks.onModeChange(this.mode);
  }

  setRadioStatus(name: string, muted: boolean): void {
    this.radioName = name;
    this.radioMuted = muted;
    const stationBtn = this.host.querySelector<HTMLButtonElement>('#welcome-radio-name');
    const muteBtn = this.host.querySelector<HTMLButtonElement>('#welcome-radio-mute');
    if (stationBtn) stationBtn.textContent = `♪ ${name}`;
    if (muteBtn) muteBtn.textContent = muted ? '🔇' : '🔊';
  }

  private renderRadioBarHtml(): string {
    return `
      <div class="welcome-radio-bar" aria-label="Radio Controls">
        <button type="button" class="welcome-radio-btn" id="welcome-radio-prev" title="Previous Station [Shift+R]">‹</button>
        <button type="button" class="welcome-radio-station" id="welcome-radio-name" title="Next Station [R]">♪ ${escapeHtml(this.radioName)}</button>
        <button type="button" class="welcome-radio-btn" id="welcome-radio-next" title="Next Station [R]">›</button>
        <button type="button" class="welcome-radio-btn" id="welcome-radio-mute" title="Mute / Unmute Radio">${this.radioMuted ? '🔇' : '🔊'}</button>
      </div>
    `;
  }

  private bindRadioBar(): void {
    this.host.querySelector('#welcome-radio-prev')?.addEventListener('click', () => {
      const next = this.callbacks.onCycleRadio(-1);
      this.setRadioStatus(next.name, next.muted);
    });
    const nextHandler = () => {
      const next = this.callbacks.onCycleRadio(1);
      this.setRadioStatus(next.name, next.muted);
    };
    this.host.querySelector('#welcome-radio-name')?.addEventListener('click', nextHandler);
    this.host.querySelector('#welcome-radio-next')?.addEventListener('click', nextHandler);
    this.host.querySelector('#welcome-radio-mute')?.addEventListener('click', () => {
      const next = this.callbacks.onToggleMute();
      this.setRadioStatus(next.name, next.muted);
    });
  }

  private render(): void {
    if (this.mode === 'hidden') {
      this.host.innerHTML = '';
      this.host.className = 'welcome-root';
      return;
    }

    this.host.className = `welcome-root active mode-${this.mode}`;

    if (this.mode === 'title') {
      this.renderTitleScreen();
    } else if (this.mode === 'load') {
      this.renderLoadScreen();
    } else if (this.mode === 'creator') {
      this.renderCreatorScreen();
    }
    this.bindRadioBar();
  }

  private renderTitleScreen(): void {
    const latest = this.slots[0] ?? null;
    const latestDistrict = latest
      ? DISTRICT_META[latest.district]?.name ?? latest.district.toUpperCase()
      : '';

    this.host.innerHTML = `
      <div class="welcome-vignette"></div>
      ${this.renderRadioBarHtml()}
      <div class="welcome-title-layout">
        <div class="welcome-brand-block">
          <div class="welcome-eyebrow">OPEN-WORLD 3D SANDBOX</div>
          <h1 class="welcome-logo">OSHKOSH GTR</h1>
          <div class="welcome-subtitle">OSHKOSH • LAMBEAU NORTH • SAN BOHR CITY</div>
          <p class="welcome-tagline">Fox River Drawbridge • Lake Winnebago Marina • Deb's Spare Time • Lambeau Tailgate • Bohr Bay</p>

          <div class="welcome-menu-stack">
            ${
              latest
                ? `<button class="welcome-btn welcome-btn-primary" id="welcome-continue" ${this.busy ? 'disabled' : ''}>
                     <span class="welcome-btn-label">CONTINUE</span>
                     <span class="welcome-btn-meta">${escapeHtml(latest.playerName || 'Player')} • $${latest.cash.toLocaleString()} • ${escapeHtml(latestDistrict)} • ${formatPlayTime(latest.playTimeSec)}</span>
                   </button>`
                : ''
            }
            <button class="welcome-btn ${latest ? '' : 'welcome-btn-primary'}" id="welcome-new-game" ${this.busy ? 'disabled' : ''}>
              <span class="welcome-btn-label">NEW GAME</span>
              <span class="welcome-btn-meta">Create your protagonist &amp; launch a fresh campaign</span>
            </button>
            <button class="welcome-btn" id="welcome-load-game" ${this.busy ? 'disabled' : ''}>
              <span class="welcome-btn-label">LOAD SAVED GAME</span>
              <span class="welcome-btn-meta">${this.slots.length > 0 ? `${this.slots.length} saved campaign${this.slots.length === 1 ? '' : 's'} available` : 'No saved campaigns yet'}</span>
            </button>
          </div>

          ${this.statusNote ? `<div class="welcome-status">${escapeHtml(this.statusNote)}</div>` : ''}

          <div class="welcome-quickplay">
            <div class="welcome-quickplay-header">
              <span class="welcome-quickplay-title">QUICK PLAY CONTROLS</span>
              <span class="welcome-quickplay-hint">Press <kbd>H</kbd> anytime in-game for the full guide</span>
            </div>
            <div class="welcome-quickplay-grid">
              <div class="qp-item"><kbd>↑ ↓ ← →</kbd><span>Walk &amp; Drive Cars</span></div>
              <div class="qp-item"><kbd>W A S D</kbd> / <kbd>V</kbd><span>360° Look &amp; Camera Mode</span></div>
              <div class="qp-item"><kbd>E</kbd><span>Carjack, Enter Shops &amp; Rob</span></div>
              <div class="qp-item"><kbd>CLICK</kbd> / <kbd>J</kbd><span>Attack &amp; Fire (<kbd>TAB</kbd> Weapons)</span></div>
              <div class="qp-item"><kbd>SHIFT</kbd> / <kbd>SPACE</kbd><span>Sprint, Nitro &amp; Drift</span></div>
              <div class="qp-item"><kbd>M</kbd> / <kbd>R</kbd> / <kbd>ESC</kbd><span>GPS Map, Radio &amp; Save</span></div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.host.querySelector('#welcome-continue')?.addEventListener('click', async () => {
      if (!latest || this.busy) return;
      this.busy = true;
      this.statusNote = `Loading ${latest.playerName || 'Player'}...`;
      this.render();
      try {
        await this.callbacks.onContinue(latest.slotId);
        this.hide();
      } finally {
        this.busy = false;
      }
    });

    this.host.querySelector('#welcome-new-game')?.addEventListener('click', () => {
      if (this.busy) return;
      this.openNewGameCreator();
    });

    this.host.querySelector('#welcome-load-game')?.addEventListener('click', async () => {
      if (this.busy) return;
      this.mode = 'load';
      this.callbacks.onModeChange(this.mode);
      this.render();
      this.slots = await this.callbacks.onRefreshSlots().catch(() => []);
      if (this.mode === 'load') this.render();
    });
  }

  private renderLoadScreen(): void {
    const cardsHtml =
      this.slots.length > 0
        ? this.slots
            .map((slot) => {
              const distName = DISTRICT_META[slot.district]?.name ?? slot.district.toUpperCase();
              const who = slot.playerName || 'Player';
              return `
                <div class="welcome-save-card">
                  <div class="welcome-save-info">
                    <div class="welcome-save-top">
                      <strong>${escapeHtml(who)}</strong>
                      <span class="welcome-save-slot-tag">${escapeHtml(slot.slotName)}</span>
                    </div>
                    <div class="welcome-save-meta">
                      <span>$${slot.cash.toLocaleString()}</span>
                      <span>•</span>
                      <span>${escapeHtml(distName)}</span>
                      <span>•</span>
                      <span>${slot.missionsCompleted} missions</span>
                      <span>•</span>
                      <span>${formatPlayTime(slot.playTimeSec)}</span>
                    </div>
                    <div class="welcome-save-date">Saved ${new Date(slot.updatedAt).toLocaleString()}</div>
                  </div>
                  <div class="welcome-save-actions">
                    <button class="btn btn-pink" data-welcome-load="${escapeHtml(slot.slotId)}">LOAD</button>
                    <button class="btn btn-danger" data-welcome-del="${escapeHtml(slot.slotId)}" title="Delete save">✕</button>
                  </div>
                </div>
              `;
            })
            .join('')
        : `<div class="welcome-empty-saves">
             <p>No saved campaigns found yet.</p>
             <p>Start a New Game and save anytime from your Safehouse or Pause Menu [ESC].</p>
           </div>`;

    this.host.innerHTML = `
      <div class="welcome-vignette"></div>
      ${this.renderRadioBarHtml()}
      <div class="welcome-load-panel">
        <div class="welcome-load-header">
          <div>
            <div class="welcome-eyebrow">SAN BOHR CITY &amp; OSHKOSH CAMPAIGNS</div>
            <h2>LOAD SAVED GAME</h2>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            ${
              this.callbacks.onImportSave
                ? `<button class="btn btn-pink" id="welcome-load-import">⬆ IMPORT SAVE</button>
                   <input type="file" id="welcome-load-import-input" accept="application/json,.json" style="display:none" />`
                : ''
            }
            <button class="btn" id="welcome-load-back">← BACK</button>
          </div>
        </div>
        ${this.statusNote ? `<div class="modal-feedback" style="margin-bottom:10px">${escapeHtml(this.statusNote)}</div>` : ''}
        <div class="welcome-save-list">${cardsHtml}</div>
      </div>
    `;

    this.host.querySelector('#welcome-load-back')?.addEventListener('click', () => {
      this.statusNote = '';
      this.mode = 'title';
      this.callbacks.onModeChange(this.mode);
      this.render();
    });

    const welcomeImportInput = this.host.querySelector<HTMLInputElement>('#welcome-load-import-input');
    this.host.querySelector('#welcome-load-import')?.addEventListener('click', () => {
      welcomeImportInput?.click();
    });
    welcomeImportInput?.addEventListener('change', async () => {
      const file = welcomeImportInput.files?.[0];
      if (!file || !this.callbacks.onImportSave || this.busy) return;
      this.busy = true;
      try {
        const text = await file.text();
        const res = await this.callbacks.onImportSave(text);
        if (res.ok) {
          this.statusNote = '';
          this.hide();
        } else {
          this.statusNote = res.message;
          this.render();
        }
      } finally {
        this.busy = false;
      }
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-welcome-load]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (this.busy) return;
        this.busy = true;
        try {
          await this.callbacks.onLoadSlot(btn.dataset.welcomeLoad!);
          this.hide();
        } finally {
          this.busy = false;
        }
      });
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-welcome-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (this.busy) return;
        this.busy = true;
        try {
          await this.callbacks.onDeleteSlot(btn.dataset.welcomeDel!);
          this.slots = await this.callbacks.onRefreshSlots().catch(() => []);
        } finally {
          this.busy = false;
          if (this.mode === 'load') this.render();
        }
      });
    });
  }

  private renderCreatorScreen(): void {
    const av = this.draftAvatar;
    const isWardrobe = this.creatorContext === 'wardrobe';
    const displayName = this.draftName.trim() || 'Player';
    const faceChoices = AVATAR_FACE_STYLES_BY_GENDER[av.gender];
    const hairChoices = AVATAR_HAIR_STYLES_BY_GENDER[av.gender];

    const renderSwatches = (
      field: 'skinTone' | 'hairColor' | 'jacketColor' | 'shirtColor' | 'pantsColor' | 'shoeColor',
      colors: readonly string[],
      active: string,
    ): string =>
      `<div class="creator-swatch-row">
        ${colors
          .map(
            (hex) =>
              `<button type="button" class="creator-swatch ${active.toLowerCase() === hex.toLowerCase() ? 'selected' : ''}" data-swatch-field="${field}" data-swatch-val="${hex}" style="background:${hex}" title="${hex}"></button>`,
          )
          .join('')}
      </div>`;

    this.host.innerHTML = `
      ${this.renderRadioBarHtml()}
      <div class="creator-stage-overlay" id="creator-drag-stage">
        <div class="creator-stage-badge">
          <div class="creator-stage-eyebrow">${isWardrobe ? 'SAFEHOUSE WARDROBE' : 'NEW CAMPAIGN PROTAGONIST'} • DRAG TO ROTATE</div>
          <div class="creator-stage-name" id="creator-live-name">${escapeHtml(displayName.toUpperCase())}</div>
          <div class="creator-turntable-row">
            <button type="button" class="btn creator-spin-btn" id="creator-spin-left">↺ ROTATE LEFT</button>
            <button type="button" class="btn creator-spin-btn" id="creator-spin-front">FRONT</button>
            <button type="button" class="btn creator-spin-btn" id="creator-spin-right">↻ ROTATE RIGHT</button>
            <button type="button" class="btn creator-spin-btn ${this.zoomMode === 'face' ? 'btn-pink' : ''}" id="creator-toggle-zoom">
              ${this.zoomMode === 'face' ? 'ZOOM: FACE' : 'ZOOM: BODY'}
            </button>
          </div>
        </div>
      </div>

      <aside class="creator-drawer">
        <div class="creator-header">
          <div>
            <div class="welcome-eyebrow">LIVE 3D AVATAR CREATOR</div>
            <h2>${isWardrobe ? 'CUSTOMIZE LOOK' : 'CREATE PROTAGONIST'}</h2>
          </div>
          <button type="button" class="btn" id="creator-randomize">🎲 RANDOMIZE</button>
        </div>

        <div class="creator-scroll">
          ${
            !isWardrobe
              ? `<div class="creator-section">
                  <div class="creator-label">Starting City</div>
                  <div class="creator-pill-row">
                    ${(['oshkosh', 'leonida_bay'] as const)
                      .map(
                        (cid) =>
                          `<button type="button" class="creator-pill ${this.draftCityId === cid ? 'selected' : ''}" data-city-id="${cid}">${CITY_META[cid].name}</button>`,
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
          <div class="creator-section">
            <label class="creator-label" for="creator-name-input">Protagonist Name</label>
            <input
              id="creator-name-input"
              class="creator-name-input"
              type="text"
              maxlength="24"
              placeholder="Enter protagonist name..."
              value="${escapeHtml(this.draftName)}"
              autocomplete="off"
            />
          </div>

          <div class="creator-section">
            <div class="creator-label">Character Frame</div>
            <div class="creator-pill-row">
              ${AVATAR_GENDERS.map(
                (g) =>
                  `<button type="button" class="creator-pill ${av.gender === g.id ? 'selected' : ''}" data-gender="${g.id}">${g.label}</button>`,
              ).join('')}
            </div>
          </div>

          <div class="creator-section">
            <div class="creator-label">Body Build</div>
            <div class="creator-pill-row">
              ${AVATAR_BODY_TYPES.map(
                (b) =>
                  `<button type="button" class="creator-pill ${av.bodyType === b.id ? 'selected' : ''}" data-body="${b.id}">${b.label}</button>`,
              ).join('')}
            </div>
          </div>

          <div class="creator-section">
            <div class="creator-label">Face Shape &amp; Features</div>
            <div class="creator-pill-grid creator-pill-grid-2">
              ${faceChoices
                .map(
                  (f) =>
                    `<button type="button" class="creator-pill ${av.faceStyle === f.id ? 'selected' : ''}" data-face="${f.id}">${f.label}</button>`,
                )
                .join('')}
            </div>
          </div>

          <div class="creator-section">
            <div class="creator-label">Skin Tone</div>
            ${renderSwatches('skinTone', AVATAR_SWATCHES.skinTone, av.skinTone)}
          </div>

          <div class="creator-section">
            <div class="creator-label">Hairstyle</div>
            <div class="creator-pill-grid">
              ${hairChoices
                .map(
                  (h) =>
                    `<button type="button" class="creator-pill ${av.hairStyle === h.id ? 'selected' : ''}" data-hair="${h.id}">${h.label}</button>`,
                )
                .join('')}
            </div>
          </div>

          <div class="creator-section">
            <div class="creator-label">Hair Color</div>
            ${renderSwatches('hairColor', AVATAR_SWATCHES.hairColor, av.hairColor)}
          </div>

          <div class="creator-section creator-inline-row">
            <div class="creator-label" style="margin:0">Sunglasses</div>
            <button type="button" class="creator-pill ${av.shades ? 'selected' : ''}" id="creator-toggle-shades">
              ${av.shades ? 'SHADES: ON' : 'SHADES: OFF'}
            </button>
          </div>

          <div class="creator-section">
            <div class="creator-label">Jacket Color</div>
            ${renderSwatches('jacketColor', AVATAR_SWATCHES.jacketColor, av.jacketColor)}
          </div>

          <div class="creator-section">
            <div class="creator-label">Shirt Color</div>
            ${renderSwatches('shirtColor', AVATAR_SWATCHES.shirtColor, av.shirtColor)}
          </div>

          <div class="creator-section">
            <div class="creator-label">Pants Color</div>
            ${renderSwatches('pantsColor', AVATAR_SWATCHES.pantsColor, av.pantsColor)}
          </div>

          <div class="creator-section">
            <div class="creator-label">Shoes Color</div>
            ${renderSwatches('shoeColor', AVATAR_SWATCHES.shoeColor, av.shoeColor)}
          </div>
        </div>

        <div class="creator-footer">
          <button type="button" class="btn" id="creator-back">${isWardrobe ? 'CANCEL' : '← TITLE'}</button>
          <button type="button" class="btn btn-pink creator-cta" id="creator-confirm">
            ${isWardrobe ? 'SAVE LOOK' : 'START CAMPAIGN →'}
          </button>
        </div>
      </aside>
    `;

    // Drag-to-rotate anywhere on the left 3D stage area (outside buttons)
    const stageEl = this.host.querySelector<HTMLElement>('#creator-drag-stage');
    stageEl?.addEventListener('mousedown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      this.draggingPreview = true;
      this.dragStartX = e.clientX;
    });

    // Name input updates live nameplate without full DOM re-render (preserves cursor & focus!)
    const nameInput = this.host.querySelector<HTMLInputElement>('#creator-name-input');
    const liveNameEl = this.host.querySelector<HTMLElement>('#creator-live-name');
    nameInput?.addEventListener('input', () => {
      this.draftName = nameInput.value.slice(0, 24);
      this.userTypedName = true;
      if (liveNameEl) {
        liveNameEl.textContent = (this.draftName.trim() || 'Player').toUpperCase();
      }
      this.callbacks.onPreviewProfile(this.draftName.trim() || 'Player', this.draftAvatar);
    });

    this.host.querySelector('#creator-spin-left')?.addEventListener('click', () => {
      this.previewSpin -= 0.52;
    });
    this.host.querySelector('#creator-spin-front')?.addEventListener('click', () => {
      this.previewSpin = 0;
    });
    this.host.querySelector('#creator-spin-right')?.addEventListener('click', () => {
      this.previewSpin += 0.52;
    });
    this.host.querySelector('#creator-toggle-zoom')?.addEventListener('click', () => {
      this.zoomMode = this.zoomMode === 'body' ? 'face' : 'body';
      this.render();
    });

    this.host.querySelector('#creator-randomize')?.addEventListener('click', () => {
      this.draftAvatar = createRandomPlayerAvatar(Math.random, this.draftAvatar.gender);
      if (!isWardrobe) {
        const pool = RANDOM_PROTAGONIST_NAMES_BY_GENDER[this.draftAvatar.gender];
        this.draftName = pool[Math.floor(Math.random() * pool.length)];
        this.userTypedName = false;
      }
      this.callbacks.onPreviewProfile(this.draftName.trim() || 'Player', this.draftAvatar);
      this.render();
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-city-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextCity = btn.dataset.cityId as CityId;
        if (nextCity === this.draftCityId) return;
        this.draftCityId = nextCity;
        this.callbacks.onPreviewCity?.(nextCity);
        this.render();
      });
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-gender]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextGender = btn.dataset.gender as AvatarGender;
        if (nextGender === this.draftAvatar.gender) return;
        const nextHair: AvatarHairStyle = nextGender === 'female' ? 'long_waves' : 'fade';
        let nextFace = this.draftAvatar.faceStyle;
        if (nextGender === 'female' && nextFace === 'bearded') nextFace = 'glam';
        if (nextGender === 'male' && nextFace === 'glam') nextFace = 'sharp';
        this.draftAvatar = {
          ...this.draftAvatar,
          gender: nextGender,
          faceStyle: nextFace,
          hairStyle: nextHair,
        };
        if (!isWardrobe && !this.userTypedName) {
          const pool = RANDOM_PROTAGONIST_NAMES_BY_GENDER[nextGender];
          this.draftName = pool[Math.floor(Math.random() * pool.length)];
        }
        this.callbacks.onPreviewProfile(this.draftName.trim() || 'Player', this.draftAvatar);
        this.render();
      });
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-body]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.draftAvatar = { ...this.draftAvatar, bodyType: btn.dataset.body as AvatarBodyType };
        this.zoomMode = 'body';
        this.callbacks.onPreviewProfile(this.draftName.trim() || 'Player', this.draftAvatar);
        this.render();
      });
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-face]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.draftAvatar = { ...this.draftAvatar, faceStyle: btn.dataset.face as AvatarFaceStyle };
        this.zoomMode = 'face'; // Automatically zoom in on face so jaw/chin/cheekbone sculpt is crystal clear!
        this.callbacks.onPreviewProfile(this.draftName.trim() || 'Player', this.draftAvatar);
        this.render();
      });
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-hair]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.draftAvatar = { ...this.draftAvatar, hairStyle: btn.dataset.hair as AvatarHairStyle };
        this.callbacks.onPreviewProfile(this.draftName.trim() || 'Player', this.draftAvatar);
        this.render();
      });
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-swatch-field]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const field = btn.dataset.swatchField as
          | 'skinTone'
          | 'hairColor'
          | 'jacketColor'
          | 'shirtColor'
          | 'pantsColor'
          | 'shoeColor';
        this.draftAvatar = { ...this.draftAvatar, [field]: btn.dataset.swatchVal! };
        if (field === 'jacketColor' || field === 'shirtColor' || field === 'pantsColor' || field === 'shoeColor') {
          this.zoomMode = 'body';
        }
        this.callbacks.onPreviewProfile(this.draftName.trim() || 'Player', this.draftAvatar);
        this.render();
      });
    });

    this.host.querySelector('#creator-toggle-shades')?.addEventListener('click', () => {
      this.draftAvatar = { ...this.draftAvatar, shades: !this.draftAvatar.shades };
      this.callbacks.onPreviewProfile(this.draftName.trim() || 'Player', this.draftAvatar);
      this.render();
    });

    this.host.querySelector('#creator-back')?.addEventListener('click', () => {
      if (isWardrobe) {
        this.callbacks.onCancelWardrobe(this.originalName, this.originalAvatar);
        this.hide();
      } else {
        void this.openTitle();
      }
    });

    this.host.querySelector('#creator-confirm')?.addEventListener('click', () => {
      const finalName = this.draftName.trim().slice(0, 24) || 'Player';
      const finalAvatar = normalizePlayerAvatar(this.draftAvatar);
      this.hide();
      if (isWardrobe) {
        this.callbacks.onSaveWardrobe(finalName, finalAvatar);
      } else {
        this.callbacks.onStartNewGame(finalName, finalAvatar, this.draftCityId);
      }
    });
  }
}
