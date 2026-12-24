/**
 * HudController — Manages the neon DOM HUD overlay, toast queue, and pause/shop/save modals.
 *
 * Isolates all DOM queries and event listeners here so neither the simulation nor the
 * canvas renderer knows anything about HTML elements.
 */

import {
  BOUTIQUE_OUTFITS,
  CAMPAIGN_MISSIONS,
  CITY_META,
  CITY_RIVALS,
  CONTACTS,
  DISTRICT_META,
  getCivicProminenceStatus,
  getGunShopDiscount,
  getPoliceAgencyName,
  getPoliceHqName,
  getRivalThreatStatus,
  getStreetRepTier,
  HOME_SAFE_PRICES,
  isBoatVehicle,
  isPlaneVehicle,
  PROMINENT_MIN_DAILY_INCOME,
  PROMINENT_MIN_PROPERTIES,
  PROPERTY_ORDER,
  PROPERTY_SPECS,
  SHOP_PRICES,
  STREET_REP_TIERS,
  VEHICLE_PAINT_OPTIONS,
  VEHICLE_SPECS,
  WEAPON_ORDER,
  WEAPON_SPECS,
} from '../engine/Catalog';
import type { CityMap } from '../engine/CityMap';
import { FOX_VALLEY_CAMPUS } from '../engine/FoxValleyCampus';
import {
  LAMBEAU_APPROACH,
  LAMBEAU_ENCLAVE,
  LAMBEAU_NEIGHBORHOOD_HOMES,
  LAMBEAU_RV_SLOTS,
  TITLETOWN_ZONE,
} from '../engine/LambeauBlueprint';
import { getTimePhaseLabel } from '../render/DayNightLighting';
import {
  GRAPHICS_PRESET_ORDER,
  GRAPHICS_PRESETS,
  type GraphicsPresetId,
  loadGraphicsPreset,
} from '../render/GraphicsQuality';
import { assetUrl } from '../shared/assetUrl';
import type {
  ContactId,
  MissionId,
  PointOfInterest,
  SaveSlotSummary,
  WorldEvent,
  WorldState,
} from '../shared/types';
import {
  ARCADE_GAME_SPECS,
  ArcadeCabinetController,
  type ArcadeGameId,
  type ArcadeRoundResult,
} from './ArcadeMinigames';
import { CornholeGameController } from './CornholeMinigame';
import { type TitletownGameKind, TitletownMinigameController } from './TitletownMinigames';
import { bindTap } from './tap';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderContactPortrait(contactId: ContactId): string {
  const c = CONTACTS[contactId];
  return `
    <div class="contact-portrait-frame" style="--portrait-accent:${c.accent}">
      <img
        src="${assetUrl(`/portraits/${contactId}.png`)}"
        alt="${escapeHtml(c.name)}"
        class="contact-portrait-img"
        loading="eager"
        decoding="async"
      />
    </div>
  `;
}

export interface HudActions {
  onTogglePause: () => void;
  onToggleGuide: () => void;
  onToggleMap: () => void;
  onTogglePhone: () => void;
  onStartMission: (missionId: MissionId) => { ok: boolean; message: string };
  onAbortMission: () => { ok: boolean; message: string };
  onStartArcadeGame: (cost: number) => { ok: boolean; message: string };
  onFinishArcadeGame: (result: ArcadeRoundResult) => { ok: boolean; message: string };
  /** Optional hooks for anonymous gameplay counts (arcade cabinets and cornhole). */
  onMinigameStart?: (game: string) => void;
  onMinigameEnd?: (game: string, won: boolean) => void;
  onCycleRadio: () => void;
  onToggleMute: () => void;
  onToggleLaneAssist: () => boolean | void;
  onSetGraphicsPreset: (preset: GraphicsPresetId) => void;
  onShopAction: (actionId: string) => { ok: boolean; message: string };
  onSaveSlot: (slotId: string, slotName: string) => Promise<void>;
  onLoadSlot: (slotId: string) => Promise<void>;
  onDeleteSlot: (slotId: string) => Promise<void>;
  onExportSave: () => void;
  onImportSave: (rawJson: string) => Promise<{ ok: boolean; message: string }>;
  onNewGame: () => void;
  onOpenAvatarCreator: () => void;
  onReturnToTitle: () => void;
  onSetGpsWaypoint: (x: number, y: number, label?: string) => void;
  onClearGpsWaypoint: () => void;
  onRefreshSlots: () => Promise<SaveSlotSummary[]>;
}

type ModalMode =
  | 'none'
  | 'pause'
  | 'guide'
  | 'map'
  | 'phone'
  | 'safehouse'
  | 'safe'
  | 'garage'
  | 'armory'
  | 'diner'
  | 'debs'
  | 'boutique'
  | 'arcade'
  | 'cornhole'
  | 'titletown';

interface ToastItem {
  id: number;
  text: string;
  tone: 'neon' | 'gold' | 'alert' | 'success';
  expiresAt: number;
}

interface WorldCashPop {
  el: HTMLElement;
  worldX: number;
  worldY: number;
  baseZ: number;
  createdAt: number;
  durationMs: number;
}

const HUD_MIN_KEY = 'oshkosh_gtr_hud_minimized';

function readHudMinimized(): boolean {
  try {
    return localStorage.getItem(HUD_MIN_KEY) === '1';
  } catch {
    return false;
  }
}

function writeHudMinimized(minimized: boolean): void {
  try {
    localStorage.setItem(HUD_MIN_KEY, minimized ? '1' : '0');
  } catch {
    // Ignore storage restrictions
  }
}

export class HudController {
  private readonly root: HTMLElement;
  private readonly actions: HudActions;

  private modalMode: ModalMode = 'none';
  private modalFeedback = '';
  private debsSelectedFish: 'whitefish' | 'perch' | 'cod' | null = null;
  private cachedSlots: SaveSlotSummary[] = [];
  private radioName = '91.1 THE AVENUE WI';
  private muted = false;
  private graphicsPreset: GraphicsPresetId = loadGraphicsPreset();

  private toasts: ToastItem[] = [];
  private nextToastId = 1;
  private lastHudTick = 0;

  // Persistent HUD node references to avoid full DOM rebuilds every frame
  private brandTitleEl!: HTMLElement;
  private districtEl!: HTMLElement;
  private clockEl!: HTMLElement;
  private radioBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private playerNameEl!: HTMLElement;
  private repPillEl!: HTMLElement;
  private bannerHostEl!: HTMLElement;
  private activeBanners: Array<{ el: HTMLElement; expiresAt: number }> = [];
  private cashEl!: HTMLElement;
  private cashPopHostEl!: HTMLElement;
  private worldCashPops: WorldCashPop[] = [];
  private lastPlayerPos = { x: 1180, y: 1180, z: 0 };
  private lastKnownCash: number | null = null;
  private suppressNextDeltaPop = false;
  private healthBarEl!: HTMLElement;
  private armorBarEl!: HTMLElement;
  private energyBarEl!: HTMLElement;
  private starsEl!: HTMLElement;
  private wantedStatusEl!: HTMLElement;
  private weaponStripEl!: HTMLElement;
  private missionCardEl!: HTMLElement;
  private toastStackEl!: HTMLElement;
  private speedoCardEl!: HTMLElement;
  private controlsPlaneEl: HTMLElement | null = null;
  private controlsMainEl: HTMLElement | null = null;
  private interactPromptEl!: HTMLElement;
  private crosshairEl!: HTMLElement;
  private modalHostEl!: HTMLElement;
  private hudToggleBtn!: HTMLButtonElement;
  private hudMinimized = false;
  private bustedOverlayEl!: HTMLElement;
  private bustedCurtainEl!: HTMLElement;
  private bustedBannerEl!: HTMLElement;
  private bustedTitleEl!: HTMLElement;
  private bustedSubEl!: HTMLElement;
  private bustedCabEl!: HTMLElement;
  private transitionOverlayEl!: HTMLElement;
  private transitionLabelEl!: HTMLElement;
  private cityLoadingOverlayEl!: HTMLElement;
  private cityLoadingTitleEl!: HTMLElement;
  private cityLoadingSubEl!: HTMLElement;
  private cityRef: CityMap | null = null;
  private arcadeCabinet: ArcadeCabinetController | null = null;
  private cornholeGame: CornholeGameController | null = null;
  private titletownGame: TitletownMinigameController | null = null;
  private activeTitletownKind: TitletownGameKind = 'ariens_tubing';
  private selectedArcadeGame: ArcadeGameId = 'skeeball';
  private phoneTab: 'jobs' | 'contacts' | 'cred' = 'jobs';
  private phoneActFilter: 'all' | 1 | 2 | 3 = 'all';
  private phoneContactFilter: ContactId | 'all' = 'all';

  constructor(root: HTMLElement, actions: HudActions) {
    this.root = root;
    this.actions = actions;
    this.buildStaticHud();
  }

  setBackendStatus(_backend: 'sqlite' | 'indexeddb'): void {
    // Player-facing HUD hides storage backend technical details.
  }

  setGraphicsPreset(id: GraphicsPresetId): void {
    this.graphicsPreset = id;
  }

  showCityLoading(title: string, subtitle = 'Streaming district blocks, crowds & landmarks...'): void {
    this.cityLoadingTitleEl.textContent = title;
    this.cityLoadingSubEl.textContent = subtitle;
    this.cityLoadingOverlayEl.style.display = 'flex';
  }

  hideCityLoading(): void {
    this.cityLoadingOverlayEl.style.display = 'none';
  }

  setRadioStatus(name: string, muted: boolean): void {
    this.radioName = name;
    this.muted = muted;
    const radioLabel = this.radioBtn.querySelector('#hud-radio-label');
    if (radioLabel) radioLabel.textContent = name;
    else this.radioBtn.textContent = `♪ ${name}`;
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
  }

  /** Touch only: hides every HUD panel except the touch controls (and short-lived toasts). */
  private applyHudMinimized(minimized: boolean): void {
    this.hudMinimized = minimized;
    document.body.classList.toggle('hud-min', minimized);
    this.hudToggleBtn.textContent = minimized ? 'HUD' : 'HIDE';
    this.hudToggleBtn.setAttribute('aria-pressed', minimized ? 'true' : 'false');
  }

  setHudVisible(visible: boolean): void {
    this.root.style.display = visible ? '' : 'none';
    const minimap = document.getElementById('minimap-canvas');
    if (minimap) {
      minimap.style.display = visible ? '' : 'none';
    }
  }

  pushToast(text: string, tone: ToastItem['tone'] = 'neon', durationMs = 3400): void {
    this.toasts.push({
      id: this.nextToastId++,
      text,
      tone,
      expiresAt: performance.now() + durationMs,
    });
    if (this.toasts.length > 3) this.toasts.shift();
    this.renderToasts();
  }

  /** Brief, noticeable GTA-style floating dollar indicator rising directly from a 3D world position. */
  showCashPopup(amount: number, worldX?: number, worldY?: number, baseZ = 20): void {
    if (!this.cashPopHostEl) return;
    const el = document.createElement('div');
    el.className = amount > 0 ? 'cash-pop gain' : 'cash-pop zero';
    el.textContent = amount > 0 ? `+$${Math.round(amount).toLocaleString()}` : '$0';
    el.style.opacity = '0';
    this.cashPopHostEl.appendChild(el);

    this.worldCashPops.push({
      el,
      worldX: worldX ?? this.lastPlayerPos.x,
      worldY: worldY ?? this.lastPlayerPos.y,
      baseZ,
      createdAt: performance.now(),
      durationMs: 1350,
    });

    while (this.worldCashPops.length > 6) {
      const oldest = this.worldCashPops.shift();
      oldest?.el.remove();
    }
  }

  /** Brief, noticeable GTA-style floating food pill (`🌭 +45 HP +65 EN -$12`) rising from the protagonist! */
  showFoodPopup(
    icon: string,
    cost: number,
    healthGain: number,
    energyGain: number,
    worldX?: number,
    worldY?: number,
  ): void {
    if (!this.cashPopHostEl) return;
    const el = document.createElement('div');
    el.className = 'cash-pop food-pop';
    const hpHtml = healthGain > 0 ? `<span class="fp-hp">+${Math.round(healthGain)} HP</span>` : '';
    const enHtml = energyGain > 0 ? `<span class="fp-en">+${Math.round(energyGain)} EN</span>` : '';
    const costHtml =
      cost > 0
        ? `<span class="fp-cost">-$${Math.round(cost).toLocaleString()}</span>`
        : `<span class="fp-free">FREE</span>`;
    el.innerHTML = `<span class="fp-icon">${icon}</span>${hpHtml}${enHtml}${costHtml}`;
    el.style.opacity = '0';
    this.cashPopHostEl.appendChild(el);

    this.worldCashPops.push({
      el,
      worldX: worldX ?? this.lastPlayerPos.x,
      worldY: worldY ?? this.lastPlayerPos.y,
      baseZ: 24,
      createdAt: performance.now(),
      durationMs: 1700,
    });

    while (this.worldCashPops.length > 6) {
      const oldest = this.worldCashPops.shift();
      oldest?.el.remove();
    }
  }

  showRewardIconsBurst(
    icons: string[],
    isSpecial = false,
    opts?: { title?: string; subtitle?: string; cashBonus?: number; perks?: string[] },
  ): void {
    this.root.querySelectorAll('.reward-icon-burst, .easter-egg-screen-flash').forEach((el) => el.remove());

    const hasRichCard = Boolean(isSpecial && (opts?.title || opts?.cashBonus || opts?.perks?.length));
    if (hasRichCard) {
      const flash = document.createElement('div');
      flash.className = 'easter-egg-screen-flash';
      this.root.appendChild(flash);
      window.setTimeout(() => flash.remove(), 1250);
    }

    const burst = document.createElement('div');
    burst.className = hasRichCard
      ? 'reward-icon-burst special easter-egg-card'
      : isSpecial
        ? 'reward-icon-burst special'
        : 'reward-icon-burst';

    const iconsHtml = icons
      .map(
        (icon, idx) =>
          `<span class="reward-icon-chip" style="animation-delay:${idx * 55}ms">${icon}</span>`,
      )
      .join('');

    if (hasRichCard) {
      const titleHtml = opts?.title
        ? `<div class="easter-egg-kicker">${escapeHtml(opts.title)}</div>`
        : '';
      const cashHtml =
        opts?.cashBonus && opts.cashBonus > 0
          ? `<div class="easter-egg-bonus">+$${opts.cashBonus.toLocaleString()} BONUS!</div>`
          : '';
      const perksHtml = opts?.perks?.length
        ? `<div class="easter-egg-perks">${opts.perks
            .map(
              (perk, idx) =>
                `<span class="easter-egg-perk" style="animation-delay:${180 + idx * 65}ms">${escapeHtml(perk)}</span>`,
            )
            .join('')}</div>`
        : '';
      const subHtml = opts?.subtitle
        ? `<div class="easter-egg-quote">${escapeHtml(opts.subtitle)}</div>`
        : '';
      burst.innerHTML = `${titleHtml}${cashHtml}<div class="reward-icon-row">${iconsHtml}</div>${perksHtml}${subHtml}`;
    } else {
      burst.innerHTML = iconsHtml;
    }

    this.root.appendChild(burst);
    window.setTimeout(
      () => {
        burst.remove();
      },
      hasRichCard ? 4600 : isSpecial ? 2400 : 1900,
    );
  }

  showBannerCard(title: string, subtitle: string, accent: string, portraitHtml = '', durationMs = 4600): void {
    if (!this.bannerHostEl) return;
    const el = document.createElement('div');
    el.className = 'handoff-banner';
    el.style.borderColor = accent;
    el.innerHTML = `
      ${portraitHtml ? `<div class="handoff-portrait">${portraitHtml}</div>` : ''}
      <div class="handoff-copy">
        <div class="handoff-title" style="color:${accent}">${escapeHtml(title)}</div>
        <div class="handoff-note">${escapeHtml(subtitle)}</div>
      </div>
    `;
    this.bannerHostEl.appendChild(el);
    this.activeBanners.push({ el, expiresAt: performance.now() + durationMs });
    while (this.activeBanners.length > 2) {
      const oldest = this.activeBanners.shift();
      oldest?.el.remove();
    }
  }

  ingestEvents(events: WorldEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'toast') {
        this.pushToast(ev.text, ev.tone);
      } else if (ev.type === 'food_eaten') {
        this.showFoodPopup(ev.icon, ev.cost, ev.healthGain, ev.energyGain, ev.x, ev.y);
      } else if (ev.type === 'reward_icons') {
        this.showRewardIconsBurst(ev.icons, Boolean(ev.isSpecial), {
          title: ev.title,
          subtitle: ev.subtitle,
          cashBonus: ev.cashBonus,
          perks: ev.perks,
        });
        if (ev.cashBonus && ev.cashBonus > 0) {
          this.showCashPopup(ev.cashBonus, this.lastPlayerPos.x, this.lastPlayerPos.y, 28);
          this.suppressNextDeltaPop = true;
        }
      } else if (ev.type === 'weapon_handoff') {
        const contact = CONTACTS[ev.contactId];
        const wName = WEAPON_SPECS[ev.weaponId]?.name ?? ev.weaponId;
        this.showBannerCard(
          `🔫 ARMED BY ${contact.name.toUpperCase()} • ${wName.toUpperCase()}`,
          ev.note,
          contact.accent,
          renderContactPortrait(ev.contactId),
        );
      } else if (ev.type === 'rep_rank_up') {
        this.showBannerCard(
          `★ STREET REP TIER ${ev.tier}: ${ev.title.toUpperCase()} (${ev.rep} REP)`,
          ev.perk,
          '#facc15',
        );
      } else if (ev.type === 'pickup' && ev.kind === 'cash') {
        this.showCashPopup(ev.amount, ev.x, ev.y, 18);
        if (ev.amount > 0) this.suppressNextDeltaPop = true;
      } else if (ev.type === 'mission_complete' && ev.reward > 0) {
        this.showCashPopup(ev.reward, this.lastPlayerPos.x, this.lastPlayerPos.y, 28);
        this.suppressNextDeltaPop = true;
      }
    }
  }

  async openPoiModal(poi: PointOfInterest, state: WorldState): Promise<void> {
    this.modalFeedback = '';
    this.debsSelectedFish = null;
    if (poi.kind === 'safehouse') {
      if (poi.stationId === 'home_safe') {
        this.modalMode = 'safe';
      } else {
        this.modalMode = 'safehouse';
        this.cachedSlots = await this.actions.onRefreshSlots();
      }
    } else if (poi.kind === 'garage') {
      this.modalMode = 'garage';
    } else if (poi.kind === 'armory') {
      this.modalMode = 'armory';
    } else if (poi.kind === 'diner_door') {
      this.modalMode = 'diner';
    } else if (poi.kind === 'debs_door') {
      this.modalMode = 'debs';
    } else if (poi.kind === 'boutique_door') {
      this.modalMode = 'boutique';
    } else if (poi.kind === 'arcade_door') {
      this.modalMode = 'arcade';
    } else if (poi.kind === 'cornhole_court') {
      this.modalMode = 'cornhole';
    } else if (
      poi.kind === 'ariens_tubing' ||
      poi.kind === 'titletown_skating' ||
      poi.kind === 'titletown_slide'
    ) {
      this.activeTitletownKind = poi.kind;
      this.modalMode = 'titletown';
    }
    this.renderModal(state);
  }

  async openPauseModal(state: WorldState): Promise<void> {
    this.modalFeedback = '';
    this.modalMode = 'pause';
    this.cachedSlots = await this.actions.onRefreshSlots();
    this.renderModal(state);
  }

  openGuideModal(state: WorldState): void {
    this.modalFeedback = '';
    this.modalMode = 'guide';
    this.renderModal(state);
  }

  openMapModal(state: WorldState, city: CityMap): void {
    this.cityRef = city;
    this.modalFeedback = '';
    this.modalMode = 'map';
    this.renderModal(state);
  }

  openPhoneModal(state: WorldState): void {
    this.modalFeedback = '';
    this.modalMode = 'phone';
    this.renderModal(state);
  }

  getModalMode(): ModalMode {
    return this.modalMode;
  }

  closeModal(): void {
    this.debsSelectedFish = null;
    this.arcadeCabinet?.destroy();
    this.arcadeCabinet = null;
    this.cornholeGame?.destroy();
    this.cornholeGame = null;
    this.titletownGame?.destroy();
    this.titletownGame = null;
    this.modalMode = 'none';
    this.modalFeedback = '';
    this.modalHostEl.innerHTML = '';
    document.body.classList.remove('hud-modal-open');
  }

  isModalOpen(): boolean {
    return this.modalMode !== 'none';
  }

  /** Updates lightweight HUD readouts at ~15Hz so DOM layout never bottlenecks 60fps Canvas. */
  update(
    state: WorldState,
    isAiming = false,
    crosshair?: { x: number; y: number; visible: boolean },
    projectWorld?: (wx: number, wy: number, wz: number) => { x: number; y: number; visible: boolean },
  ): void {
    const now = performance.now();
    this.lastPlayerPos.x = state.player.x;
    this.lastPlayerPos.y = state.player.y;
    this.lastPlayerPos.z = state.player.z;

    // 60Hz world-anchored floating cash popups rising right above where the NPC/pickup was!
    if (this.worldCashPops.length > 0) {
      for (let i = this.worldCashPops.length - 1; i >= 0; i--) {
        const pop = this.worldCashPops[i];
        const t = (now - pop.createdAt) / pop.durationMs;
        if (t >= 1) {
          pop.el.remove();
          this.worldCashPops.splice(i, 1);
          continue;
        }
        const easeOut = 1 - Math.pow(1 - t, 3);
        const riseZ = pop.baseZ + easeOut * 24;
        const proj = projectWorld
          ? projectWorld(pop.worldX, pop.worldY, riseZ)
          : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.45 - easeOut * 48, visible: true };
        if (!proj.visible) {
          pop.el.style.opacity = '0';
          continue;
        }
        const alpha = t < 0.14 ? t / 0.14 : t > 0.72 ? Math.max(0, (1 - t) / 0.28) : 1;
        const scale = t < 0.16 ? 0.82 + (t / 0.16) * 0.28 : 1.1 - Math.min(0.12, (t - 0.16) * 0.15);
        pop.el.style.left = `${proj.x.toFixed(1)}px`;
        pop.el.style.top = `${proj.y.toFixed(1)}px`;
        pop.el.style.opacity = alpha.toFixed(3);
        pop.el.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(3)})`;
      }
    }
    // Update precision crosshair at full 60Hz so mouse aim & keyboard rotation tracking feel instant!
    if (crosshair) {
      const show = crosshair.visible && !this.isModalOpen();
      this.crosshairEl.style.display = show ? 'block' : 'none';
      if (show) {
        this.crosshairEl.style.left = `${crosshair.x}px`;
        this.crosshairEl.style.top = `${crosshair.y}px`;
      }
    }
    // Prune expired toasts and top banners
    const before = this.toasts.length;
    this.toasts = this.toasts.filter((t) => t.expiresAt > now);
    if (this.toasts.length !== before) this.renderToasts();

    for (let i = this.activeBanners.length - 1; i >= 0; i--) {
      if (this.activeBanners[i].expiresAt <= now) {
        this.activeBanners[i].el.remove();
        this.activeBanners.splice(i, 1);
      }
    }

    // Dramatic "BUSTED" / "KNOCKED OUT" / "EXHAUSTED" overlay & cab-ride vignette
    const busted = state.bustedSequence;
    if (busted) {
      const isKo = busted.reason === 'knocked_out';
      const isExhausted = busted.reason === 'exhausted';
      this.bustedOverlayEl.classList.add('active');
      this.bustedOverlayEl.classList.toggle('knocked-out', isKo);
      this.bustedOverlayEl.classList.toggle('exhausted', isExhausted);
      this.bustedTitleEl.textContent = isExhausted
        ? 'EXHAUSTED'
        : isKo
          ? 'KNOCKED OUT'
          : 'BUSTED';
      const t = busted.elapsed;
      let curtainAlpha = 0;
      if (t >= 1.75 && t < 3.05) {
        curtainAlpha = Math.min(1, (t - 1.75) / 1.15);
      } else if (t >= 3.05) {
        curtainAlpha = Math.max(0, 1 - (t - 3.05) / 0.55);
      }
      this.bustedCurtainEl.style.opacity = `${curtainAlpha}`;
      this.bustedBannerEl.style.opacity = t < 3.1 ? '1' : `${curtainAlpha}`;
      const whoUpper = (state.player.name || 'Player').toUpperCase();
      this.bustedSubEl.textContent = isExhausted
        ? t < 1.35
          ? `${whoUpper} PASSED OUT FROM EXHAUSTION...`
          : state.cityId === 'leonida_bay'
            ? `SAN BOHR CAB RIDE HOME • -$${busted.fine} FARE — HEADING TO PALM HEIGHTS`
            : `OSHKOSH CAB RIDE HOME • -$${busted.fine} FARE — HEADING TO EAST SIDE SAFEHOUSE`
        : isKo
          ? busted.robbedByRivals
            ? t < 1.35
              ? `${whoUpper} DOWN IN A FIGHT...`
              : `RIVALS TOOK $${busted.fine} FROM POCKETS • HOME SAFE UNTOUCHED`
            : t < 1.35
              ? `${whoUpper} DOWN...`
              : state.cityId === 'leonida_bay'
                ? `RECOVERING AT PALM HEIGHTS CLINIC • -$${busted.fine} FEE`
                : `RECOVERING AT OSHKOSH CLINIC • -$${busted.fine} FEE`
          : t < 1.45
            ? `OFFICER THREW ${whoUpper} DOWN & PINNED THEM...`
            : `ARRESTED BY ${getPoliceAgencyName(state.cityId)} • -$${busted.fine} CITATION — TRANSPORTING TO ${getPoliceHqName(state.cityId)}`;
      this.bustedCabEl.style.display = isExhausted && t >= 1.25 ? 'block' : 'none';
    } else {
      this.bustedOverlayEl.classList.remove('active', 'knocked-out', 'exhausted');
      this.bustedCurtainEl.style.opacity = '0';
      this.bustedBannerEl.style.opacity = '1';
      this.bustedCabEl.style.display = 'none';
    }

    // Smooth fade-to-black screen transition when entering/exiting the Safehouse or taking a nap!
    const trans = state.interiorTransition;
    if (trans) {
      const p = trans.elapsed / Math.max(0.01, trans.duration);
      const alpha = p < 0.25 ? p / 0.25 : p < 0.65 ? 1 : Math.max(0, (1 - p) / 0.35);
      this.transitionOverlayEl.style.opacity = `${alpha}`;
      this.transitionOverlayEl.style.display = 'flex';
      this.transitionLabelEl.textContent = trans.label;
    } else {
      this.transitionOverlayEl.style.display = 'none';
      this.transitionOverlayEl.style.opacity = '0';
    }

    if (now - this.lastHudTick < 66) return;
    this.lastHudTick = now;

    const { player, wanted, activeMission, vehicles } = state;
    const playerNameUpper = (player.name || 'Player').toUpperCase();
    if (this.brandTitleEl) {
      this.brandTitleEl.textContent = `OSHKOSH GTR: ${CITY_META[state.cityId].name}`;
    }
    this.playerNameEl.textContent = playerNameUpper;
    if (this.repPillEl) {
      const tier = getStreetRepTier(state.streetRep);
      this.repPillEl.textContent = `★ T${tier.tier} ${tier.title.toUpperCase()} • ${state.streetRep.toLocaleString()} REP`;
      this.repPillEl.style.borderColor = tier.accent;
      this.repPillEl.style.color = tier.accent;
    }

    if (state.interior === 'jon_jon_house') {
      this.districtEl.textContent = `${playerNameUpper}'S VILLA`;
      this.districtEl.style.borderColor = '#00f0ff';
    } else if (state.activeInteriorShop) {
      this.districtEl.textContent = state.activeInteriorShop.name;
      this.districtEl.style.borderColor = state.activeInteriorShop.accentColor;
    } else {
      const distMeta = DISTRICT_META[state.currentDistrict];
      this.districtEl.textContent = distMeta.name;
      this.districtEl.style.borderColor = distMeta.accent;
    }

    const hrs = Math.floor(state.timeOfDay) % 24;
    const mins = Math.floor((state.timeOfDay % 1) * 60);
    const phase = getTimePhaseLabel(state.timeOfDay);
    this.clockEl.textContent = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${phase}`;

    const roundedCash = Math.floor(player.cash);
    if (this.lastKnownCash !== null) {
      const delta = roundedCash - this.lastKnownCash;
      if (delta > 0 && !this.suppressNextDeltaPop) {
        this.showCashPopup(delta);
      }
    }
    this.lastKnownCash = roundedCash;
    this.suppressNextDeltaPop = false;
    this.cashEl.textContent = `$${roundedCash.toLocaleString()}`;
    this.healthBarEl.style.width = `${(player.health / player.maxHealth) * 100}%`;
    this.armorBarEl.style.width = `${(player.armor / player.maxArmor) * 100}%`;
    const energyPct = (player.energy / player.maxEnergy) * 100;
    this.energyBarEl.style.width = `${energyPct}%`;
    this.energyBarEl.classList.toggle('low', energyPct < 25);

    // Police Shield Badges for unmistakable Wanted escalation rank visibility
    const POLICE_BADGE_SVG = `<svg viewBox="0 0 24 26" aria-hidden="true"><path class="shield-body" d="M12 1.5L3 5.2v6.6c0 5.9 3.8 10.9 9 12.7 5.2-1.8 9-6.8 9-12.7V5.2L12 1.5z"/><polygon class="shield-star" points="12,5.8 13.5,9.5 17.5,9.8 14.4,12.3 15.4,16.1 12,13.9 8.6,16.1 9.6,12.3 6.5,9.8 10.5,9.5"/></svg>`;
    const RANK_LABELS = [
      'CLEAR',
      'RANK 1 • PATROL',
      'RANK 2 • PURSUIT',
      'RANK 3 • ROADBLOCKS',
      'RANK 4 • SWAT',
      'RANK 5 • AIR ONE',
    ];

    let badgeHtml = '';
    for (let i = 1; i <= 5; i++) {
      const lit = i <= wanted.stars;
      const cls = [
        'badge-icon',
        lit ? 'lit' : '',
        lit && wanted.inPoliceSight ? 'pursuit' : '',
        lit && wanted.stars >= 4 ? 'critical' : '',
      ]
        .filter(Boolean)
        .join(' ');
      badgeHtml += `<span class="${cls}" title="Police Escalation Rank ${i}">${POLICE_BADGE_SVG}</span>`;
    }
    this.starsEl.innerHTML = badgeHtml;

    const wantedRow = this.starsEl.parentElement;
    if (wantedRow) {
      wantedRow.classList.toggle('wanted-active', wanted.stars > 0);
      wantedRow.classList.toggle('wanted-high', wanted.stars >= 4);
    }

    if (wanted.stars === 0) {
      this.wantedStatusEl.textContent = 'CLEAR';
      this.wantedStatusEl.style.color = '#94a3b8';
    } else if (wanted.bustedProgress > 0.1) {
      this.wantedStatusEl.textContent = `BUSTED ${Math.round(wanted.bustedProgress * 100)}%`;
      this.wantedStatusEl.style.color = '#ff2e93';
    } else {
      const rankText = RANK_LABELS[Math.min(5, wanted.stars)] ?? `RANK ${wanted.stars}`;
      this.wantedStatusEl.textContent = wanted.inPoliceSight ? rankText : `${rankText} • EVADING`;
      this.wantedStatusEl.style.color = wanted.inPoliceSight
        ? wanted.stars >= 4
          ? '#fb7185'
          : '#facc15'
        : '#00f0ff';
    }

    // 8-Slot Tactical Weapon Wheel (4×2 compact grid; Tab / Scroll / 1–8 to cycle!)
    this.weaponStripEl.innerHTML = WEAPON_ORDER.map((id, idx) => {
      const spec = WEAPON_SPECS[id];
      const unlocked = player.unlockedWeapons.includes(id);
      const active = player.activeWeapon === id;
      const ammoStr =
        id === 'fists' || id === 'stun_baton' || id === 'pulse_pistol'
          ? '∞'
          : `${player.ammo[id] ?? 0}`;
      return `<div class="weapon-slot ${active ? 'active' : ''} ${unlocked ? '' : 'locked'}">
        <div>[${idx + 1}] ${spec.shortName}</div>
        <div>${unlocked ? ammoStr : 'LOCK'}</div>
      </div>`;
    }).join('');

    // Active Mission / Pizza Delivery Shift card
    if (activeMission) {
      const timer =
        activeMission.timeRemaining !== null
          ? `${Math.ceil(activeMission.timeRemaining)}s`
          : 'NO LIMIT';
      this.missionCardEl.style.display = 'block';
      this.missionCardEl.innerHTML = `
        <div class="mission-head">
          <span>★ ${activeMission.title}</span>
          <span>${timer} • $${activeMission.rewardCash}</span>
        </div>
        <div class="mission-obj">${activeMission.objectiveText}</div>
      `;
    } else if (state.pizzaJob) {
      const pj = state.pizzaJob;
      const secs = Math.max(0, Math.ceil(pj.timeRemaining));
      const urgentCol = secs <= 15 ? '#f87171' : '#fb923c';
      this.missionCardEl.style.display = 'block';
      this.missionCardEl.innerHTML = `
        <div class="mission-head">
          <span>🍕 ${escapeHtml(pj.shopName)}</span>
          <span style="color:${urgentCol}">${secs}s • $${pj.basePay}+TIP</span>
        </div>
        <div class="mission-obj">Deliver Hot Pizza to <strong>${escapeHtml(pj.customerName)}</strong> • ${escapeHtml(pj.addressLabel)} (${escapeHtml(pj.districtName)})</div>
      `;
    } else {
      this.missionCardEl.style.display = 'none';
    }

    // Vehicle Speedometer (crosshair visibility & pixel position are driven at 60Hz above!)
    const car = player.vehicleId
      ? vehicles.find((v) => v.id === player.vehicleId) ?? null
      : null;
    if (!crosshair) {
      this.crosshairEl.style.display = this.isModalOpen() || car || !isAiming ? 'none' : 'block';
    }

    // Context Interaction Prompt (Burning Car Bail-Out, House/Shop Interiors, Hijack / Drive, Stores, Swimming)
    let promptText = '';
    if (car?.onFire) {
      promptText = `🔥 ENGINE ON FIRE — BAIL OUT NOW [E] (${(car.fireTimer ?? 0).toFixed(1)}s)`;
    } else if (state.interior !== 'none') {
      promptText = state.interiorPrompt ?? '';
    } else if (player.arrestStruggle) {
      promptText = `⚠ OFFICER PULLING YOU OUT — FIGHTING BACK!`;
    } else if (player.jacking) {
      promptText = `PULLING DRIVER OUT... ${Math.round(player.jacking.progress * 100)}%`;
    } else if (player.isSwimming) {
      promptText = 'SWIMMING — USE [ARROW KEYS] TO SWIM BACK TO SHORE';
    } else if (
      state.nearbyPoi &&
      (!player.vehicleId ||
        state.nearbyPoi.kind === 'garage' ||
        state.nearbyPoi.kind === 'parking_garage_door' ||
        state.nearbyPoi.kind === 'mission_giver' ||
        state.nearbyPoi.kind === 'pizza_job' ||
        state.nearbyPoi.kind === 'gas_station' ||
        state.nearbyPoi.kind === 'highway_gate')
    ) {
      promptText = state.nearbyPoi.autoTriggerOnEnter
        ? `🚗 ${state.nearbyPoi.name} — ${state.nearbyPoi.subtitle}`
        : `[E] ${state.nearbyPoi.name} — ${state.nearbyPoi.subtitle}`;
    } else if (!player.vehicleId && state.nearbyVehicleId) {
      const nearCar = vehicles.find((v) => v.id === state.nearbyVehicleId);
      if (nearCar) {
        const occupied = nearCar.driver === 'traffic' || nearCar.driver === 'police';
        promptText = occupied
          ? `[E] Hijack ${VEHICLE_SPECS[nearCar.kind].name} (Pull Driver Out)`
          : isBoatVehicle(nearCar.kind)
            ? `[E] Board ${VEHICLE_SPECS[nearCar.kind].name}`
            : isPlaneVehicle(nearCar.kind)
              ? `[E] Fly ${VEHICLE_SPECS[nearCar.kind].name}`
              : `[E] Drive ${VEHICLE_SPECS[nearCar.kind].name}`;
      }
    } else if (!player.vehicleId && state.nearbyRobbableNpcId) {
      promptText = '[E] Rob Pedestrian';
    }
    if (promptText && !this.isModalOpen()) {
      // Touch players press the on-screen USE button, so name it in place of the E key.
      if (document.body.classList.contains('touch-mode')) {
        promptText = promptText.replace('[E]', '[USE]');
      }
      this.interactPromptEl.textContent = promptText;
      this.interactPromptEl.style.display = 'block';
    } else {
      this.interactPromptEl.style.display = 'none';
    }

    const inPlane = Boolean(car && isPlaneVehicle(car.kind));
    if (this.controlsPlaneEl && this.controlsMainEl && this.controlsPlaneEl.dataset.on !== String(inPlane)) {
      this.controlsPlaneEl.dataset.on = String(inPlane);
      this.controlsPlaneEl.style.display = inPlane ? '' : 'none';
      this.controlsMainEl.style.display = inPlane ? 'none' : '';
    }
    if (car && isPlaneVehicle(car.kind)) {
      const spec = VEHICLE_SPECS[car.kind];
      const mph = Math.round(car.speed * 0.24);
      const altFt = car.airborne ? Math.max(0, Math.round((car.z * 0.35) / 5) * 5) : 0;
      const throttlePct = Math.round((car.planeThrottle ?? 0) * 100);
      const takeoffMph = Math.round((spec.takeoffSpeed ?? 0) * 0.24);
      const stallMph = Math.round((spec.stallSpeed ?? 0) * 0.24);
      const status = car.airborne
        ? car.roofAssist === 'engaged'
          ? `<span style="color:#4ade80">🛬 LANDING ASSIST</span>`
          : car.speed < (spec.stallSpeed ?? 0) * 1.08
            ? `<span style="color:#f87171">⚠ STALL UNDER ${stallMph}</span>`
            : car.roofAssist === 'available'
              ? `<span style="color:#facc15">🛬 ROOF: HOLD DIVE</span>`
              : `ALT ${altFt} FT`
        : car.speed >= (spec.takeoffSpeed ?? 0)
          ? `<span style="color:#4ade80">HOLD CLIMB!</span>`
          : `TAKEOFF ${takeoffMph} MPH`;
      this.speedoCardEl.style.display = 'block';
      this.speedoCardEl.innerHTML = `
        <div class="speedo-top">
          <span class="speedo-mph">${mph} <small style="font-size:11px;color:#94a3b8">MPH</small></span>
          <span class="speedo-car">${spec.name}</span>
        </div>
        <div class="plane-status">${status}</div>
        <div class="bar-row" style="margin-top:6px">
          <span>THROTTLE</span>
          <div class="bar-track"><div class="bar-fill bar-throttle" style="width:${throttlePct}%"></div></div>
        </div>
        <div class="bar-row" style="margin-top:4px">
          <span>HULL</span>
          <div class="bar-track"><div class="bar-fill bar-health" style="width:${(car.health / car.maxHealth) * 100}%"></div></div>
        </div>
      `;
    } else if (car) {
      const mph = Math.round(car.speed * 0.24);
      this.speedoCardEl.style.display = 'block';
      this.speedoCardEl.innerHTML = `
        <div class="speedo-top">
          <span class="speedo-mph">${mph} <small style="font-size:11px;color:#94a3b8">MPH</small></span>
          <span class="speedo-car">${VEHICLE_SPECS[car.kind].name}</span>
        </div>
        <div class="bar-row" style="margin-top:6px">
          <span>NITRO</span>
          <div class="bar-track"><div class="bar-fill bar-nitro" style="width:${car.nitro}%"></div></div>
        </div>
        <div class="bar-row" style="margin-top:4px">
          <span>HULL</span>
          <div class="bar-track"><div class="bar-fill bar-health" style="width:${(car.health / car.maxHealth) * 100}%"></div></div>
        </div>
        <button class="lane-assist-pill ${state.drivingAssistEnabled ? 'on' : 'off'}" data-toggle-lane-assist>LANE ASSIST [L]: ${state.drivingAssistEnabled ? 'ON' : 'OFF'}</button>
      `;
    } else {
      this.speedoCardEl.style.display = 'none';
    }
  }

  private buildStaticHud(): void {
    this.root.innerHTML = `
      <div class="hud-top-left">
        <div class="hud-card brand-strip">
          <span class="brand-title" id="hud-brand-title">OSHKOSH GTR: OSHKOSH, WI</span>
          <span class="district-pill" id="hud-district">EAST SIDE LAKEFRONT</span>
        </div>
        <div class="hud-card meta-row">
          <span id="hud-clock">20:30</span>
          <span>•</span>
          <button class="meta-btn" id="hud-radio-btn" aria-label="Radio">♪ <span class="meta-label" id="hud-radio-label">LIVE RADIO</span></button>
          <button class="meta-btn" id="hud-mute-btn">🔊</button>
          <button class="meta-btn" id="hud-phone-btn" aria-label="Phone">📱 <span class="meta-label">PHONE [P]</span></button>
          <button class="meta-btn" id="hud-map-btn" aria-label="Map"><span class="meta-ico-touch">🗺️</span><span class="meta-label">MAP [M]</span></button>
          <button class="meta-btn" id="hud-guide-btn" aria-label="Guide"><span class="meta-ico-touch">❔</span><span class="meta-label">GUIDE [H]</span></button>
          <button class="meta-btn" id="hud-menu-btn" aria-label="Save and menu"><span class="meta-ico-touch">💾</span><span class="meta-label">SAVE [ESC]</span></button>
        </div>
      </div>

      <div class="hud-top-center">
        <div class="hud-card mission-card" id="hud-mission" style="display:none"></div>
        <div class="banner-pop-host" id="hud-banner-host"></div>
        <div class="toast-stack" id="hud-toasts"></div>
      </div>

      <div class="cash-pop-host" id="hud-cash-pops"></div>

      <button type="button" class="hud-toggle-btn" id="hud-toggle-btn" aria-label="Hide or show the HUD">HIDE</button>

      <div class="hud-card hud-top-right">
        <div class="player-header">
          <span class="player-name" id="hud-player-name">PLAYER</span>
          <span class="cash-display" id="hud-cash">$500</span>
        </div>
        <div class="rep-hud-row" id="hud-rep-pill">★ T1 STREET NEWCOMER • 0 REP</div>
        <div class="bar-row">
          <span style="width:46px">HP</span>
          <div class="bar-track"><div class="bar-fill bar-health" id="hud-hp" style="width:100%"></div></div>
        </div>
        <div class="bar-row">
          <span style="width:46px">ARMOR</span>
          <div class="bar-track"><div class="bar-fill bar-armor" id="hud-armor" style="width:50%"></div></div>
        </div>
        <div class="bar-row">
          <span style="width:46px">ENERGY</span>
          <div class="bar-track"><div class="bar-fill bar-energy" id="hud-energy" style="width:100%"></div></div>
        </div>
        <div class="wanted-row">
          <div class="badge-strip" id="hud-stars"></div>
          <span class="wanted-status" id="hud-wanted-status">CLEAR</span>
        </div>
        <div class="weapon-strip" id="hud-weapons"></div>
      </div>

      <div class="crosshair" id="hud-crosshair"></div>
      <div class="interact-prompt" id="hud-interact" style="display:none"></div>

      <div class="hud-bottom-right">
        <div class="hud-card speedo-card" id="hud-speedo" style="display:none"></div>
        <div class="hud-card controls-bar controls-bar-plane" id="hud-controls-plane" style="display:none">
          <span><kbd>↑↓</kbd> Throttle</span>
          <span><kbd>←→</kbd> Bank/Turn</span>
          <span><kbd>SPACE/W</kbd> Climb</span>
          <span><kbd>SHIFT/S</kbd> Dive</span>
          <span><kbd>E</kbd> Get Out (landed)</span>
          <span><kbd>V</kbd> Camera</span>
          <span><kbd>M</kbd> City Map</span>
          <span><kbd>H</kbd> Guide</span>
        </div>
        <div class="hud-card controls-bar" id="hud-controls-main">
          <span><kbd>↑↓←→</kbd> Move/Drive</span>
          <span><kbd>WASD</kbd> 360° Look</span>
          <span><kbd>E</kbd> Car/Interact</span>
          <span><kbd>SPACE</kbd> Drift</span>
          <span><kbd>SHIFT</kbd> Nitro/Sprint</span>
          <span><kbd>CLICK / J</kbd> Punch/Fire</span>
          <span><kbd>TAB</kbd> Weapons</span>
          <span><kbd>V</kbd> Camera</span>
          <span><kbd>P</kbd> Phone</span>
          <span><kbd>M</kbd> City Map</span>
          <span><kbd>H</kbd> Guide</span>
          <span><kbd>ESC</kbd> Save</span>
        </div>
      </div>

      <div class="busted-overlay" id="hud-busted-overlay">
        <div class="busted-strobe"></div>
        <div class="busted-curtain" id="hud-busted-curtain"></div>
        <div class="busted-banner" id="hud-busted-banner">
          <div class="busted-title" id="hud-busted-title">BUSTED</div>
          <div class="busted-sub" id="hud-busted-sub">ARRESTED BY DISPATCH</div>
          <div class="cab-vignette" id="hud-cab-vignette" style="display:none">
            <div class="cab-road-lines"></div>
            <svg viewBox="0 0 120 44" class="cab-svg" aria-hidden="true">
              <rect x="14" y="18" width="90" height="16" rx="5" fill="#facc15" stroke="#0f172a" stroke-width="2"/>
              <path d="M30 18 L42 8 L74 8 L88 18 Z" fill="#fef08a" stroke="#0f172a" stroke-width="2"/>
              <rect x="44" y="10" width="12" height="7" rx="1.5" fill="#0f172a"/>
              <rect x="59" y="10" width="13" height="7" rx="1.5" fill="#0f172a"/>
              <rect x="52" y="4" width="14" height="5" rx="1.5" fill="#00f0ff"/>
              <rect x="28" y="23" width="60" height="4" fill="#0f172a" stroke-dasharray="5 5"/>
              <circle cx="32" cy="34" r="7" fill="#0f172a" stroke="#e2e8f0" stroke-width="2"/>
              <circle cx="84" cy="34" r="7" fill="#0f172a" stroke="#e2e8f0" stroke-width="2"/>
              <circle cx="103" cy="23" r="3" fill="#fef9c3"/>
            </svg>
          </div>
        </div>
      </div>

      <div class="interior-transition" id="hud-interior-transition" style="display:none">
        <div class="interior-transition-label" id="hud-interior-label">SAFEHOUSE</div>
      </div>

      <div class="city-loading-overlay" id="hud-city-loading" style="display:none">
        <div class="city-loading-ring"></div>
        <div class="city-loading-title" id="hud-city-loading-title">LOADING DISTRICT...</div>
        <div class="city-loading-sub" id="hud-city-loading-sub">Streaming district blocks, crowds &amp; landmarks...</div>
      </div>

      <div id="hud-modal-host"></div>
    `;

    this.brandTitleEl = this.root.querySelector('#hud-brand-title')!;
    this.districtEl = this.root.querySelector('#hud-district')!;
    this.clockEl = this.root.querySelector('#hud-clock')!;
    this.radioBtn = this.root.querySelector('#hud-radio-btn')!;
    this.muteBtn = this.root.querySelector('#hud-mute-btn')!;
    this.playerNameEl = this.root.querySelector('#hud-player-name')!;
    this.repPillEl = this.root.querySelector('#hud-rep-pill')!;
    this.cashEl = this.root.querySelector('#hud-cash')!;
    this.cashPopHostEl = this.root.querySelector('#hud-cash-pops')!;
    this.healthBarEl = this.root.querySelector('#hud-hp')!;
    this.armorBarEl = this.root.querySelector('#hud-armor')!;
    this.energyBarEl = this.root.querySelector('#hud-energy')!;
    this.starsEl = this.root.querySelector('#hud-stars')!;
    this.wantedStatusEl = this.root.querySelector('#hud-wanted-status')!;
    this.weaponStripEl = this.root.querySelector('#hud-weapons')!;
    this.missionCardEl = this.root.querySelector('#hud-mission')!;
    this.bannerHostEl = this.root.querySelector('#hud-banner-host')!;
    this.toastStackEl = this.root.querySelector('#hud-toasts')!;
    this.speedoCardEl = this.root.querySelector('#hud-speedo')!;
    this.controlsPlaneEl = this.root.querySelector('#hud-controls-plane');
    this.controlsMainEl = this.root.querySelector('#hud-controls-main');
    this.interactPromptEl = this.root.querySelector('#hud-interact')!;
    this.crosshairEl = this.root.querySelector('#hud-crosshair')!;
    this.bustedOverlayEl = this.root.querySelector('#hud-busted-overlay')!;
    this.bustedCurtainEl = this.root.querySelector('#hud-busted-curtain')!;
    this.bustedBannerEl = this.root.querySelector('#hud-busted-banner')!;
    this.bustedTitleEl = this.root.querySelector('#hud-busted-title')!;
    this.bustedSubEl = this.root.querySelector('#hud-busted-sub')!;
    this.bustedCabEl = this.root.querySelector('#hud-cab-vignette')!;
    this.transitionOverlayEl = this.root.querySelector('#hud-interior-transition')!;
    this.transitionLabelEl = this.root.querySelector('#hud-interior-label')!;
    this.cityLoadingOverlayEl = this.root.querySelector('#hud-city-loading')!;
    this.cityLoadingTitleEl = this.root.querySelector('#hud-city-loading-title')!;
    this.cityLoadingSubEl = this.root.querySelector('#hud-city-loading-sub')!;
    this.modalHostEl = this.root.querySelector('#hud-modal-host')!;

    bindTap(this.radioBtn, () => this.actions.onCycleRadio());
    bindTap(this.muteBtn, () => this.actions.onToggleMute());
    bindTap(this.root.querySelector('#hud-phone-btn'), () => this.actions.onTogglePhone());
    bindTap(this.root.querySelector('#hud-map-btn'), () => this.actions.onToggleMap());
    bindTap(this.root.querySelector('#hud-guide-btn'), () => this.actions.onToggleGuide());
    bindTap(this.root.querySelector('#hud-menu-btn'), () => this.actions.onTogglePause());

    // Touch only: collapse the HUD down to the controls (remembered between visits).
    this.hudToggleBtn = this.root.querySelector('#hud-toggle-btn')!;
    this.applyHudMinimized(readHudMinimized());
    bindTap(this.hudToggleBtn, () => {
      const next = !this.hudMinimized;
      this.applyHudMinimized(next);
      writeHudMinimized(next);
    });
    this.speedoCardEl.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-toggle-lane-assist]')) {
        this.actions.onToggleLaneAssist();
      }
    });

    this.setRadioStatus(this.radioName, this.muted);
  }

  private renderToasts(): void {
    this.toastStackEl.innerHTML = this.toasts
      .map((t) => `<div class="toast tone-${t.tone}">${t.text}</div>`)
      .join('');
  }

  private renderModal(state: WorldState): void {
    this.arcadeCabinet?.destroy();
    this.arcadeCabinet = null;
    this.cornholeGame?.destroy();
    this.cornholeGame = null;
    this.titletownGame?.destroy();
    this.titletownGame = null;
    document.body.classList.toggle('hud-modal-open', this.modalMode !== 'none');
    if (this.modalMode === 'none') {
      this.modalHostEl.innerHTML = '';
      return;
    }

    const { player, stats } = state;
    let title = 'OSHKOSH GTR MENU';
    let subtitle = 'Manage your saved games, businesses & career stats.';
    let bodyHtml = '';

    const playerName = player.name || 'Player';
    const playerNameUpper = playerName.toUpperCase();

    if (this.modalMode === 'map') {
      title = `${CITY_META[state.cityId].name} — CITY MAP`;
      subtitle = 'Click anywhere on the map to drop or clear a GPS Waypoint • Press [M] to return.';
      const gps = state.gpsWaypoint;
      const gpsDistMeters = gps
        ? Math.round(Math.hypot(gps.x - player.x, gps.y - player.y) * 0.25)
        : 0;
      const gpsBarHtml = gps
        ? `<div class="map-gps-bar active">
             <span>📍 <strong>GPS WAYPOINT:</strong> ${gps.label || 'CUSTOM PIN'} • ${gpsDistMeters.toLocaleString()} m</span>
             <button class="btn btn-danger" id="map-clear-gps" style="padding:4px 10px;font-size:11px">CLEAR GPS</button>
           </div>`
        : `<div class="map-gps-bar">
             <span>📍 Click anywhere on the map to drop a glowing purple GPS Waypoint (tracks on radar &amp; 3D beacon).</span>
           </div>`;
      const mapW = 640;
      const mapH = state.cityId === 'oshkosh' ? 486 : state.cityId === 'lambeau_north' ? 468 : 440;
      bodyHtml = `
        <canvas class="full-map-canvas" id="full-city-map-canvas" width="${mapW}" height="${mapH}"></canvas>
        ${gpsBarHtml}
        <div class="map-legend-grid">
          <div class="map-legend-chip"><span class="map-badge" style="background:#ff2e93;color:#ffffff">▲</span><span><strong>YOU</strong> — ${playerName}</span></div>
          <div class="map-legend-chip"><span class="map-badge" style="background:#c084fc;color:#08101c">◎</span><span><strong>GPS</strong> — Click Map</span></div>
          <div class="map-legend-chip"><span class="map-badge" style="background:#00f0ff;color:#08101c">★</span><span><strong>Home</strong> — Nap &amp; Save</span></div>
          <div class="map-legend-chip"><span class="map-badge" style="background:#ef4444;color:#ffffff">G</span><span><strong>Gun Shop</strong> — Weapons</span></div>
          <div class="map-legend-chip"><span class="map-badge" style="background:#34d399;color:#08101c">$</span><span><strong>Shops</strong> — Mart, Garage &amp; Diner</span></div>
          <div class="map-legend-chip"><span class="map-badge" style="background:#f97316;color:#ffffff">F</span><span><strong>Gas</strong> — Fuel, Food &amp; Rob</span></div>
          <div class="map-legend-chip"><span class="map-badge" style="background:#c084fc;color:#08101c">B</span><span><strong>Boutique</strong> — Outfits &amp; Shades</span></div>
          <div class="map-legend-chip"><span class="map-badge" style="background:#ff3ea5;color:#ffffff">A</span><span><strong>Arcade</strong> — Rep &amp; Prizes</span></div>
          <div class="map-legend-chip"><span class="map-badge" style="background:#facc15;color:#08101c">M</span><span><strong>Jobs</strong> — Missions</span></div>
          <div class="map-legend-chip"><span class="map-badge" style="background:#3b82f6;color:#ffffff">P</span><span><strong>Police</strong> — ${getPoliceHqName(state.cityId)}</span></div>
        </div>
        <div class="map-resume-row touch-only">
          <button class="btn btn-pink" data-modal-resume>Resume</button>
        </div>
      `;
    } else if (this.modalMode === 'phone') {
      const repTier = getStreetRepTier(state.streetRep);
      const nextTier = STREET_REP_TIERS.find((t) => t.tier === repTier.tier + 1) ?? null;
      const tierPct = nextTier
        ? Math.min(
            100,
            Math.max(
              0,
              Math.round(((state.streetRep - repTier.minRep) / Math.max(1, nextTier.minRep - repTier.minRep)) * 100),
            ),
          )
        : 100;
      const uniqueCleared = CAMPAIGN_MISSIONS.filter((m) => (state.completedMissions[m.id] ?? 0) > 0).length;
      const hrs = Math.floor(state.timeOfDay) % 24;
      const mins = Math.floor((state.timeOfDay % 1) * 60);
      const timeStr = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
      const weatherTag =
        state.weather === 'snow'
          ? '❄ SNOW'
          : state.weather === 'rain'
            ? '🌧 RAIN'
            : state.isWinterSeason
              ? '☀ CRISP'
              : '☀ CLEAR';
      const discountPct = Math.round(getGunShopDiscount(state.streetRep) * 100);
      const pendingCash = Math.floor(state.pendingPropertyIncome);
      const dailyEmpireRate = state.ownedProperties.reduce(
        (acc, pid) => acc + (PROPERTY_SPECS[pid]?.dailyIncome ?? 0),
        0,
      );

      let appHtml = '';
      if (this.phoneTab === 'jobs') {
        const activeBanner = state.activeMission
          ? `
            <div class="phone-active-job">
              <div>
                <div class="phone-active-kicker">★ ACTIVE CONTRACT</div>
                <strong>${escapeHtml(state.activeMission.title)}</strong>
                <div class="phone-active-obj">${escapeHtml(state.activeMission.objectiveText)}</div>
              </div>
              <button class="btn btn-danger" data-abort-mission>ABORT</button>
            </div>
          `
          : '';

        const filteredMissions = CAMPAIGN_MISSIONS.filter(
          (m) =>
            (this.phoneActFilter === 'all' || m.act === this.phoneActFilter) &&
            (this.phoneContactFilter === 'all' || m.contactId === this.phoneContactFilter),
        );

        const filterContactSpec =
          this.phoneContactFilter !== 'all' ? CONTACTS[this.phoneContactFilter] : null;

        const jobsListHtml = filteredMissions
          .map((m) => {
            const contact = CONTACTS[m.contactId];
            const doneCount = state.completedMissions[m.id] ?? 0;
            const isActive = state.activeMission?.id === m.id;
            const repLocked = state.streetRep < m.minRep;
            const prereqSpec = m.prereqMissionId
              ? CAMPAIGN_MISSIONS.find((x) => x.id === m.prereqMissionId)
              : undefined;
            const prereqLocked = Boolean(
              m.prereqMissionId && (state.completedMissions[m.prereqMissionId] ?? 0) === 0,
            );
            const line1 = escapeHtml(m.briefingLines[0].replace(/\{player\}/g, playerName));
            const line2 = escapeHtml(m.briefingLines[1].replace(/\{player\}/g, playerName));
            const handoffPill = m.handoffWeapon
              ? `<span class="mission-pill handoff">🔫 ${WEAPON_SPECS[m.handoffWeapon].shortName}</span>`
              : '';

            let actionHtml = '';
            if (isActive) {
              actionHtml = `<span class="mission-state-tag active">LIVE</span>`;
            } else if (repLocked) {
              actionHtml = `<span class="mission-state-tag locked">🔒 ${m.minRep}</span>`;
            } else if (prereqLocked && prereqSpec) {
              actionHtml = `<span class="mission-state-tag locked" title="Requires ${escapeHtml(prereqSpec.title)}">🔒 JOB #${prereqSpec.order}</span>`;
            } else {
              actionHtml = `<button class="btn ${doneCount > 0 ? '' : 'btn-pink'}" data-start-mission="${m.id}">${doneCount > 0 ? 'REPLAY' : 'ACCEPT'}</button>`;
            }

            return `
              <div class="phone-job-card ${doneCount > 0 ? 'cleared' : ''} ${repLocked || prereqLocked ? 'locked' : ''}" style="--contact-accent:${contact.accent}">
                <div class="phone-job-rail"></div>
                <div class="phone-job-avatar">${renderContactPortrait(m.contactId)}</div>
                <div class="phone-job-main">
                  <div class="phone-job-top">
                    <span class="phone-act-badge">ACT ${m.act} • #${m.order}</span>
                    <strong class="phone-job-title">${m.title}</strong>
                    ${doneCount > 0 ? `<span class="mission-pill done">✓ ${doneCount}×</span>` : ''}
                  </div>
                  <div class="phone-job-from" style="color:${contact.accent}">${contact.name} • ${contact.district}</div>
                  <div class="phone-job-brief">${line1}<br>${line2}</div>
                  <div class="phone-job-foot">
                    <div class="phone-job-pills">
                      <span class="mission-pill cash">+$${m.rewardCash.toLocaleString()}</span>
                      <span class="mission-pill rep">+${m.rewardRep} REP</span>
                      ${handoffPill}
                    </div>
                    ${actionHtml}
                  </div>
                </div>
              </div>
            `;
          })
          .join('');

        appHtml = `
          ${activeBanner}
          <div class="phone-filter-row">
            ${(['all', 1, 2, 3] as const)
              .map(
                (a) =>
                  `<button class="phone-filter-pill ${this.phoneActFilter === a ? 'active' : ''}" data-phone-act="${a}">${a === 'all' ? 'ALL ACTS' : `ACT ${a}`}</button>`,
              )
              .join('')}
            ${
              filterContactSpec
                ? `<button class="phone-filter-pill contact-chip-filter" data-phone-clear-contact style="border-color:${filterContactSpec.accent};color:${filterContactSpec.accent}">${filterContactSpec.name} ✕</button>`
                : ''
            }
          </div>
          <div class="phone-jobs-stack">${jobsListHtml}</div>
        `;
      } else if (this.phoneTab === 'contacts') {
        appHtml = `<div class="phone-contacts-stack">${(Object.keys(CONTACTS) as ContactId[])
          .map((cid) => {
            const c = CONTACTS[cid];
            const total = CAMPAIGN_MISSIONS.filter((m) => m.contactId === cid).length;
            const cleared = CAMPAIGN_MISSIONS.filter(
              (m) => m.contactId === cid && (state.completedMissions[m.id] ?? 0) > 0,
            ).length;
            const pct = Math.round((cleared / Math.max(1, total)) * 100);
            return `
              <div class="phone-contact-card" style="--contact-accent:${c.accent}">
                <div class="phone-contact-top">
                  ${renderContactPortrait(cid)}
                  <div class="phone-contact-info">
                    <div class="phone-contact-name" style="color:${c.accent}">${c.name}</div>
                    <div class="phone-contact-role">${c.role} • ${c.district}</div>
                    <div class="phone-contact-tag">${c.tagline}</div>
                  </div>
                </div>
                <div class="phone-contact-prog-row">
                  <span>CONTRACTS CLEARED</span>
                  <strong>${cleared} / ${total}</strong>
                </div>
                <div class="rep-progress-track"><div class="rep-progress-fill" style="width:${pct}%;background:${c.accent}"></div></div>
                <div class="phone-contact-actions">
                  <button class="btn btn-pink" data-phone-contact-filter="${cid}">VIEW ${c.name.split(' ')[0].toUpperCase()} JOBS →</button>
                </div>
              </div>
            `;
          })
          .join('')}</div>`;
      } else {
        const rivalSpec = CITY_RIVALS[state.cityId];
        const rivalThreat = getRivalThreatStatus(state.streetRep, rivalSpec);
        const prominence = getCivicProminenceStatus(state.ownedProperties);
        const turfLabel = [...rivalSpec.turfDistricts, ...(rivalThreat.level === 'hunted' ? rivalSpec.contestedDistricts : [])]
          .map((d) => DISTRICT_META[d].name)
          .join(' • ');

        const tierRows = STREET_REP_TIERS.map((t) => {
          const unlocked = state.streetRep >= t.minRep;
          return `
            <div class="phone-tier-row ${unlocked ? 'unlocked' : 'locked'}">
              <div>
                <span class="phone-tier-badge" style="color:${t.accent}">T${t.tier} ${t.title}</span>
                <div class="phone-tier-perk">${t.perk}</div>
              </div>
              <span class="phone-tier-req">${unlocked ? '✓ ACTIVE' : `${t.minRep.toLocaleString()} REP`}</span>
            </div>
          `;
        }).join('');

        const threatDesc =
          rivalThreat.level === 'hunted'
            ? 'Hit squads actively hunt you across turf & Downtown Neon.'
            : rivalThreat.level === 'marked'
              ? `Enforcers attack on sight in turf districts (${rivalThreat.nextRep?.toLocaleString()} REP for Hunted).`
              : `Laying low on turf unless provoked (${rivalThreat.nextRep?.toLocaleString()} REP for Marked).`;
        appHtml = `
          <div class="phone-cred-hero" style="border-color:${repTier.accent}66">
            <div class="phone-cred-top">
              <div>
                <span class="rep-tier-badge" style="color:${repTier.accent}">★ TIER ${repTier.tier}: ${repTier.title.toUpperCase()}</span>
                <div class="slot-meta">${repTier.perk}</div>
              </div>
              <div class="phone-cred-score">${state.streetRep.toLocaleString()} <small>REP</small></div>
            </div>
            <div class="rep-progress-track"><div class="rep-progress-fill" style="width:${tierPct}%;background:linear-gradient(90deg, ${repTier.accent}, #ff3ea5)"></div></div>
            <div class="rep-progress-labels">
              <span>${nextTier ? `Next: T${nextTier.tier} ${nextTier.title} (${nextTier.minRep.toLocaleString()})` : state.cityId === 'leonida_bay' ? 'MAX RANK: SAN BOHR KINGPIN' : 'MAX RANK: OSHKOSH KINGPIN'}</span>
              <span>${discountPct > 0 ? `${discountPct}% ARMORY OFF • ` : ''}${uniqueCleared}/${CAMPAIGN_MISSIONS.length} JOBS</span>
            </div>
          </div>

          <div class="phone-wallet-card">
            <div class="phone-wallet-grid">
              <div><span>POCKET CASH</span><strong>$${Math.floor(player.cash).toLocaleString()}</strong></div>
              <div><span>HOME SAFE</span><strong style="color:#34d399">$${Math.floor(state.homeSafe.cash).toLocaleString()}</strong></div>
              <div><span>EMPIRE/DAY</span><strong style="color:#facc15">$${dailyEmpireRate.toLocaleString()}</strong></div>
            </div>
            ${
              pendingCash >= 1
                ? `<button class="btn btn-pink" data-shop="collect_income" style="width:100%;margin-top:8px">COLLECT $${pendingCash.toLocaleString()} EMPIRE PAYOUT</button>`
                : ''
            }
          </div>

          <div class="phone-standing-grid">
            <div class="phone-standing-card" style="border-color:${prominence.color}55">
              <div class="phone-standing-head">
                <strong>CIVIC STANDING</strong>
                <span class="phone-standing-pill" style="color:${prominence.color};border-color:${prominence.color}66">
                  ${prominence.isProminent ? `★ ${prominence.label}` : `${prominence.ownedCount}/${PROMINENT_MIN_PROPERTIES} BIZ • $${prominence.dailyIncome.toLocaleString()}/$${PROMINENT_MIN_DAILY_INCOME.toLocaleString()}`}
                </span>
              </div>
              <div class="phone-standing-meta">${prominence.nextHint}</div>
            </div>
            <div class="phone-standing-card" style="border-color:${rivalThreat.color}55">
              <div class="phone-standing-head">
                <strong>${rivalSpec.name.toUpperCase()}</strong>
                <span class="phone-standing-pill" style="color:${rivalThreat.color};border-color:${rivalThreat.color}66">${rivalThreat.label}</span>
              </div>
              <div class="phone-standing-meta">${threatDesc} Active turf: ${turfLabel}.</div>
            </div>
          </div>

          <div class="phone-tier-stack">${tierRows}</div>
        `;
      }

      const dockIconJobs = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 5V3.5A1.5 1.5 0 0 1 10.5 2h3A1.5 1.5 0 0 1 15 3.5V5M4 11h16" stroke="currentColor" stroke-width="2"/></svg>`;
      const dockIconContacts = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 19.5c1.5-3.5 4.2-5 7-5s5.5 1.5 7 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
      const dockIconCred = `<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,3 14.8,8.7 21,9.6 16.5,14 17.6,20.2 12,17.2 6.4,20.2 7.5,14 3,9.6 9.2,8.7" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;

      this.modalHostEl.innerHTML = `
        <div class="phone-shell-backdrop" id="modal-backdrop">
          <div class="phone-device">
            <div class="phone-btn-side phone-vol-up"></div>
            <div class="phone-btn-side phone-vol-dn"></div>
            <div class="phone-btn-side phone-pwr"></div>
            <div class="phone-notch-bar">
              <span class="phone-status-time">${timeStr}</span>
              <div class="phone-dynamic-island">
                <span class="phone-cam-dot"></span>
                <span>${this.muted ? 'RADIO MUTED' : 'VICE LIVE'}</span>
              </div>
              <div class="phone-status-right">
                <span>${weatherTag}</span>
                <svg viewBox="0 0 16 12" class="phone-sig-svg" aria-hidden="true">
                  <rect x="1" y="8" width="2.2" height="3" rx="0.6" fill="currentColor"/>
                  <rect x="4.5" y="6" width="2.2" height="5" rx="0.6" fill="currentColor"/>
                  <rect x="8" y="3.5" width="2.2" height="7.5" rx="0.6" fill="currentColor"/>
                  <rect x="11.5" y="1" width="2.2" height="10" rx="0.6" fill="currentColor"/>
                </svg>
                <span class="phone-batt"><span></span></span>
              </div>
            </div>

            <div class="phone-header">
              <div>
                <div class="phone-os-kicker">VICE OS 4.0 • ${escapeHtml(playerNameUpper)}</div>
                <div class="phone-header-title">${this.phoneTab === 'jobs' ? 'Contract Board' : this.phoneTab === 'contacts' ? 'Crew Contacts' : 'Street Cred & Vault'}</div>
              </div>
              <div class="phone-header-right">
                <span class="phone-cash-chip">$${Math.floor(player.cash).toLocaleString()}</span>
                <button class="phone-close-pill" id="modal-close-btn" title="Close Phone [P]">✕</button>
              </div>
            </div>

            <div class="phone-viewport">
              ${appHtml}
              ${this.modalFeedback ? `<div class="modal-feedback">${this.modalFeedback}</div>` : ''}
            </div>

            <div class="phone-dock">
              <button class="phone-dock-btn ${this.phoneTab === 'jobs' ? 'active' : ''}" data-phone-tab="jobs">${dockIconJobs}<span>JOBS</span></button>
              <button class="phone-dock-btn ${this.phoneTab === 'contacts' ? 'active' : ''}" data-phone-tab="contacts">${dockIconContacts}<span>CONTACTS</span></button>
              <button class="phone-dock-btn ${this.phoneTab === 'cred' ? 'active' : ''}" data-phone-tab="cred">${dockIconCred}<span>CRED</span></button>
            </div>
            <div class="phone-home-bar" id="phone-home-bar" title="Close Phone"><span></span></div>
          </div>
        </div>
      `;
      this.bindModalEvents(state);
      return;
    } else if (this.modalMode === 'guide') {
      title = 'CONTROLS — COMMAND GUIDE';
      subtitle = 'Press [H] anytime to toggle this guide.';
      bodyHtml = `
        <div class="guide-grid">
          <div class="guide-card">
            <h4>On Foot & Combat</h4>
            <div class="guide-row"><span>Move / Strafe</span><kbd>↑ ↓ ← →</kbd></div>
            <div class="guide-row"><span>Rotate 360° Camera</span><kbd>A / D</kbd></div>
            <div class="guide-row"><span>Camera Pitch Up / Down</span><kbd>W / S</kbd></div>
            <div class="guide-row"><span>Cycle Camera (Chase / Close / Hood)</span><kbd>V</kbd></div>
            <div class="guide-row"><span>Mouse Look (360°)</span><kbd>CLICK / R-DRAG</kbd></div>
            <div class="guide-row"><span>Precision Crosshair Aim</span><kbd>HOLD RIGHT CLICK</kbd></div>
            <div class="guide-row"><span>Sprint / Swim Fast</span><kbd>SHIFT</kbd></div>
            <div class="guide-row"><span>Attack / Fire / Throw</span><kbd>LEFT CLICK / J</kbd></div>
            <div class="guide-row"><span>Cycle / Select Weapon</span><kbd>TAB / SCROLL / 1-8</kbd></div>
          </div>

          <div class="guide-card">
            <h4>Driving & Menus</h4>
            <div class="guide-row"><span>Enter / Exit / Hijack Car</span><kbd>E or F</kbd></div>
            <div class="guide-row"><span>Enter Building / Nap / Shop</span><kbd>E or F</kbd></div>
            <div class="guide-row"><span>Gas / Brake / Steer</span><kbd>↑ ↓ ← →</kbd></div>
            <div class="guide-row"><span>Handbrake Drift</span><kbd>SPACE</kbd></div>
            <div class="guide-row"><span>Nitro Boost</span><kbd>SHIFT</kbd></div>
            <div class="guide-row"><span>Lane Assist (Auto-Center)</span><kbd>L</kbd></div>
            <div class="guide-row"><span>Cycle Radio (Next / Prev)</span><kbd>R / SHIFT+R / [ ]</kbd></div>
            <div class="guide-row"><span>Toggle Weather (Clear / Rain / Snow)</span><kbd>K</kbd></div>
            <div class="guide-row"><span>Graphics Quality (Low / Med / High / Ultra)</span><kbd>G</kbd></div>
            <div class="guide-row"><span>Phone Contacts &amp; Campaign Jobs</span><kbd>P</kbd></div>
            <div class="guide-row"><span>Full City Map &amp; Click GPS</span><kbd>M</kbd></div>
            <div class="guide-row"><span>Pause & Save Game</span><kbd>ESC</kbd></div>
          </div>

          <div class="guide-card">
            <h4>Flying (EAA Airfield planes)</h4>
            <div class="guide-row"><span>Get In / Out (on the ground)</span><kbd>E or F</kbd></div>
            <div class="guide-row"><span>Throttle Up / Down (it stays set)</span><kbd>↑ / ↓</kbd></div>
            <div class="guide-row"><span>Bank &amp; Turn / Steer on the Ground</span><kbd>← →</kbd></div>
            <div class="guide-row"><span>Climb (lift off at takeoff speed)</span><kbd>SPACE / W</kbd></div>
            <div class="guide-row"><span>Dive / Descend to Land</span><kbd>SHIFT / S</kbd></div>
            <div class="guide-row"><span>Brake (throttle closed)</span><kbd>HOLD ↓</kbd></div>
            <div class="guide-row"><span>Roof landing assist: point at a flat roof and hold DIVE; it glides down, lines up and brakes</span><kbd>ROOFS</kbd></div>
            <div class="guide-row"><span>Touch Screen</span><kbd>STICK + CLIMB / DIVE</kbd></div>
          </div>
        </div>

        <div style="margin-top:16px;display:flex;justify-content:flex-end;gap:8px">
          <button class="btn btn-pink" id="modal-resume-bottom">LET'S ROLL! [H / ESC]</button>
        </div>
      `;
    } else if (this.modalMode === 'garage') {
      title = "VEX'S PAY 'N' SPRAY & GARAGE";
      subtitle = `${playerName} Cash: $${Math.floor(player.cash).toLocaleString()} • Respray repairs tires/fire & wipes ALL ★ heat!`;
      const speedCost = SHOP_PRICES.speedUpgradeBase * (player.upgrades.speedLevel + 1);
      const nitroCost = SHOP_PRICES.nitroUpgradeBase * (player.upgrades.nitroLevel + 1);
      const armorCost = 400 * (player.upgrades.armorLevel + 1);
      const paintButtons = VEHICLE_PAINT_OPTIONS.map(
        (pt) =>
          `<button class="paint-swatch-btn" data-shop="${pt.id}" title="${pt.label} ($${pt.cost})"><span class="paint-dot" style="background:${pt.color}"></span><span>${pt.label}</span></button>`,
      ).join('');

      bodyHtml = `
        <div class="shop-grid">
          <div class="shop-item">
            <div>
              <h4>Pay 'N' Spray Respray &amp; Full Repair</h4>
              <p>Fresh paint, repairs hull &amp; shredded tires, extinguishes fire, and wipes ALL Wanted stars!</p>
            </div>
            <button class="btn btn-pink" data-shop="repair_car">RESPRAY — $${SHOP_PRICES.repairVehicle}</button>
          </div>
          <div class="shop-item">
            <div>
              <h4>Custom Vipera GT Delivery</h4>
              <p>Spawns a fresh supercar parked right outside the garage.</p>
            </div>
            <button class="btn" data-shop="spawn_supercar">DELIVER — $${SHOP_PRICES.spawnSuperCar}</button>
          </div>
          <div class="shop-item">
            <div>
              <h4>Turbo Engine (Lv ${player.upgrades.speedLevel}/3)</h4>
              <p>Permanently boosts ${playerName}'s vehicle top speed &amp; sprint agility.</p>
            </div>
            <button class="btn" data-shop="upgrade_speed">${player.upgrades.speedLevel >= 3 ? 'MAXED' : `UPGRADE — $${speedCost}`}</button>
          </div>
          <div class="shop-item">
            <div>
              <h4>Neon Nitro Core (Lv ${player.upgrades.nitroLevel}/3)</h4>
              <p>Longer-lasting nitro boost during street races and police escapes.</p>
            </div>
            <button class="btn" data-shop="upgrade_nitro">${player.upgrades.nitroLevel >= 3 ? 'MAXED' : `UPGRADE — $${nitroCost}`}</button>
          </div>
          <div class="shop-item">
            <div>
              <h4>Reinforced Chassis Armor (Lv ${player.upgrades.armorLevel}/3)</h4>
              <p>+20% hull durability per level on your personal &amp; tuned vehicles.</p>
            </div>
            <button class="btn" data-shop="upgrade_armor">${player.upgrades.armorLevel >= 3 ? 'MAXED' : `UPGRADE — $${armorCost}`}</button>
          </div>
          <div class="shop-item">
            <div>
              <h4>Custom Paint Studio ($120)</h4>
              <p>Repaint your current or nearby ride before storing it in your Personal Garage!</p>
            </div>
            <div class="paint-swatch-row">${paintButtons}</div>
          </div>
        </div>
      `;
    } else if (this.modalMode === 'armory') {
      const discount = getGunShopDiscount(state.streetRep);
      const discLabel = discount > 0 ? ` • ★ ${Math.round(discount * 100)}% REP DISCOUNT ACTIVE` : '';
      title =
        state.activeInteriorShop?.name ??
        (state.cityId === 'leonida_bay' ? 'SAN BOHR GUN & TACTICAL' : 'OSHKOSH GUN & TACTICAL');
      subtitle = `${escapeHtml(playerName)} Cash: $${Math.floor(player.cash).toLocaleString()}${discLabel} • Cycle weapons with [TAB], [SCROLL] or [1–8]`;
      const buyBtn = (id: keyof typeof WEAPON_SPECS, action: string, desc: string): string => {
        const spec = WEAPON_SPECS[id];
        const owned = player.unlockedWeapons.includes(id);
        const isInf = id === 'stun_baton' || id === 'pulse_pistol';
        const ammoCost = Math.round(spec.ammoCost * (1 - discount));
        const unlockCost = Math.round(spec.cost * (1 - discount));
        const label = owned
          ? isInf
            ? 'OWNED'
            : `AMMO +${spec.ammoPack} — $${ammoCost}`
          : `BUY — $${unlockCost}`;
        return `<div class="shop-item">
          <div>
            <h4>${spec.name} ${owned && !isInf ? `(${player.ammo[id] ?? 0})` : ''}</h4>
            <p>${desc}</p>
          </div>
          <button class="btn ${owned ? '' : 'btn-pink'}" data-shop="${action}">${label}</button>
        </div>`;
      };

      bodyHtml = `
        <div class="shop-grid">
          <div class="shop-item">
            <div>
              <h4>Tactical Kevlar Vest</h4>
              <p>Refills ballistic armor to 100%. Absorbs 65% of incoming hits.</p>
            </div>
            <button class="btn" data-shop="armor">REFILL — $${SHOP_PRICES.refillArmor}</button>
          </div>
          <div class="shop-item">
            <div>
              <h4>First-Aid Medkit</h4>
              <p>Full health &amp; energy recovery before heading back out.</p>
            </div>
            <button class="btn" data-shop="heal">HEAL — $${SHOP_PRICES.healFull}</button>
          </div>
          ${buyBtn('stun_baton', 'buy_baton', 'Quiet close-quarters tactical baton — great for stealth takedowns.')}
          ${buyBtn('pulse_pistol', 'buy_pistol', 'Reliable 9mm sidearm with drive-by readiness and crisp accuracy.')}
          ${buyBtn('scatter_shotgun', 'buy_shotgun', '12-gauge 5-pellet pump shotgun — shreds close targets & engines.')}
          ${buyBtn('plasma_smg', 'buy_smg', 'Rapid-fire submachine gun — fires straight from the car window!')}
          ${buyBtn('pulse_carbine', 'buy_carbine', 'Long-range tactical carbine for plaza firefights & choppers.')}
          ${buyBtn('frag_grenade', 'buy_grenade', 'Bouncing timed frag grenades with heavy shockwave blast radius.')}
          ${buyBtn('emp_launcher', 'buy_emp', 'Heavy EMP launcher — disables pursuing police cruisers & choppers.')}
        </div>
      `;
    } else if (this.modalMode === 'diner') {
      const shop = state.activeInteriorShop;
      title = shop?.name ?? 'STARLIGHT DINER';
      const hideNote =
        state.wanted.stars > 0
          ? shop?.dinerHiddenFromPolice
            ? ` • Laying low unseen (clearing in ~${Math.ceil(shop.dinerHideTimer ?? 0)}s)`
            : ` • ⚠ ${getPoliceAgencyName(state.cityId)} saw you enter — waiting outside!`
          : ' • Sit back, eat & relax';
      subtitle = `${playerName} Cash: $${Math.floor(player.cash).toLocaleString()}${hideNote}`;
      bodyHtml = `
        <div class="shop-grid">
          <div class="shop-item">
            <div>
              <h4>Coffee &amp; Stack of Pancakes</h4>
              <p>Fresh hot coffee &amp; buttermilk pancakes (+35 Energy, +20 HP).</p>
            </div>
            <button class="btn" data-shop="diner_coffee_pancakes">ORDER — $10</button>
          </div>
          <div class="shop-item">
            <div>
              <h4>Vanilla Malt &amp; Cherry Pie</h4>
              <p>Classic diner shake and warm slice of pie (+40 Energy, +25 HP).</p>
            </div>
            <button class="btn" data-shop="diner_shake_pie">ORDER — $12</button>
          </div>
          <div class="shop-item">
            <div>
              <h4>Classic Cheeseburger &amp; Fries</h4>
              <p>Double smash patty, cheddar &amp; crispy diner fries (+55 Energy, +40 HP).</p>
            </div>
            <button class="btn btn-pink" data-shop="diner_burger_fries">ORDER — $16</button>
          </div>
          <div class="shop-item">
            <div>
              <h4>Starlight All-Day Breakfast Platter</h4>
              <p>Eggs, hashbrowns, toast &amp; coffee — restores 100% Energy &amp; HP!</p>
            </div>
            <button class="btn btn-pink" data-shop="diner_full_platter">ORDER — $22</button>
          </div>
        </div>
      `;
    } else if (this.modalMode === 'debs') {
      const shop = state.activeInteriorShop;
      title = shop?.name ?? "DEB'S SPARE TIME";
      subtitle = `${escapeHtml(playerName)} Cash: $${Math.floor(player.cash).toLocaleString()} • Server Luke`;
      if (!this.debsSelectedFish) {
        bodyHtml = `
          <div class="debs-luke-prompt">🐟 Luke: "Welcome in! What kind of Friday fish fry can I put in for you tonight?"</div>
          <div class="debs-choice-grid">
            <button class="btn debs-choice-btn" data-debs-fish="whitefish">
              <strong>Whitefish</strong>
              <span>Crisp golden Door County whitefish fillets</span>
              <span class="debs-price-tag">$12</span>
            </button>
            <button class="btn debs-choice-btn" data-debs-fish="perch">
              <strong>Perch</strong>
              <span>Beer-battered Wisconsin lake perch</span>
              <span class="debs-price-tag">$12</span>
            </button>
            <button class="btn debs-choice-btn" data-debs-fish="cod">
              <strong>Cod</strong>
              <span>Classic pub-battered Atlantic cod fillets</span>
              <span class="debs-price-tag">$15</span>
            </button>
          </div>
          <div class="shop-item" style="margin-top:14px;">
            <div>
              <h4>Gallon Pitcher of Wisconsin Amber</h4>
              <p>Chilled tavern pitcher poured straight from the draft tower.</p>
            </div>
            <button class="btn" data-debs-final="debs_gallon_pitcher">POUR PITCHER — $10</button>
          </div>
        `;
      } else {
        const fishNames: Record<'whitefish' | 'perch' | 'cod', string> = {
          whitefish: 'Whitefish',
          perch: 'Perch',
          cod: 'Cod',
        };
        const sides = [
          { id: 'fresh_fries', label: 'Fresh Fries', icon: '🍟' },
          { id: 'criss_cuts', label: 'Criss-Cuts', icon: '🧇' },
          { id: 'tater_tots', label: 'Tater Tots', icon: '🧆' },
          { id: 'baked_potato', label: 'Baked Potato', icon: '🥔' },
          { id: 'sweet_potato_fries', label: 'Sweet Potato Fries', icon: '🍠' },
          { id: 'cole_slaw', label: 'Cole Slaw', icon: '🥗' },
        ];
        bodyHtml = `
          <div class="debs-luke-prompt">🐟 Luke: "You bet — ${fishNames[this.debsSelectedFish]} it is. And what side comes with that?"</div>
          <div class="debs-choice-grid">
            ${sides
              .map(
                (s) => `
              <button class="btn debs-choice-btn" data-debs-final="debs_order_${this.debsSelectedFish}_${s.id}">
                <strong>${s.icon} ${s.label}</strong>
              </button>`,
              )
              .join('')}
          </div>
          <div style="margin-top:14px;display:flex;justify-content:flex-start;">
            <button class="btn" id="debs-back-fish">← Pick a different fish</button>
          </div>
        `;
      }
    } else if (this.modalMode === 'boutique') {
      title = 'VICE THREADS BOUTIQUE';
      subtitle = `${escapeHtml(playerName)} Cash: $${Math.floor(player.cash).toLocaleString()} • 50% Off Season Sale! Designer Fits, Shades & 3D Fitting Room`;
      const outfitCards = BOUTIQUE_OUTFITS.map((o) => {
        const wearing =
          player.avatar.jacketColor.toLowerCase() === o.jacketColor.toLowerCase() &&
          player.avatar.shirtColor.toLowerCase() === o.shirtColor.toLowerCase() &&
          player.avatar.pantsColor.toLowerCase() === o.pantsColor.toLowerCase();
        return `
          <div class="shop-item">
            <div>
              <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px">
                <span class="paint-dot" style="background:${o.jacketColor}" title="Jacket"></span>
                <span class="paint-dot" style="background:${o.shirtColor}" title="Shirt"></span>
                <span class="paint-dot" style="background:${o.pantsColor}" title="Pants"></span>
                <h4 style="margin:0">${o.name}</h4>
              </div>
              <p>${o.desc}${o.shades ? ' • Includes Aviator Shades' : ''}</p>
            </div>
            <button class="btn ${wearing ? '' : 'btn-pink'}" data-shop="boutique_outfit_${o.id}">${wearing ? 'WEARING' : `BUY & WEAR — $${o.cost}`}</button>
          </div>
        `;
      }).join('');
      bodyHtml = `
        <div style="margin-bottom:10px;display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-pink" id="modal-customize-look">OPEN 3D FITTING ROOM (FULL LOOK)</button>
          <button class="btn" data-shop="boutique_shades">${player.avatar.shades ? 'REMOVE SUNGLASSES' : 'BUY DESIGNER SHADES — $32'}</button>
        </div>
        <div class="shop-grid">${outfitCards}</div>
      `;
    } else if (this.modalMode === 'arcade') {
      const ownsArcade = state.ownedProperties.includes('ocean_arcade');
      const spec = ARCADE_GAME_SPECS[this.selectedArcadeGame];
      const gameTabs = (['skeeball', 'breakout', 'starviper'] as ArcadeGameId[])
        .map((gid) => {
          const g = ARCADE_GAME_SPECS[gid];
          const active = gid === this.selectedArcadeGame;
          return `<button class="arcade-tab ${active ? 'selected' : ''}" data-arcade-tab="${gid}">${g.title} <small>${ownsArcade ? 'FREE' : '$1 → WIN $5'}</small></button>`;
        })
        .join('');

      title = 'BOARDWALK NEON ARCADE — PLAYABLE CABINETS';
      subtitle = `${escapeHtml(playerName)} • $1 to Play • Win $5–$8 Prizes + Street Rep${ownsArcade ? ' • ★ OWNER VIP: FREE PLAY!' : ''}`;
      bodyHtml = `
        <div class="arcade-cabinet-shell">
          <div class="arcade-status-bar">
            <span id="arcade-cash-pill">Cash: <strong>$${Math.floor(player.cash).toLocaleString()}</strong></span>
            <span id="arcade-rep-pill">Street Rep: <strong>${state.streetRep.toLocaleString()}</strong></span>
            <span class="arcade-vip-tag">${ownsArcade ? '★ OWNER FREE PLAY' : '$1 INSERT COIN • WIN $5!'}</span>
          </div>
          <div class="arcade-tabs">${gameTabs}</div>
          <div class="arcade-crt-bezel">
            <canvas id="arcade-crt-canvas" class="arcade-crt-canvas" width="440" height="270"></canvas>
          </div>
          <div class="arcade-status-line" id="arcade-status-line">${spec.title} — ${spec.controlsHint}</div>
          <div class="arcade-action-bar">
            <button class="btn btn-pink" id="arcade-play-btn">${ownsArcade ? 'FREE OWNER PLAY' : 'INSERT $1 &amp; PLAY (WIN $5)'}</button>
            <button class="btn" data-shop="arcade_snack">🥨 PRETZEL &amp; SLUSHIE — ${ownsArcade ? 'FREE (OWNER)' : '$10'}</button>
          </div>
        </div>
      `;
    } else if (this.modalMode === 'cornhole') {
      title = 'LAMBEAU — TAILGATE CORNHOLE / BAGS';
      subtitle = `${escapeHtml(playerName)} • First to 11 Cancellation Scoring • [← / →] Aim • Hold & Release [SPACE] to Toss`;
      bodyHtml = `
        <div class="cornhole-shell">
          <div class="arcade-status-bar" style="border-color:rgba(250,204,21,0.4)">
            <span id="cornhole-cash-pill">Cash: <strong>$${Math.floor(player.cash).toLocaleString()}</strong></span>
            <span id="cornhole-rep-pill">Street Rep: <strong>${state.streetRep.toLocaleString()}</strong></span>
            <span class="arcade-vip-tag" style="color:#4ade80">FIRST TO 11 • 3 PTS HOLE / 1 PT BOARD</span>
          </div>
          <div class="cornhole-court-frame">
            <canvas id="cornhole-canvas" class="cornhole-canvas" width="540" height="340"></canvas>
          </div>
          <div class="arcade-status-line" id="cornhole-status-line">[← / →] Aim Lane • Hold & Release [SPACE] to Toss Bag</div>
          <div class="cornhole-controls">
            <button class="btn btn-pink" id="cornhole-wager-btn">PLAY FOR $20 (WIN $65 + 45 REP)</button>
            <button class="btn" id="cornhole-free-btn">FREE PRACTICE</button>
          </div>
        </div>
      `;
    } else if (this.modalMode === 'titletown') {
      const ttKind = this.activeTitletownKind;
      const isTubing = ttKind === 'ariens_tubing';
      const isSkating = ttKind === 'titletown_skating';
      title = isTubing
        ? 'TITLETOWN — ARIENS HILL SNOW TUBING'
        : isSkating
          ? 'TITLETOWN — HY-VEE PLAZA ICE SKATING'
          : 'TITLETOWN — PLAYGROUND SPEED SLIDE';
      subtitle = isTubing
        ? `${escapeHtml(playerName)} • [← / →] Steer Lanes • [SPACE] Ramp Hop • Reach 650 Pts to Win!`
        : isSkating
          ? `${escapeHtml(playerName)} • [← / →] Carve In/Out • [SPACE] Spin in Blue Rings • Hit 600 Pts to Win!`
          : `${escapeHtml(playerName)} • [← / →] Carve Curves • [SPACE] Tuck Boost • Beat 28 MPH Record!`;
      const actionLabel = isTubing ? 'JUMP / RAMP HOP [SPACE]' : isSkating ? 'ICE SPIN [SPACE]' : 'TUCK BOOST [SPACE]';
      const passLabel = isTubing
        ? '$10 TUBING PASS (WIN $50 + 40 REP)'
        : isSkating
          ? '$10 SKATE PASS (WIN $50 + 40 REP)'
          : 'CLIMB & RIDE SLIDE (FREE — WIN $35 + 30 REP)';
      bodyHtml = `
        <div class="cornhole-shell">
          <div class="arcade-status-bar" style="border-color:rgba(74,222,128,0.45)">
            <span id="tt-cash-pill">Cash: <strong>$${Math.floor(player.cash).toLocaleString()}</strong></span>
            <span id="tt-rep-pill">Street Rep: <strong>${state.streetRep.toLocaleString()}</strong></span>
            <span class="arcade-vip-tag" style="color:#38bdf8">TITLETOWN DISTRICT • LAMBEAU</span>
          </div>
          <div class="cornhole-court-frame">
            <canvas id="titletown-canvas" class="cornhole-canvas" width="540" height="340"></canvas>
          </div>
          <div class="arcade-status-line" id="tt-status-line">Tap left/right half of screen or use [← / →] to steer • [SPACE] for special move</div>
          <div class="cornhole-controls">
            <button class="btn btn-pink" id="tt-pass-btn">${passLabel}</button>
            ${isTubing || isSkating ? '<button class="btn" id="tt-free-btn">FREE RUN (WIN $25 + 40 REP)</button>' : ''}
            <button class="btn" id="tt-action-btn" style="border-color:#38bdf8;color:#7dd3fc">${actionLabel}</button>
          </div>
        </div>
      `;
    } else if (this.modalMode === 'safe') {
      const safe = state.homeSafe;
      title = `${playerNameUpper}'S HOME SAFE VAULT`;
      subtitle = 'Protected cash & stashed weapons inside your vault cannot be confiscated when BUSTED or stolen in street fights.';
      const carriedStorable = player.unlockedWeapons.filter((w) => w !== 'fists');
      const carriedRows =
        carriedStorable.length === 0
          ? `<div class="slot-meta">Carrying bare fists only.</div>`
          : carriedStorable
              .map((wid) => {
                const spec = WEAPON_SPECS[wid];
                const ammoLabel = spec.isMelee || wid === 'pulse_pistol' ? '∞' : `${player.ammo[wid] ?? 0}`;
                return `<div class="safe-item-row">
                  <div><strong>${spec.name}</strong><div class="slot-meta">Ammo: ${ammoLabel}</div></div>
                  <button class="btn" data-shop="safe_stash_weapon_${wid}">STASH</button>
                </div>`;
              })
              .join('');

      const storedRows =
        safe.weapons.length === 0
          ? `<div class="slot-meta">Vault weapon rack is empty. Stash guns here to protect them!</div>`
          : safe.weapons
              .map((wid) => {
                const spec = WEAPON_SPECS[wid];
                const ammoLabel = spec.isMelee || wid === 'pulse_pistol' ? '∞' : `${safe.ammo[wid] ?? 0}`;
                return `<div class="safe-item-row">
                  <div><strong style="color:#34d399">${spec.name}</strong><div class="slot-meta">Stored Ammo: ${ammoLabel}</div></div>
                  <button class="btn btn-pink" data-shop="safe_take_weapon_${wid}">EQUIP</button>
                </div>`;
              })
              .join('');

      const trophies = [
        { done: (state.completedMissions.street_blitz ?? 0) > 0, label: 'Act I Street Trophy', icon: '🏁' },
        { done: (state.completedMissions.skyline_signal ?? 0) > 0, label: 'Pirate Relay Key', icon: '📡' },
        { done: (state.completedMissions.vault_circuit ?? 0) > 0, label: 'Vault Gold Bullion', icon: '🪙' },
      ];

      bodyHtml = `
        <div class="safe-summary-grid">
          <div class="stat-box"><div class="stat-label">Pocket Cash</div><div class="stat-val">$${Math.floor(player.cash).toLocaleString()}</div></div>
          <div class="stat-box"><div class="stat-label">Safe Cash (Protected)</div><div class="stat-val" style="color:#34d399">$${Math.floor(safe.cash).toLocaleString()}</div></div>
          <div class="stat-box"><div class="stat-label">Vault Weapons</div><div class="stat-val">${safe.weapons.length}</div></div>
          <div class="stat-box"><div class="stat-label">Spare Vests / Kits</div><div class="stat-val">${safe.backupArmorVests}/${HOME_SAFE_PRICES.maxVests} • ${safe.medkits}/${HOME_SAFE_PRICES.maxMedkits}</div></div>
        </div>

        <div class="modal-section-title">Cash Transfers</div>
        <div class="safe-btn-row">
          <button class="btn btn-pink" data-shop="safe_deposit_50">DEPOSIT $50</button>
          <button class="btn btn-pink" data-shop="safe_deposit_250">DEPOSIT $250</button>
          <button class="btn btn-pink" data-shop="safe_deposit_1000">DEPOSIT $1,000</button>
          <button class="btn btn-pink" data-shop="safe_deposit_all">DEPOSIT ALL</button>
          <button class="btn" data-shop="safe_withdraw_50">WITHDRAW $50</button>
          <button class="btn" data-shop="safe_withdraw_250">WITHDRAW $250</button>
          <button class="btn" data-shop="safe_withdraw_all">WITHDRAW ALL</button>
        </div>

        <div class="safe-vault-cols">
          <div>
            <div class="modal-section-title">On You (${carriedStorable.length})</div>
            ${carriedRows}
          </div>
          <div>
            <div class="modal-section-title">Stored In Safe (${safe.weapons.length})</div>
            ${storedRows}
          </div>
        </div>

        <div class="modal-section-title">Emergency Gear Locker</div>
        <div class="safe-btn-row">
          <button class="btn" data-shop="safe_buy_vest">BUY SPARE VEST — $${HOME_SAFE_PRICES.backupVest} (${safe.backupArmorVests}/${HOME_SAFE_PRICES.maxVests})</button>
          <button class="btn btn-pink" data-shop="safe_equip_vest" ${safe.backupArmorVests > 0 ? '' : 'disabled'}>EQUIP SAFE VEST</button>
          <button class="btn" data-shop="safe_buy_medkit">BUY MEDKIT — $${HOME_SAFE_PRICES.medkit} (${safe.medkits}/${HOME_SAFE_PRICES.maxMedkits})</button>
          <button class="btn btn-pink" data-shop="safe_use_medkit" ${safe.medkits > 0 ? '' : 'disabled'}>USE SAFE MEDKIT (+60 HP/EN)</button>
        </div>

        <div class="modal-section-title">Vault Keepsake Trophies</div>
        <div class="safe-trophy-strip">
          ${trophies
            .map(
              (tr) =>
                `<div class="safe-trophy-chip ${tr.done ? 'unlocked' : ''}">${tr.done ? tr.icon : '🔒'} <span>${tr.label}</span></div>`,
            )
            .join('')}
        </div>
      `;
    } else {
      title =
        this.modalMode === 'safehouse'
          ? state.cityId === 'leonida_bay'
            ? `${playerNameUpper}'S PALM HEIGHTS VILLA`
            : `${playerNameUpper}'S EAST SIDE SAFEHOUSE`
          : 'OSHKOSH GTR — PAUSE & SAVES';
      const slotRows = ['autosave', 'slot_1', 'slot_2', 'slot_3']
        .map((slotId, idx) => {
          const existing = this.cachedSlots.find((s) => s.slotId === slotId);
          const defaultLabel = idx === 0 ? 'Quick Auto-Save' : `Campaign Slot ${idx}`;
          const meta = existing
            ? `${existing.playerName || 'Player'} • $${existing.cash.toLocaleString()} • ${DISTRICT_META[existing.district]?.name ?? existing.district} • ${existing.missionsCompleted} missions • ${new Date(existing.updatedAt).toLocaleString()}`
            : `Empty slot — click Save to store ${playerName}'s progress`;
          return `
            <div class="save-slot-row">
              <div>
                <strong>${existing ? existing.slotName : defaultLabel}</strong>
                <div class="slot-meta">${meta}</div>
              </div>
              <div class="slot-actions">
                <button class="btn" data-save-slot="${slotId}" data-slot-name="${defaultLabel}">SAVE</button>
                ${existing ? `<button class="btn btn-pink" data-load-slot="${slotId}">LOAD</button>` : ''}
                ${existing ? `<button class="btn btn-danger" data-del-slot="${slotId}">✕</button>` : ''}
              </div>
            </div>
          `;
        })
        .join('');

      const garageSlotsHtml = [0, 1, 2]
        .map((slotIdx) => {
          const saved = state.personalGarage.find((g) => g.slotIndex === slotIdx);
          if (saved) {
            const vName = VEHICLE_SPECS[saved.kind]?.name ?? saved.kind;
            return `
              <div class="save-slot-row">
                <div style="display:flex;align-items:center;gap:10px">
                  <span class="paint-dot" style="background:${saved.color};width:14px;height:14px"></span>
                  <div>
                    <strong>Bay ${slotIdx + 1}: ${vName}</strong>
                    <div class="slot-meta">Stored permanently in your save • Mint condition &amp; full nitro</div>
                  </div>
                </div>
                <div class="slot-actions">
                  <button class="btn btn-pink" data-shop="garage_summon_${slotIdx}">SUMMON</button>
                  <button class="btn" data-shop="garage_store_${slotIdx}">REPLACE</button>
                  <button class="btn btn-danger" data-shop="garage_clear_${slotIdx}">✕</button>
                </div>
              </div>
            `;
          }
          return `
            <div class="save-slot-row">
              <div>
                <strong>Bay ${slotIdx + 1}: Empty</strong>
                <div class="slot-meta">Park a ride outside your Safehouse and store it permanently!</div>
              </div>
              <div class="slot-actions">
                <button class="btn" data-shop="garage_store_${slotIdx}">STORE NEARBY CAR</button>
              </div>
            </div>
          `;
        })
        .join('');

      const dailyEmpireRate = state.ownedProperties.reduce(
        (sum, id) => sum + (PROPERTY_SPECS[id]?.dailyIncome ?? 0),
        0,
      );
      const pendingCash = Math.floor(state.pendingPropertyIncome);
      const propertiesHtml = PROPERTY_ORDER.map((pid) => {
        const prop = PROPERTY_SPECS[pid];
        const owned = state.ownedProperties.includes(pid);
        const distName = DISTRICT_META[prop.district]?.name ?? prop.district;
        return `
          <div class="empire-row ${owned ? 'owned' : ''}">
            <div>
              <div class="empire-name">${owned ? '♛ ' : ''}${prop.name} <span class="empire-dist">${distName}</span></div>
              <div class="slot-meta">$${prop.dailyIncome}/day • ${prop.perk}</div>
            </div>
            <div class="slot-actions">
              ${
                owned
                  ? `<button class="btn btn-pink" data-shop="fast_travel_${pid}">FAST TRAVEL</button>`
                  : `<button class="btn" data-shop="buy_prop_${pid}">BUY — $${prop.cost.toLocaleString()}</button>`
              }
            </div>
          </div>
        `;
      }).join('');

      bodyHtml = `
        ${
          this.modalMode === 'safehouse'
            ? `<div style="margin-bottom:10px;display:flex;gap:8px;flex-wrap:wrap">
                 <button class="btn btn-pink" id="modal-open-safe">🔐 Home Safe Vault ($${Math.floor(state.homeSafe.cash).toLocaleString()})</button>
                 <button class="btn btn-pink" id="modal-customize-look">Customize Look (Wardrobe)</button>
                 <button class="btn" data-shop="heal">Full Heal & Energy ($${SHOP_PRICES.healFull})</button>
                 <button class="btn" data-shop="rest_6h">Rest 6 Hours (Skip Day/Night)</button>
                 <button class="btn" data-shop="armor">Equip Fresh Armor ($${SHOP_PRICES.refillArmor})</button>
               </div>
               <div class="modal-section-title">Personal Garage (${state.personalGarage.length}/3 Stored Rides)</div>
               ${garageSlotsHtml}`
            : ''
        }

        <div class="modal-section-title">${state.cityId === 'leonida_bay' ? 'San Bohr City' : 'Oshkosh'} Real Estate &amp; Empire (${state.ownedProperties.length}/${PROPERTY_ORDER.length} Owned • $${dailyEmpireRate.toLocaleString()}/day)</div>
        <div class="empire-income-bar">
          <span>Passive Income Ready: <strong style="color:#4ade80">$${pendingCash.toLocaleString()}</strong></span>
          <button class="btn ${pendingCash > 0 ? 'btn-pink' : ''}" data-shop="collect_income" ${pendingCash > 0 ? '' : 'disabled'}>COLLECT $${pendingCash.toLocaleString()}</button>
        </div>
        <div class="empire-list">${propertiesHtml}</div>

        <div class="modal-section-title">Saved Games</div>
        ${slotRows}
        <div class="save-backup-bar">
          <span class="slot-meta">Saves are stored privately in this browser. Export a backup anytime.</span>
          <div class="slot-actions">
            <button class="btn" id="modal-export-save">⬇ EXPORT SAVE (.JSON)</button>
            <button class="btn btn-pink" id="modal-import-save">⬆ IMPORT SAVE (.JSON)</button>
            <input type="file" id="modal-import-save-input" accept="application/json,.json" style="display:none" />
          </div>
        </div>

        <div class="modal-section-title">Graphics &amp; Realism</div>
        <div style="margin-bottom:12px;padding:10px 12px;border-radius:8px;background:rgba(15,23,42,0.7);border:1px solid rgba(148,163,184,0.22)">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <div>
              <div style="font-size:12px;font-weight:800;color:#f8fafc">Visual Quality Preset (${GRAPHICS_PRESETS[this.graphicsPreset].label})</div>
              <div style="font-size:11px;color:#94a3b8">${GRAPHICS_PRESETS[this.graphicsPreset].summary}. Press [G] anytime to cycle.</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${GRAPHICS_PRESET_ORDER.map((pid) => {
                const p = GRAPHICS_PRESETS[pid];
                const active = pid === this.graphicsPreset;
                return `<button class="btn ${active ? 'btn-pink' : ''}" data-graphics-preset="${pid}" title="${p.summary}">${p.shortTag}</button>`;
              }).join('')}
            </div>
          </div>
        </div>

        <div class="modal-section-title">Driving Options</div>
        <div style="margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border-radius:8px;background:rgba(15,23,42,0.7);border:1px solid rgba(148,163,184,0.22)">
          <div>
            <div style="font-size:12px;font-weight:800;color:#f8fafc">Lane Assist (Auto-Centering)</div>
            <div style="font-size:11px;color:#94a3b8">Gently keeps your car centered in its lane when driving straight. Press [L] anytime.</div>
          </div>
          <button class="btn ${state.drivingAssistEnabled ? 'btn-pink' : ''}" data-toggle-lane-assist>${state.drivingAssistEnabled ? 'ON' : 'OFF'}</button>
        </div>

        <div class="modal-section-title">${playerName} Career Stats</div>
        <div class="stats-grid">
          <div class="stat-box"><div class="stat-label">Missions</div><div class="stat-val">${stats.missionsCompleted}</div></div>
          <div class="stat-box"><div class="stat-label">Total Earned</div><div class="stat-val">$${Math.floor(stats.totalCashEarned).toLocaleString()}</div></div>
          <div class="stat-box"><div class="stat-label">Targets Cleared</div><div class="stat-val">${stats.dronesNeutralized}</div></div>
          <div class="stat-box"><div class="stat-label">Max Wanted</div><div class="stat-val">${stats.maxWantedReached} ★</div></div>
          <div class="stat-box"><div class="stat-label">Distance</div><div class="stat-val">${Math.round(stats.distanceDriven)} m</div></div>
          <div class="stat-box"><div class="stat-label">Play Time</div><div class="stat-val">${Math.floor(stats.playTimeSec / 60)}m ${Math.floor(stats.playTimeSec % 60)}s</div></div>
        </div>

        <div style="margin-top:16px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn" id="modal-return-title">Title Screen</button>
            <button class="btn btn-danger" id="modal-new-game">New Campaign</button>
          </div>
          <button class="btn btn-pink" id="modal-resume-bottom">Resume City [ESC]</button>
        </div>
      `;
    }

    this.modalHostEl.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-panel">
          <div class="modal-header">
            <div>
              <div class="modal-title">${title}</div>
              <div class="modal-subtitle">${subtitle}</div>
            </div>
            <button class="btn" id="modal-close-btn">RESUME</button>
          </div>
          ${bodyHtml}
          ${this.modalFeedback ? `<div class="modal-feedback">${this.modalFeedback}</div>` : ''}
        </div>
      </div>
    `;

    this.bindModalEvents(state);
    if (this.modalMode === 'map' && this.cityRef) {
      this.drawFullCityMap(state, this.cityRef);
    }
  }

  private drawFullCityMap(state: WorldState, city: CityMap): void {
    const canvas = this.modalHostEl.querySelector('#full-city-map-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const sx = w / city.width;
    const sy = h / city.height;

    // 1. Rich GTA-style stylized landmass & waterways
    ctx.fillStyle = city.hasOceanBeach ? '#151c28' : '#060a14';
    ctx.fillRect(0, 0, w, h);

    if (city.hasOceanBeach) {
      // Lush suburban greenbelt & Palm Heights residential lawn tint
      ctx.fillStyle = '#1b3629';
      ctx.fillRect(0, 0, city.beachStartX * sx, 510 * sy);
      ctx.fillRect(0, 0, 510 * sx, h);
      ctx.fillRect(0, 5000 * sy, city.beachStartX * sx, (city.height - 5000) * sy);
      ctx.fillStyle = '#1e3c2d';
      ctx.fillRect(360 * sx, 360 * sy, 1600 * sx, 2600 * sy);

      // Subtle neighborhood zone tints for clear visual orientation
      ctx.fillStyle = 'rgba(14, 165, 233, 0.08)'; // Downtown
      ctx.fillRect(1920 * sx, 520 * sy, 1860 * sx, 3460 * sy);
      ctx.fillStyle = 'rgba(168, 85, 247, 0.08)'; // Marina
      ctx.fillRect(2450 * sx, 3980 * sy, 3820 * sx, 1020 * sy);
      ctx.fillStyle = 'rgba(244, 114, 182, 0.08)'; // Ocean Strip
      ctx.fillRect(5540 * sx, 520 * sy, 740 * sx, 3460 * sy);

      // Warm timber coastal boardwalk strip + Golden sandy beach + turquoise Atlantic Ocean!
      ctx.fillStyle = '#b47b44';
      ctx.fillRect(
        city.boardwalkStartX * sx,
        320 * sy,
        Math.max(2, (city.beachStartX - city.boardwalkStartX) * sx),
        4880 * sy,
      );

      const beachGrad = ctx.createLinearGradient(city.beachStartX * sx, 0, city.waterStartX * sx, 0);
      beachGrad.addColorStop(0, '#c29b6b');
      beachGrad.addColorStop(1, '#dfc092');
      ctx.fillStyle = beachGrad;
      ctx.fillRect(city.beachStartX * sx, 0, (city.waterStartX - city.beachStartX) * sx, h);

      const oceanGrad = ctx.createLinearGradient(city.waterStartX * sx, 0, w, 0);
      oceanGrad.addColorStop(0, '#0e7490');
      oceanGrad.addColorStop(0.35, '#0c4a6e');
      oceanGrad.addColorStop(1, '#082f49');
      ctx.fillStyle = oceanGrad;
      ctx.fillRect(city.waterStartX * sx, 0, (city.width - city.waterStartX) * sx, h);

      ctx.strokeStyle = 'rgba(224, 242, 254, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(city.waterStartX * sx, 0);
      ctx.lineTo(city.waterStartX * sx, h);
      ctx.stroke();
    } else if (city.cityId === 'lambeau_north') {
      // Dedicated modular Lambeau Field, Titletown District, Tailgate Lot & Perimeter Neighborhood Map
      const E = LAMBEAU_ENCLAVE;
      const T = TITLETOWN_ZONE;

      ctx.fillStyle = '#0f1f16';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(E.minX * sx, E.minY * sy, (E.maxX - E.minX) * sx, (E.maxY - E.minY) * sy);

      // Titletown District campus west of Ridge Road
      ctx.fillStyle = '#183b29';
      ctx.fillRect(T.minX * sx, T.minY * sy, (T.maxX - T.minX) * sx, (T.maxY - T.minY) * sy);
      // Titletown Football Field
      ctx.fillStyle = '#22743b';
      ctx.fillRect(
        T.footballFieldRect.x * sx,
        T.footballFieldRect.y * sy,
        T.footballFieldRect.w * sx,
        T.footballFieldRect.h * sy,
      );
      // Play 60 Playground
      ctx.fillStyle = '#3b8c60';
      ctx.fillRect(
        T.playgroundRect.x * sx,
        T.playgroundRect.y * sy,
        T.playgroundRect.w * sx,
        T.playgroundRect.h * sy,
      );
      // Ariens Hill Snow Slope
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(
        T.ariensHillRect.x * sx,
        T.ariensHillRect.y * sy,
        T.ariensHillRect.w * sx,
        T.ariensHillRect.h * sy,
      );
      // Hy-Vee Plaza Ice Rink
      ctx.fillStyle = '#bae6fd';
      ctx.beginPath();
      ctx.ellipse(
        (T.iceRinkRect.x + T.iceRinkRect.w * 0.5) * sx,
        (T.iceRinkRect.y + T.iceRinkRect.h * 0.5) * sy,
        T.iceRinkRadius * sx,
        T.iceRinkRadius * sy,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      // Lodge Kohler, Hinterland, Admissions Pavilion & TitletownHomes
      ctx.fillStyle = '#64748b';
      for (const rect of [T.townhomesRect, T.lodgeKohlerRect, T.hinterlandRect, T.admissionsRect]) {
        ctx.fillRect(rect.x * sx, rect.y * sy, rect.w * sx, rect.h * sy);
      }

      // Perimeter Green & Gold Game-Day Houses
      for (const hm of LAMBEAU_NEIGHBORHOOD_HOMES) {
        ctx.fillStyle = hm.seed % 2 === 0 ? '#16a34a' : '#eab308';
        ctx.fillRect(
          (hm.x - hm.w * 0.44) * sx,
          (hm.y - hm.h * 0.44) * sy,
          hm.w * 0.88 * sx,
          hm.h * 0.88 * sy,
        );
      }

      // Lambeau Field Bowl & Gold Rim
      ctx.fillStyle = '#14532d';
      ctx.fillRect(
        E.stadiumRect.x * sx,
        E.stadiumRect.y * sy,
        E.stadiumRect.w * sx,
        E.stadiumRect.h * sy,
      );
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(
        E.stadiumRect.x * sx,
        E.stadiumRect.y * sy,
        E.stadiumRect.w * sx,
        E.stadiumRect.h * sy,
      );

      // Giant Cheddar Wedge Symbol on Stadium South Rim
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo((E.gateX - 135) * sx, (E.stadiumRect.y + E.stadiumRect.h - 20) * sy);
      ctx.lineTo((E.gateX + 135) * sx, (E.stadiumRect.y + E.stadiumRect.h - 20) * sy);
      ctx.lineTo(E.gateX * sx, (E.stadiumRect.y + E.stadiumRect.h - 150) * sy);
      ctx.closePath();
      ctx.fill();

      // Perimeter Stadium Fence with South, West & East Gate openings
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(E.minX * sx, E.minY * sy, (E.maxX - E.minX) * sx, (E.maxY - E.minY) * sy);
      ctx.setLineDash([]);

      // RV Row & Tailgate Bus Row footprints
      for (const slot of LAMBEAU_RV_SLOTS) {
        ctx.fillStyle = slot.kind === 'bus' ? '#15803d' : '#e2e8f0';
        ctx.fillRect(
          (slot.x - slot.w * 0.5) * sx,
          (slot.y - slot.h * 0.5) * sy,
          slot.w * sx,
          slot.h * sy,
        );
      }
    } else {
      // Crisp 9200 × 7000 Oshkosh Landmass + North Jackson Portal Approach
      ctx.fillStyle = '#17231e';
      ctx.fillRect(480 * sx, 1000 * sy, 7440 * sx, 5600 * sy);
      ctx.fillRect(3960 * sx, 660 * sy, 320 * sx, 380 * sy);

      // Main-city district tints at clean 9200 × 7000 coordinates
      ctx.fillStyle = 'rgba(250, 204, 21, 0.07)'; // EAA Airfield Grounds (distinct far-west)
      ctx.fillRect(480 * sx, 3840 * sy, 1880 * sx, 1520 * sy);
      ctx.fillStyle = '#1e293b'; // EAA Runway Strip
      ctx.fillRect(1050 * sx, 4010 * sy, 220 * sx, 1140 * sy);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.06)'; // Central North-Bank Campus
      ctx.fillRect(3260 * sx, 2520 * sy, 1300 * sx, 1020 * sy);
      ctx.fillRect(3260 * sx, 1860 * sy, 860 * sx, 660 * sy);
      const quad = FOX_VALLEY_CAMPUS.quad;
      ctx.fillStyle = '#1f5c3a'; // Fox Valley Campus quad
      ctx.fillRect(quad.x * sx, quad.y * sy, quad.w * sx, quad.h * sy);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.07)'; // Athens
      ctx.fillRect(4140 * sx, 1860 * sy, 1320 * sx, 660 * sy);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.08)'; // Downtown Main St
      ctx.fillRect(4920 * sx, 2520 * sy, 940 * sx, 1460 * sy);
      ctx.fillStyle = 'rgba(251, 146, 60, 0.08)'; // Brooklyn
      ctx.fillRect(4140 * sx, 4220 * sy, 2040 * sx, 1120 * sy);
      // Full-shoreline Menominee Park corridor (Murdock -> Fox River Mouth)
      ctx.fillStyle = '#1f5c3a';
      ctx.fillRect(7340 * sx, 1140 * sy, 580 * sx, 3640 * sy);
    }

    // Freshwater lakes (Lake Butte des Morts, Lake Winnebago, Menominee Lagoon)
    for (const lake of city.lakes) {
      ctx.fillStyle = '#0c4a6e';
      if (lake.shape === 'rect') {
        ctx.fillRect(lake.x * sx, lake.y * sy, lake.w * sx, lake.h * sy);
      } else {
        ctx.beginPath();
        ctx.ellipse(lake.x * sx, lake.y * sy, lake.w * 0.5 * sx, lake.h * 0.5 * sy, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // City Parks & Ponds
    for (const pk of city.extraParks.length > 0 ? [city.park, ...city.extraParks] : [city.park]) {
      if (pk.radiusX <= 0 || pk.radiusY <= 0) continue;
      ctx.fillStyle = '#1f5c3a';
      ctx.beginPath();
      ctx.ellipse(pk.x * sx, pk.y * sy, pk.radiusX * sx, pk.radiusY * sy, 0, 0, Math.PI * 2);
      ctx.fill();
      if (pk.pondRadius > 0) {
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.arc(pk.pondX * sx, pk.pondY * sy, pk.pondRadius * sx, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Winding River (Cypress River in Bohr Bay / Fox River in Oshkosh) with glowing bank edge
    if (city.riverPoints.length >= 2) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = (city.riverHalfWidth * 2 + 16) * sx;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      city.riverPoints.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x * sx, pt.y * sy);
        else ctx.lineTo(pt.x * sx, pt.y * sy);
      });
      ctx.stroke();

      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = city.riverHalfWidth * 2 * sx;
      ctx.beginPath();
      city.riverPoints.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x * sx, pt.y * sy);
        else ctx.lineTo(pt.x * sx, pt.y * sy);
      });
      ctx.stroke();
    }

    // 2. Render actual city building footprints so every block looks dense & authentic!
    for (const b of city.buildings) {
      if (b.label === 'SAFEHOUSE' || b.label === 'JON JON HOME' || b.label === 'EAST SIDE SAFEHOUSE') {
        ctx.fillStyle = '#00f0ff';
      } else if (b.id === 'osh_athens_condo') {
        ctx.fillStyle = '#fde68a';
      } else if (
        b.district === 'palm_heights' ||
        b.district === 'east_lakefront' ||
        b.district === 'west_suburbs' ||
        b.district === 'south_park'
      ) {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.36)';
      } else if (
        b.district === 'downtown_neon' ||
        b.district === 'downtown_oshkosh' ||
        b.district === 'brooklyn' ||
        b.district === 'athens'
      ) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.36)';
      } else {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
      }
      ctx.fillRect(b.x * sx, b.y * sy, Math.max(2, b.w * sx), Math.max(2, b.h * sy));
    }

    // 3. Two-tier Road Network (crisp dark borders + warm asphalt fill + golden Street Market)
    for (const seg of city.segments) {
      const a = city.getIntersection(seg.fromId);
      const b = city.getIntersection(seg.toId);
      if (!a || !b) continue;
      const rw = Math.max(3, seg.width * sx);

      ctx.strokeStyle = '#0b101b';
      ctx.lineWidth = rw + 2;
      ctx.beginPath();
      ctx.moveTo(a.x * sx, a.y * sy);
      ctx.lineTo(b.x * sx, b.y * sy);
      ctx.stroke();

      ctx.strokeStyle = seg.isClosedMarket
        ? '#f59e0b'
        : seg.isBridge
          ? '#64748b'
          : seg.width >= 150
            ? '#475569'
            : '#334155';
      ctx.lineWidth = rw;
      ctx.beginPath();
      ctx.moveTo(a.x * sx, a.y * sy);
      ctx.lineTo(b.x * sx, b.y * sy);
      ctx.stroke();
    }

    if (city.hasPier) {
      ctx.fillStyle = '#a16207';
      ctx.fillRect(
        city.pier.x * sx,
        (city.pier.y - city.pier.width / 2) * sy,
        city.pier.length * sx,
        city.pier.width * sy,
      );
    } else if (city.cityId === 'oshkosh') {
      ctx.fillStyle = '#a16207'; // Oshkosh Marina Pier & Slips at SE Fox River Mouth
      ctx.fillRect(7390 * sx, 4800 * sy, 460 * sx, 40 * sy);
      if (state.drawbridge && state.drawbridge.phase !== 'closed') {
        const db = city.bridges.find((b) => b.id === state.drawbridge?.bridgeId);
        if (db) {
          ctx.fillStyle = '#ef4444';
          ctx.fillRect((db.x - 95) * sx, (db.y - 45) * sy, 190 * sx, 90 * sy);
          ctx.font = '900 9px "Segoe UI", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fef08a';
          ctx.fillText('BRIDGE UP', db.x * sx, (db.y - 68) * sy);
        }
      }
    }

    if (city.hasFountain) {
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(city.fountain.x * sx, city.fountain.y * sy, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Clean, non-overlapping District Watermarks (positioned cleanly away from every map pin!)
    ctx.font = '800 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const districtWatermarks: Array<[string, number, number, string]> = city.hasOceanBeach
      ? [
          ['PALM HEIGHTS', 1180, 760, '#fbbf24'],
          ['DOWNTOWN', 2860, 1580, '#38bdf8'],
          ['CENTRAL PARK', city.park.x, city.park.y - 245, '#4ade80'],
          ['MIDTOWN', 4260, 3440, '#34d399'],
          ['OCEAN STRIP', 5900, 2240, '#f472b6'],
          ['BOHR BAY', 7250, 3100, '#38bdf8'],
          ['MARINA BAY', 4560, 4660, '#c084fc'],
          ['WEST PARKWAY', 1540, 4760, '#60a5fa'],
        ]
      : city.cityId === 'lambeau_north'
        ? [
            ['LAMBEAU FIELD', LAMBEAU_ENCLAVE.gateX, LAMBEAU_ENCLAVE.stadiumRect.y + 410, '#facc15'],
            ['TAILGATE LOT', LAMBEAU_ENCLAVE.gateX, 2760, '#4ade80'],
            ['TITLETOWN FIELD', 2320, 1575, '#4ade80'],
            ['PLAY 60 & SLIDE', 2300, 2120, '#facc15'],
            ['ARIENS HILL', 2100, 2760, '#e2e8f0'],
            ['HY-VEE ICE RINK', 2680, 2820, '#38bdf8'],
            ['LOMBARDI AVE HOMES', 4500, 740, '#4ade80'],
            ['OSHKOSH SOUTH ▼', LAMBEAU_APPROACH.centerX, 5360, '#f59e0b'],
          ]
        : [
            ['LAMBEAU STADIUM ▲', 4120, 560, '#4ade80'],
            ['LAKE BUTTE DES MORTS', 1560, 1270, '#38bdf8'],
            ['WEST SIDE', 1520, 2600, '#fb923c'],
            ['EAA GROUNDS', 1520, 4680, '#facc15'],
            ['FOX RIVER & CAMPUS', 3700, 2290, '#facc15'],
            ['ATHENS', 4760, 1980, '#38bdf8'],
            ['DOWNTOWN MAIN ST', 5400, 3240, '#f59e0b'],
            ['BROOKLYN', 5020, 4880, '#fb923c'],
            ['EAST LAKEFRONT', 6560, 1700, '#38bdf8'],
            ["DEB'S SPARE TIME", 6030, 2110, '#fbbf24'],
            ['MENOMINEE PARK', 7630, 2960, '#4ade80'],
            ['MARINA', 7620, 4740, '#fbbf24'],
            ['SOUTH PARK', 3680, 5720, '#a3e635'],
            ['SOUTH RETAIL AVE', 4000, 6340, '#94a3b8'],
            ['LAKE WINNEBAGO', 8560, 3500, '#38bdf8'],
          ];
    for (const [text, lx, ly, col] of districtWatermarks) {
      const px = lx * sx;
      const py = ly * sy;
      ctx.fillStyle = 'rgba(8, 12, 24, 0.78)';
      const tw = ctx.measureText(text).width + 10;
      ctx.fillRect(px - tw / 2, py - 7, tw, 14);
      ctx.fillStyle = col;
      ctx.fillText(text, px, py);
    }

    // 5. Crisp GTA-Style Map Pin Badges (★ Home, P Police, $ Shops, M Jobs)
    const drawPin = (wx: number, wy: number, glyph: string, bg: string, fg = '#08101c'): void => {
      const px = wx * sx;
      const py = wy * sy;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(px, py, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = fg;
      ctx.font = '900 10px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(glyph, px, py + 0.5);
    };

    const drawnStationPins = new Set<string>();
    for (const poi of city.pois) {
      if (poi.kind === 'safehouse') drawPin(poi.x, poi.y, '★', '#00f0ff');
      else if (poi.kind === 'armory') {
        drawPin(poi.x, poi.y, 'G', '#ef4444', '#ffffff');
      } else if (poi.kind === 'garage' || poi.id === 'poi_grocery') {
        drawPin(poi.x, poi.y, '$', '#34d399');
      } else if (poi.kind === 'gas_station') {
        drawPin(poi.x, poi.y, 'F', '#f97316', '#ffffff');
      } else if (poi.kind === 'diner_door') {
        const key = poi.stationId ?? poi.id;
        if (!drawnStationPins.has(key)) {
          drawnStationPins.add(key);
          drawPin(poi.x, poi.y, 'D', '#14b8a6', '#ffffff');
        }
      } else if (poi.kind === 'boutique_door') {
        const key = poi.stationId ?? poi.id;
        if (!drawnStationPins.has(key)) {
          drawnStationPins.add(key);
          drawPin(poi.x, poi.y, 'B', '#c084fc', '#08101c');
        }
      } else if (poi.kind === 'arcade_door') {
        const key = poi.stationId ?? poi.id;
        if (!drawnStationPins.has(key)) {
          drawnStationPins.add(key);
          drawPin(poi.x, poi.y, 'A', '#ff3ea5', '#ffffff');
        }
      } else if (poi.kind === 'parking_garage_door') {
        const key = poi.stationId ?? poi.id;
        if (!drawnStationPins.has(key)) {
          drawnStationPins.add(key);
          drawPin(poi.x, poi.y, 'P', '#38bdf8', '#08101c');
        }
      } else if (poi.kind === 'bullseye_door') {
        drawPin(poi.x, poi.y, '◎', '#dc2626', '#ffffff');
      } else if (poi.kind === 'debs_door') {
        drawPin(poi.x, poi.y, '🍺', '#f59e0b', '#08101c');
      } else if (poi.kind === 'lecture_hall_door') {
        drawPin(poi.x, poi.y, '🎓', '#facc15', '#111111');
      } else if (poi.id === 'osh_poi_marina_bait') {
        drawPin(poi.x, poi.y, '⚓', '#38bdf8', '#08101c');
      } else if (poi.kind === 'pizza_job') {
        drawPin(poi.x, poi.y, '🍕', '#f97316', '#08101c');
      } else if (poi.kind === 'mission_giver') {
        drawPin(poi.x, poi.y, 'M', '#facc15');
      } else if (poi.kind === 'tailgate_grill') {
        drawPin(poi.x, poi.y, '🌭', '#fb923c', '#08101c');
      } else if (poi.kind === 'cornhole_court') {
        drawPin(poi.x, poi.y, '🎯', '#22c55e', '#08101c');
      } else if (poi.kind === 'ariens_tubing') {
        drawPin(poi.x, poi.y, '🛷', '#38bdf8', '#08101c');
      } else if (poi.kind === 'titletown_skating') {
        drawPin(poi.x, poi.y, '⛸️', '#93c5fd', '#08101c');
      } else if (poi.kind === 'titletown_slide') {
        drawPin(poi.x, poi.y, '🛝', '#4ade80', '#08101c');
      } else if (poi.kind === 'highway_gate') {
        if (poi.id === 'osh_poi_lambeau_north') drawPin(poi.x, poi.y, '🏈', '#22c55e', '#08101c');
        else if (poi.id === 'lam_poi_oshkosh_south') drawPin(poi.x, poi.y, 'OS', '#f59e0b', '#08101c');
        else drawPin(poi.x, poi.y, '41', '#f59e0b', '#08101c');
      }
    }
    if (city.hasStreetMarket) {
      drawPin(5140, 2040, 'S', '#facc15');
    }
    if (city.cityId !== 'lambeau_north') {
      drawPin(
        city.policeHqSpawn.x,
        city.cityId === 'oshkosh' ? city.policeHqSpawn.y : city.policeHqSpawn.y - 420,
        'P',
        '#3b82f6',
        '#ffffff',
      );
    }

    // Owned Empire Properties (gold crown badges!)
    for (const pid of state.ownedProperties) {
      const prop = PROPERTY_SPECS[pid];
      if (prop && (prop.cityId ?? 'leonida_bay') === city.cityId) {
        drawPin(prop.x, prop.y, '♛', '#fbbf24', '#08101c');
      }
    }

    // Active 60s Campus Pizza Delivery route line & pulsing orange drop-off pin
    if (state.pizzaJob && state.interior === 'none') {
      const dx = state.pizzaJob.targetX * sx;
      const dy = state.pizzaJob.targetY * sy;
      const px = state.player.x * sx;
      const py = state.player.y * sy;
      ctx.save();
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.9)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(dx, dy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(249, 115, 22, 0.3)';
      ctx.beginPath();
      ctx.arc(dx, dy, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(dx, dy, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#08101c';
      ctx.font = '900 10px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🍕', dx, dy + 0.5);
      ctx.restore();
    }

    // 5.5 Custom Click-to-Drop GPS Waypoint Route Line & Glowing Violet Pin!
    if (state.gpsWaypoint) {
      const gx = state.gpsWaypoint.x * sx;
      const gy = state.gpsWaypoint.y * sy;
      const px =
        (state.interior === 'jon_jon_house'
          ? city.safehousePorch.x
          : state.activeInteriorShop
            ? state.activeInteriorShop.exitX
            : state.player.x) * sx;
      const py =
        (state.interior === 'jon_jon_house'
          ? city.safehousePorch.y
          : state.activeInteriorShop
            ? state.activeInteriorShop.exitY
            : state.player.y) * sy;

      ctx.save();
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.9)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(gx, gy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer glow halo
      ctx.fillStyle = 'rgba(192, 132, 252, 0.28)';
      ctx.beginPath();
      ctx.arc(gx, gy, 18, 0, Math.PI * 2);
      ctx.fill();

      // Target ring + pin center
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.arc(gx, gy, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#08101c';
      ctx.font = '900 10px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('◎', gx, gy + 0.5);

      // Floating GPS tag
      const gTagY = gy > 28 ? gy - 19 : gy + 20;
      const labelTxt = (state.gpsWaypoint.label || 'GPS').slice(0, 18).toUpperCase();
      ctx.font = '900 9px "Segoe UI", system-ui, sans-serif';
      const tw = ctx.measureText(labelTxt).width + 12;
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.roundRect(gx - tw / 2, gTagY - 7.5, tw, 15, 4);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(labelTxt, gx, gTagY + 0.5);
      ctx.restore();
    }

    // 6. UNMISTAKABLE Player Live Location Beacon (uses street coords when inside House or any Shop!)
    const jx =
      (state.interior === 'jon_jon_house'
        ? city.safehousePorch.x
        : state.activeInteriorShop
          ? state.activeInteriorShop.exitX
          : state.player.x) * sx;
    const jy =
      (state.interior === 'jon_jon_house'
        ? city.safehousePorch.y
        : state.activeInteriorShop
          ? state.activeInteriorShop.exitY
          : state.player.y) * sy;

    // Outer high-contrast radar ring
    ctx.save();
    ctx.fillStyle = 'rgba(255, 46, 147, 0.28)';
    ctx.beginPath();
    ctx.arc(jx, jy, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff2e93';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(jx, jy, 13, 0, Math.PI * 2);
    ctx.stroke();

    // Directional arrow inside ring
    ctx.translate(jx, jy);
    ctx.rotate(state.player.angle);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#08101c';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-7, -7);
    ctx.lineTo(-3.5, 0);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Bold floating "YOU" callout pill right above the beacon so you never hunt for yourself!
    const tagY = jy > 30 ? jy - 24 : jy + 24;
    ctx.fillStyle = '#ff2e93';
    ctx.beginPath();
    ctx.roundRect(jx - 19, tagY - 8, 38, 16, 4);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 9.5px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('YOU', jx, tagY + 0.5);
  }

  private bindModalEvents(state: WorldState): void {
    const close = () => this.actions.onTogglePause();
    // Resume / close buttons use bindTap so a touch always lands, even inside a scrolling panel.
    this.modalHostEl.querySelectorAll('#modal-close-btn, #modal-resume-bottom, [data-modal-resume]').forEach((el) => {
      bindTap(el, close);
    });
    this.modalHostEl.querySelector('#modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) close();
    });

    this.modalHostEl.querySelectorAll<HTMLButtonElement>('[data-shop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.actions.onShopAction(btn.dataset.shop!);
        this.modalFeedback = res.message;
        this.renderModal(state);
      });
    });

    this.modalHostEl.querySelectorAll<HTMLButtonElement>('[data-debs-fish]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fish = btn.dataset.debsFish;
        if (fish === 'whitefish' || fish === 'perch' || fish === 'cod') {
          this.debsSelectedFish = fish;
          this.modalFeedback = '';
          this.renderModal(state);
        }
      });
    });

    this.modalHostEl.querySelector('#debs-back-fish')?.addEventListener('click', () => {
      this.debsSelectedFish = null;
      this.modalFeedback = '';
      this.renderModal(state);
    });

    this.modalHostEl.querySelectorAll<HTMLButtonElement>('[data-debs-final]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.actions.onShopAction(btn.dataset.debsFinal!);
        if (res.ok) {
          this.debsSelectedFish = null;
          this.modalFeedback = '';
          close();
        } else {
          this.modalFeedback = res.message;
          this.renderModal(state);
        }
      });
    });

    this.modalHostEl.querySelectorAll<HTMLButtonElement>('[data-save-slot]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const slotId = btn.dataset.saveSlot!;
        const slotName = btn.dataset.slotName!;
        await this.actions.onSaveSlot(slotId, slotName);
        this.cachedSlots = await this.actions.onRefreshSlots();
        this.modalFeedback = `Saved ${state.player.name || 'Player'}'s progress to ${slotName}!`;
        this.renderModal(state);
      });
    });

    this.modalHostEl.querySelectorAll<HTMLButtonElement>('[data-load-slot]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await this.actions.onLoadSlot(btn.dataset.loadSlot!);
        this.actions.onTogglePause();
      });
    });

    this.modalHostEl.querySelectorAll<HTMLButtonElement>('[data-del-slot]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await this.actions.onDeleteSlot(btn.dataset.delSlot!);
        this.cachedSlots = await this.actions.onRefreshSlots();
        this.modalFeedback = 'Deleted save slot.';
        this.renderModal(state);
      });
    });

    this.modalHostEl.querySelector('#modal-export-save')?.addEventListener('click', () => {
      this.actions.onExportSave();
      this.modalFeedback = 'Downloaded JSON save backup!';
      this.renderModal(state);
    });

    const importSaveInput = this.modalHostEl.querySelector<HTMLInputElement>('#modal-import-save-input');
    this.modalHostEl.querySelector('#modal-import-save')?.addEventListener('click', () => {
      importSaveInput?.click();
    });
    importSaveInput?.addEventListener('change', async () => {
      const file = importSaveInput.files?.[0];
      if (!file) return;
      const text = await file.text();
      const res = await this.actions.onImportSave(text);
      this.cachedSlots = await this.actions.onRefreshSlots();
      if (res.ok) {
        this.actions.onTogglePause();
      } else {
        this.modalFeedback = res.message;
        this.renderModal(state);
      }
    });

    this.modalHostEl.querySelector('#modal-customize-look')?.addEventListener('click', () => {
      this.closeModal();
      this.actions.onOpenAvatarCreator();
    });

    this.modalHostEl.querySelector('#modal-return-title')?.addEventListener('click', () => {
      this.closeModal();
      this.actions.onReturnToTitle();
    });

    this.modalHostEl.querySelector('#modal-new-game')?.addEventListener('click', () => {
      this.closeModal();
      this.actions.onNewGame();
    });

    this.modalHostEl.querySelector('#map-clear-gps')?.addEventListener('click', () => {
      this.actions.onClearGpsWaypoint();
      this.renderModal(state);
    });

    const mapCanvas = this.modalHostEl.querySelector<HTMLCanvasElement>('#full-city-map-canvas');
    if (mapCanvas && this.cityRef) {
      const city = this.cityRef;
      mapCanvas.addEventListener('click', (e) => {
        const rect = mapCanvas.getBoundingClientRect();
        const cx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * mapCanvas.width;
        const cy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * mapCanvas.height;
        const wx = (cx / mapCanvas.width) * city.width;
        const wy = (cy / mapCanvas.height) * city.height;

        // Clicking right onto the active GPS pin clears it cleanly
        if (state.gpsWaypoint) {
          const ex = (state.gpsWaypoint.x / city.width) * mapCanvas.width;
          const ey = (state.gpsWaypoint.y / city.height) * mapCanvas.height;
          if (Math.hypot(cx - ex, cy - ey) <= 18) {
            this.actions.onClearGpsWaypoint();
            this.renderModal(state);
            return;
          }
        }

        // Snap to nearby named POI if clicked close to its map pin!
        let snapX = wx;
        let snapY = wy;
        let label: string | undefined;
        let bestPinDist = 18;
        for (const poi of city.pois) {
          if (poi.kind === 'corner_store_door' || poi.kind === 'gas_store_door' || poi.kind === 'market_stall') {
            continue;
          }
          const px = (poi.x / city.width) * mapCanvas.width;
          const py = (poi.y / city.height) * mapCanvas.height;
          const d = Math.hypot(cx - px, cy - py);
          if (d < bestPinDist) {
            bestPinDist = d;
            snapX = poi.x;
            snapY = poi.y;
            label = poi.name;
          }
        }

        this.actions.onSetGpsWaypoint(snapX, snapY, label);
        this.renderModal(state);
      });
    }

    this.modalHostEl.querySelectorAll<HTMLButtonElement>('[data-toggle-lane-assist]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.onToggleLaneAssist();
        this.modalFeedback = `Lane Assist ${state.drivingAssistEnabled ? 'ON (Auto-Centering)' : 'OFF (Manual Steering)'}.`;
        this.renderModal(state);
      });
    });

    this.modalHostEl.querySelectorAll<HTMLButtonElement>('[data-graphics-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.graphicsPreset as GraphicsPresetId | undefined;
        if (!preset || !(preset in GRAPHICS_PRESETS)) return;
        this.graphicsPreset = preset;
        this.actions.onSetGraphicsPreset(preset);
        this.modalFeedback = `Graphics Quality set to ${GRAPHICS_PRESETS[preset].label}.`;
        this.renderModal(state);
      });
    });

    this.modalHostEl.querySelectorAll<HTMLButtonElement>('[data-start-mission]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.actions.onStartMission(btn.dataset.startMission as MissionId);
        if (!res.ok) {
          this.modalFeedback = res.message;
          this.renderModal(state);
        }
      });
    });

    this.modalHostEl.querySelectorAll<HTMLButtonElement>('[data-abort-mission]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.actions.onAbortMission();
        this.modalFeedback = res.message;
        this.renderModal(state);
      });
    });

    this.modalHostEl.querySelector('#modal-open-safe')?.addEventListener('click', () => {
      this.modalMode = 'safe';
      this.modalFeedback = '';
      this.renderModal(state);
    });

    bindTap(this.modalHostEl.querySelector('#phone-home-bar'), close);

    this.modalHostEl.querySelectorAll<HTMLButtonElement>('[data-phone-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.phoneTab as 'jobs' | 'contacts' | 'cred';
        this.phoneTab = tab;
        this.modalFeedback = '';
        this.renderModal(state);
      });
    });

    this.modalHostEl.querySelectorAll<HTMLButtonElement>('[data-phone-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const raw = btn.dataset.phoneAct;
        this.phoneActFilter = raw === 'all' ? 'all' : (Number(raw) as 1 | 2 | 3);
        this.renderModal(state);
      });
    });

    this.modalHostEl.querySelectorAll<HTMLButtonElement>('[data-phone-contact-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.phoneContactFilter = btn.dataset.phoneContactFilter as ContactId;
        this.phoneTab = 'jobs';
        this.phoneActFilter = 'all';
        this.renderModal(state);
      });
    });

    this.modalHostEl.querySelector('[data-phone-clear-contact]')?.addEventListener('click', () => {
      this.phoneContactFilter = 'all';
      this.renderModal(state);
    });

    const crtCanvas = this.modalHostEl.querySelector<HTMLCanvasElement>('#arcade-crt-canvas');
    if (crtCanvas) {
      const cashPill = this.modalHostEl.querySelector('#arcade-cash-pill');
      const repPill = this.modalHostEl.querySelector('#arcade-rep-pill');
      const statusLine = this.modalHostEl.querySelector('#arcade-status-line');
      const syncHeaderPills = () => {
        if (cashPill) cashPill.innerHTML = `Cash: <strong>$${Math.floor(state.player.cash).toLocaleString()}</strong>`;
        if (repPill) repPill.innerHTML = `Street Rep: <strong>${state.streetRep.toLocaleString()}</strong>`;
      };

      const cabinet = new ArcadeCabinetController(crtCanvas, this.selectedArcadeGame, {
        isOwner: () => state.ownedProperties.includes('ocean_arcade'),
        onInsertCoin: (cost) => {
          const res = this.actions.onStartArcadeGame(cost);
          syncHeaderPills();
          if (res.ok) this.actions.onMinigameStart?.(this.selectedArcadeGame);
          return res;
        },
        onRoundEnd: (roundRes) => {
          this.actions.onMinigameEnd?.(this.selectedArcadeGame, roundRes.won);
          const done = this.actions.onFinishArcadeGame(roundRes);
          syncHeaderPills();
          if (statusLine) statusLine.textContent = done.message;
        },
        onStatusChange: (txt) => {
          if (statusLine) statusLine.textContent = txt;
        },
      });
      this.arcadeCabinet = cabinet;

      this.modalHostEl.querySelector('#arcade-play-btn')?.addEventListener('click', () => {
        cabinet.insertCoinAndStart();
      });

      this.modalHostEl.querySelectorAll<HTMLButtonElement>('[data-arcade-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (cabinet.isPlaying()) {
            if (statusLine) statusLine.textContent = 'Finish your current game round before switching cabinets!';
            return;
          }
          const nextId = btn.dataset.arcadeTab as ArcadeGameId;
          this.selectedArcadeGame = nextId;
          cabinet.selectGame(nextId);
          this.modalHostEl.querySelectorAll<HTMLButtonElement>('[data-arcade-tab]').forEach((t) => {
            t.classList.toggle('selected', t.dataset.arcadeTab === nextId);
          });
          btn.blur();
        });
      });
    }

    const cornholeCanvas = this.modalHostEl.querySelector<HTMLCanvasElement>('#cornhole-canvas');
    if (cornholeCanvas) {
      const cashPill = this.modalHostEl.querySelector('#cornhole-cash-pill');
      const repPill = this.modalHostEl.querySelector('#cornhole-rep-pill');
      const statusLine = this.modalHostEl.querySelector('#cornhole-status-line');
      const syncPills = () => {
        if (cashPill) cashPill.innerHTML = `Cash: <strong>$${Math.floor(state.player.cash).toLocaleString()}</strong>`;
        if (repPill) repPill.innerHTML = `Street Rep: <strong>${state.streetRep.toLocaleString()}</strong>`;
      };

      const chGame = new CornholeGameController(cornholeCanvas, {
        onPayEntry: (cost) => {
          const res = this.actions.onStartArcadeGame(cost);
          syncPills();
          return res;
        },
        onMatchStart: () => this.actions.onMinigameStart?.('cornhole'),
        onMatchComplete: (roundRes) => {
          this.actions.onMinigameEnd?.('cornhole', roundRes.won);
          const done = this.actions.onFinishArcadeGame(roundRes);
          syncPills();
          if (statusLine) statusLine.textContent = done.message;
        },
        onStatusChange: (txt) => {
          if (statusLine) statusLine.textContent = txt;
        },
      });
      this.cornholeGame = chGame;

      this.modalHostEl.querySelector('#cornhole-wager-btn')?.addEventListener('click', (e) => {
        chGame.startMatch(20);
        (e.currentTarget as HTMLButtonElement).blur();
      });
      this.modalHostEl.querySelector('#cornhole-free-btn')?.addEventListener('click', (e) => {
        chGame.startMatch(0);
        (e.currentTarget as HTMLButtonElement).blur();
      });
    }

    const ttCanvas = this.modalHostEl.querySelector<HTMLCanvasElement>('#titletown-canvas');
    if (ttCanvas) {
      const cashPill = this.modalHostEl.querySelector('#tt-cash-pill');
      const repPill = this.modalHostEl.querySelector('#tt-rep-pill');
      const statusLine = this.modalHostEl.querySelector('#tt-status-line');
      const syncPills = () => {
        if (cashPill) cashPill.innerHTML = `Cash: <strong>$${Math.floor(state.player.cash).toLocaleString()}</strong>`;
        if (repPill) repPill.innerHTML = `Street Rep: <strong>${state.streetRep.toLocaleString()}</strong>`;
      };
      const ttKind = this.activeTitletownKind;
      const ttTitle =
        ttKind === 'ariens_tubing'
          ? 'Ariens Hill Tubing'
          : ttKind === 'titletown_skating'
            ? 'Hy-Vee Plaza Ice Skating'
            : 'Titletown Playground Slide';

      const ttCtrl = new TitletownMinigameController(ttCanvas, ttKind, {
        onStatus: (txt) => {
          if (statusLine) statusLine.textContent = txt;
        },
        onStartRun: (_k, wager) => {
          if (wager > 0) {
            const res = this.actions.onStartArcadeGame(wager);
            syncPills();
            if (!res.ok) {
              if (statusLine) statusLine.textContent = res.message;
              return false;
            }
          }
          this.actions.onMinigameStart?.(ttKind);
          return true;
        },
        onFinishRun: (_k, result) => {
          this.actions.onMinigameEnd?.(ttKind, result.won);
          const done = this.actions.onFinishArcadeGame({
            gameTitle: ttTitle,
            won: result.won,
            prizeCash: result.rewardCash,
            repGain: result.rewardRep,
            energyGain: 15,
          });
          syncPills();
          if (statusLine) statusLine.textContent = result.summary || done.message;
        },
      });
      this.titletownGame = ttCtrl;

      this.modalHostEl.querySelector('#tt-pass-btn')?.addEventListener('click', (e) => {
        ttCtrl.startRun(ttKind === 'titletown_slide' ? 0 : 10);
        (e.currentTarget as HTMLButtonElement).blur();
      });
      this.modalHostEl.querySelector('#tt-free-btn')?.addEventListener('click', (e) => {
        ttCtrl.startRun(0);
        (e.currentTarget as HTMLButtonElement).blur();
      });
      this.modalHostEl.querySelector('#tt-action-btn')?.addEventListener('click', (e) => {
        ttCtrl.triggerAction();
        (e.currentTarget as HTMLButtonElement).blur();
      });
    }
  }
}
