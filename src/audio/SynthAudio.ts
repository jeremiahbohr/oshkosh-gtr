/**
 * Hybrid Live-Stream + Procedural Web Audio Engine for NEON VICE: JON JON (Phase 3+).
 *
 * Features:
 * - Zero-auth live Oshkosh, WI & SomaFM radio streams (HTMLAudioElement without CORS taint)
 *   with automatic offline fallback to a 64-step / 8-bar evolving synth progression!
 * - Authentic American Federal Signal Wail/Yelp police sirens (warm filtered triangle wave)
 * - Multi-layered metallic sheet-metal car crashes + glass shatter accents
 * - Audible dual-formant & voice-varied NPC reactions + Police walkie-talkie Motorola squawks
 *   + unmistakable 1★–5★ megaphone bullhorn warnings ("Stop where you are!", "Put your hands up!")
 * - Weapon-accurate SFX, 5★ helicopter rotor thump, vehicle engine hum & drift tire screech
 */

import { assetUrl } from '../shared/assetUrl';
import type { CityId, WeaponId, WorldEvent, WorldState } from '../shared/types';

export interface RadioStation {
  id: string;
  name: string;
  genre: string;
  streamUrl?: string;
  bpm: number;
  bassNotes: number[];
  leadNotes: number[];
  chordIntervals: number[];
  bassWave: OscillatorType;
  leadWave: OscillatorType;
  style: 'synthwave' | 'lounge' | 'boombap' | 'rock' | 'dub' | 'off';
  /** Local stations only come in where they broadcast; stations without this play everywhere. */
  localTo?: CityId[];
}

/** Fox Valley stations reach Oshkosh and Lambeau North, not San Bohr City. */
const WISCONSIN_CITIES: CityId[] = ['oshkosh', 'lambeau_north'];

// Multipliers across 4 bars (16 steps/bar = 64 steps total -> Am -> F -> C -> G or Am -> Dm -> G -> E turnaround)
const PROG_SHIFTS_A = [1.0, 0.7937, 1.1892, 0.8909]; // i -> VI -> III -> VII (e.g. Am -> F -> C -> G)
const PROG_SHIFTS_B = [0.6674, 1.0, 0.7492, 0.7492]; // iv -> i -> V -> V (e.g. Dm -> Am -> E -> E)

export const RADIO_STATIONS: RadioStation[] = [
  {
    id: 'wovm_avenue',
    name: '91.1 THE AVENUE WI',
    genre: 'Fox Valley / Oshkosh Indie & Alt',
    streamUrl: 'https://ice5.securenetsystems.net/WOVM',
    bpm: 98,
    bassNotes: [65.41, 0, 65.41, 73.42, 82.41, 0, 65.41, 0, 55, 0, 65.41, 73.42, 65.41, 0, 58.27, 0],
    leadNotes: [523.25, 0, 659.25, 0, 783.99, 659.25, 587.33, 523.25, 440, 0, 523.25, 587.33, 659.25, 587.33, 523.25, 0],
    chordIntervals: [0, 4, 7, 11],
    bassWave: 'triangle',
    leadWave: 'sine',
    style: 'lounge',
    localTo: WISCONSIN_CITIES,
  },
  {
    id: 'wrst_oshkosh',
    name: '90.3 WRST OSHKOSH',
    genre: 'UW Oshkosh College Rock & Jazz',
    streamUrl: 'https://ais-sa1.streamon.fm/7223_32k.aac',
    bpm: 118,
    bassNotes: [82.41, 82.41, 0, 82.41, 98, 98, 73.42, 0, 65.41, 65.41, 0, 65.41, 73.42, 82.41, 98, 0],
    leadNotes: [329.63, 392, 440, 0, 493.88, 440, 392, 329.63, 293.66, 329.63, 392, 0, 440, 392, 329.63, 0],
    chordIntervals: [0, 7, 12],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    style: 'rock',
    localTo: WISCONSIN_CITIES,
  },
  {
    id: 'wapl_fox_valley',
    name: '105.7 WAPL FOX VALLEY',
    genre: 'Oshkosh / Appleton Classic Rock',
    streamUrl: 'https://woodward-radio.streamb.live/SB00020',
    bpm: 126,
    bassNotes: [82.41, 0, 82.41, 82.41, 98, 0, 82.41, 73.42, 65.41, 0, 65.41, 73.42, 82.41, 98, 110, 0],
    leadNotes: [440, 0, 523.25, 587.33, 659.25, 587.33, 523.25, 440, 392, 0, 440, 493.88, 523.25, 493.88, 440, 329.63],
    chordIntervals: [0, 7, 12],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    style: 'rock',
    localTo: WISCONSIN_CITIES,
  },
  {
    id: 'soma_u80s',
    name: 'SOMA UNDERGROUND 80s',
    genre: '80s Synthpop & New Wave',
    streamUrl: 'https://ice1.somafm.com/u80s-128-mp3',
    bpm: 118,
    bassNotes: [55, 55, 110, 55, 65.41, 55, 110, 55, 55, 55, 110, 55, 73.42, 65.41, 55, 49],
    leadNotes: [440, 0, 523.25, 659.25, 587.33, 0, 523.25, 392, 440, 523.25, 659.25, 783.99, 659.25, 587.33, 523.25, 0],
    chordIntervals: [0, 3, 7],
    bassWave: 'sawtooth',
    leadWave: 'triangle',
    style: 'synthwave',
  },
  {
    id: 'soma_fluid',
    name: 'SOMA FLUID BEATS',
    genre: 'Instrumental Hip-Hop & Future Soul',
    streamUrl: 'https://ice1.somafm.com/fluid-128-mp3',
    bpm: 94,
    bassNotes: [49, 0, 49, 0, 61.74, 0, 55, 49, 43.65, 0, 43.65, 0, 49, 55, 61.74, 0],
    leadNotes: [783.99, 739.99, 659.25, 0, 587.33, 0, 659.25, 0, 739.99, 0, 587.33, 493.88, 0, 0, 440, 0],
    chordIntervals: [0, 3, 7, 10],
    bassWave: 'sawtooth',
    leadWave: 'sine',
    style: 'boombap',
  },
  {
    id: 'flux_90s',
    name: 'FLUXFM 90s HITS',
    genre: '90s Throwback & Alternative',
    streamUrl: 'https://channels.fluxfm.de/90s/externalembedflxhp/stream.mp3',
    bpm: 108,
    bassNotes: [65.41, 0, 65.41, 73.42, 82.41, 0, 73.42, 65.41, 55, 0, 65.41, 73.42, 49, 0, 55, 58.27],
    leadNotes: [523.25, 0, 587.33, 659.25, 587.33, 0, 523.25, 440, 392, 0, 440, 523.25, 493.88, 0, 392, 0],
    chordIntervals: [0, 4, 7, 10],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    style: 'rock',
  },
  {
    id: 'flux_chillhop',
    name: 'FLUXFM LO-FI CHILLHOP',
    genre: 'Lo-Fi Hip Hop & Chill Beats',
    streamUrl: 'https://channels.fluxfm.de/chillhop/externalembedflxhp/stream.mp3',
    bpm: 84,
    bassNotes: [55, 0, 0, 55, 65.41, 0, 73.42, 0, 49, 0, 0, 49, 55, 0, 65.41, 49],
    leadNotes: [440, 0, 523.25, 0, 659.25, 587.33, 0, 523.25, 392, 0, 493.88, 0, 587.33, 523.25, 440, 0],
    chordIntervals: [0, 3, 7, 10],
    bassWave: 'sine',
    leadWave: 'triangle',
    style: 'lounge',
  },
  {
    id: 'npr_live',
    name: 'NPR 24/7 LIVE NEWS',
    genre: 'Public Radio News & Talk',
    streamUrl: 'https://npr-ice.streamguys1.com/live.mp3',
    bpm: 82,
    bassNotes: [65.41, 0, 0, 0, 73.42, 0, 0, 0, 55, 0, 0, 0, 49, 0, 0, 0],
    leadNotes: [0, 0, 392, 0, 0, 0, 440, 0, 0, 0, 392, 0, 0, 0, 329.63, 0],
    chordIntervals: [0, 4, 7],
    bassWave: 'sine',
    leadWave: 'sine',
    style: 'lounge',
  },
  {
    id: 'soma_groovesalad',
    name: 'SOMA GROOVE SALAD',
    genre: 'Ambient & Downtempo Beats',
    streamUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
    bpm: 86,
    bassNotes: [55, 0, 0, 55, 65.41, 0, 73.42, 0, 49, 0, 0, 49, 55, 0, 65.41, 49],
    leadNotes: [0, 440, 0, 523.25, 0, 440, 0, 392, 0, 392, 0, 493.88, 0, 440, 0, 329.63],
    chordIntervals: [0, 4, 7, 11],
    bassWave: 'sine',
    leadWave: 'triangle',
    style: 'dub',
  },
  {
    id: 'vice_synth_offline',
    name: 'VICE SYNTH (OFFLINE)',
    genre: '64-Step Evolving Neon Synthwave',
    bpm: 118,
    bassNotes: [55, 55, 110, 55, 55, 110, 65.41, 55, 55, 55, 110, 55, 73.42, 65.41, 55, 49],
    leadNotes: [440, 0, 523.25, 659.25, 587.33, 0, 523.25, 392, 349.23, 0, 440, 523.25, 659.25, 587.33, 523.25, 0],
    chordIntervals: [0, 3, 7, 12],
    bassWave: 'sawtooth',
    leadWave: 'triangle',
    style: 'synthwave',
  },
  {
    id: 'off',
    name: 'RADIO OFF',
    genre: 'Muted',
    bpm: 0,
    bassNotes: [],
    leadNotes: [],
    chordIntervals: [],
    bassWave: 'sine',
    leadWave: 'sine',
    style: 'off',
  },
];

interface PoliceClipSpec {
  id: string;
  url: string;
  channel: 'radio' | 'bullhorn';
}

const POLICE_VOICE_CLIPS: PoliceClipSpec[] = [
  { id: 'radio_1031', url: '/audio/police/radio_1031.mp3', channel: 'radio' },
  { id: 'radio_pursuit', url: '/audio/police/radio_pursuit.mp3', channel: 'radio' },
  { id: 'radio_backup', url: '/audio/police/radio_backup.mp3', channel: 'radio' },
  { id: 'radio_spikes', url: '/audio/police/radio_spikes.mp3', channel: 'radio' },
  { id: 'radio_airone', url: '/audio/police/radio_airone.mp3', channel: 'radio' },
  { id: 'bullhorn_stop', url: '/audio/police/bullhorn_stop.mp3', channel: 'bullhorn' },
  { id: 'bullhorn_stop_oshkosh', url: '/audio/police/bullhorn_stop_oshkosh.wav', channel: 'bullhorn' },
  { id: 'bullhorn_stop_security', url: '/audio/police/bullhorn_stop_security.wav', channel: 'bullhorn' },
  { id: 'bullhorn_hands', url: '/audio/police/bullhorn_hands.mp3', channel: 'bullhorn' },
  { id: 'bullhorn_pullover', url: '/audio/police/bullhorn_pullover.mp3', channel: 'bullhorn' },
  { id: 'bullhorn_stepout', url: '/audio/police/bullhorn_stepout.mp3', channel: 'bullhorn' },
  { id: 'bullhorn_surrounded', url: '/audio/police/bullhorn_surrounded.mp3', channel: 'bullhorn' },
];

interface NpcVoiceClipSpec {
  id: string;
  url: string;
  category: 'lambeau' | 'oshkosh' | 'leonida' | 'car' | 'rain' | 'panic' | 'fight';
}

const NPC_VOICE_CLIPS: NpcVoiceClipSpec[] = [
  { id: 'lam_bags', url: '/audio/npc/lam_bags.mp3', category: 'lambeau' },
  { id: 'lam_brats', url: '/audio/npc/lam_brats.mp3', category: 'lambeau' },
  { id: 'lam_gameday', url: '/audio/npc/lam_gameday.mp3', category: 'lambeau' },
  { id: 'lam_bears', url: '/audio/npc/lam_bears.mp3', category: 'lambeau' },
  { id: 'lam_cooler', url: '/audio/npc/lam_cooler.mp3', category: 'lambeau' },
  { id: 'lam_tickets', url: '/audio/npc/lam_tickets.mp3', category: 'lambeau' },
  { id: 'lam_cheese', url: '/audio/npc/lam_cheese.mp3', category: 'lambeau' },
  { id: 'lam_folks', url: '/audio/npc/lam_folks.mp3', category: 'lambeau' },
  { id: 'lam_squeeze', url: '/audio/npc/lam_squeeze.mp3', category: 'lambeau' },
  { id: 'osh_bridge', url: '/audio/npc/osh_bridge.mp3', category: 'oshkosh' },
  { id: 'osh_lake', url: '/audio/npc/osh_lake.mp3', category: 'oshkosh' },
  { id: 'osh_ride', url: '/audio/npc/osh_ride.mp3', category: 'oshkosh' },
  { id: 'osh_breeze', url: '/audio/npc/osh_breeze.mp3', category: 'oshkosh' },
  { id: 'osh_curds', url: '/audio/npc/osh_curds.mp3', category: 'oshkosh' },
  { id: 'leo_heat', url: '/audio/npc/leo_heat.mp3', category: 'leonida' },
  { id: 'leo_ride', url: '/audio/npc/leo_ride.mp3', category: 'car' },
  { id: 'leo_coffee', url: '/audio/npc/leo_coffee.mp3', category: 'leonida' },
  { id: 'leo_rain', url: '/audio/npc/leo_rain.mp3', category: 'rain' },
  { id: 'panic_ope', url: '/audio/npc/panic_ope.mp3', category: 'panic' },
  { id: 'panic_brats', url: '/audio/npc/panic_brats.mp3', category: 'panic' },
  { id: 'panic_run', url: '/audio/npc/panic_run.mp3', category: 'panic' },
  { id: 'panic_driver', url: '/audio/npc/panic_driver.mp3', category: 'panic' },
  { id: 'fight_back', url: '/audio/npc/fight_back.mp3', category: 'fight' },
  { id: 'fight_watch', url: '/audio/npc/fight_watch.mp3', category: 'fight' },
];

/** Computes police siren gain level and closest cruiser distance strictly during active police pursuit. */
export function computePoliceSirenOutput(
  state: Pick<WorldState, 'wanted' | 'player' | 'vehicles' | 'interior'>,
): { level: number; minDist: number } {
  const stars = state.wanted.stars;
  if (state.interior !== 'none' || stars < 1) {
    return { level: 0, minDist: 9999 };
  }

  const p = state.player;
  let minDist = 9999;
  let activeSirenCount = 0;
  for (const v of state.vehicles) {
    if (v.wrecked || !v.sirenOn || v.sinking || v.driver === 'player') continue;
    activeSirenCount++;
    const d = Math.hypot(v.x - p.x, v.y - p.y);
    if (d < minDist) minDist = d;
  }

  if (activeSirenCount === 0) {
    return { level: 0, minDist: 9999 };
  }

  const proximity = Math.max(0, 1 - minDist / 920);
  const level = Math.min(0.11, proximity * proximity * (0.075 + stars * 0.007));
  return { level, minDist };
}

/** Pure siren audio level selector: strictly 0 outside active police pursuit. */
export function computePoliceSirenLevel(
  state: Pick<WorldState, 'wanted' | 'player' | 'vehicles' | 'interior'>,
): number {
  return computePoliceSirenOutput(state).level;
}

export class SynthAudio {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  /** City the player is in, so local stations drop out where they can't be heard. */
  private cityId: CityId | null = null;
  /** Called when the radio retunes by itself (a local station going out of range). */
  onAutoRetune: ((station: RadioStation) => void) | null = null;
  private stationIndex = Math.floor(
    Math.random() * Math.max(1, RADIO_STATIONS.filter((s) => s.style !== 'off').length),
  );
  private stepIdx = 0;
  private nextStepTime = 0;

  // Live Zero-Auth Internet Radio stream state (with automatic synth fallback)
  private streamAudio: HTMLAudioElement | null = null;
  private activeStreamUrl: string | null = null;
  private streamConnected = false;
  private streamConnectingTimer = 0;
  private streamFallbackActive = false;

  // Continuous ambient/spatial nodes (lazily created when AudioContext starts)
  private continuousReady = false;
  private sirenOsc1: OscillatorNode | null = null;
  private sirenFilter: BiquadFilterNode | null = null;
  private sirenGain: GainNode | null = null;
  private rainNoiseSrc: AudioBufferSourceNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;

  private chopperNoiseSrc: AudioBufferSourceNode | null = null;
  private chopperFilter: BiquadFilterNode | null = null;
  private chopperModGain: GainNode | null = null;
  private chopperGain: GainNode | null = null;
  private chopperLfo: OscillatorNode | null = null;
  private chopperLfoGain: GainNode | null = null;
  private chopperTurbineOsc: OscillatorNode | null = null;
  private chopperTurbineGain: GainNode | null = null;

  private engineOsc: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineNoiseSrc: AudioBufferSourceNode | null = null;
  private engineNoiseFilter: BiquadFilterNode | null = null;
  private engineNoiseGain: GainNode | null = null;
  private engineDrive: WaveShaperNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private engineRpm = 0.14;
  private engineGear = 1;

  // Pre-baked neural human police radio & bullhorn audio buffers (loaded lazily)
  private readonly policeClipBuffers = new Map<string, AudioBuffer>();
  private policeClipsLoading = false;
  private lastPoliceClipId = '';
  private preferBullhornNext = true;

  // Pre-baked neural human NPC street & Wisconsin tailgate voice buffers (loaded lazily)
  private readonly npcClipBuffers = new Map<string, AudioBuffer>();
  private npcClipsLoading = false;
  private lastNpcClipId = '';

  private screechSrc: AudioBufferSourceNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;

  private lastPlayerStepCycle = -1;
  private npcStepTimer = 0;
  private policeRadioTimer = 3.2;
  private speechCooldown = 1.0;
  private npcVoiceCooldown = 0;
  private ambientChatterTimer = 7.5;
  private currentRainBlend = 0;
  private yelpCooldown = 0;
  private sirenPhase = 0;

  unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.65;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.36;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.82;

      this.musicGain.connect(this.compressor);
      this.sfxGain.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.0);
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    if (!this.continuousReady && this.ctx && this.sfxGain && this.noiseBuffer) {
      this.initContinuousLayers();
    }

    if (this.ctx && !this.policeClipsLoading && this.policeClipBuffers.size === 0) {
      void this.preloadPoliceVoiceClips();
    }
    if (this.ctx && !this.npcClipsLoading && this.npcClipBuffers.size === 0) {
      void this.preloadNpcVoiceClips();
    }

    this.syncStreamToStation();
  }

  private ensureStreamAudioElement(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (!this.streamAudio) {
      const audio = new Audio();
      // Do NOT set crossOrigin so Icecast/Shoutcast streams without CORS headers play cleanly!
      audio.preload = 'none';
      audio.volume = 0.42;
      audio.addEventListener('playing', () => {
        this.streamConnected = true;
        this.streamFallbackActive = false;
        this.streamConnectingTimer = 0;
      });
      audio.addEventListener('error', () => {
        this.streamConnected = false;
        this.streamFallbackActive = true;
      });
      audio.addEventListener('stalled', () => {
        if (!this.streamConnected) {
          this.streamFallbackActive = true;
        }
      });
      this.streamAudio = audio;
    }
    return this.streamAudio;
  }

  private syncStreamToStation(): void {
    const station = this.getCurrentStation();
    const audio = this.ensureStreamAudioElement();
    if (!audio) return;

    if (!station.streamUrl || station.style === 'off') {
      if (!audio.paused) audio.pause();
      this.activeStreamUrl = null;
      this.streamConnected = false;
      return;
    }

    if (this.activeStreamUrl !== station.streamUrl) {
      this.activeStreamUrl = station.streamUrl;
      this.streamConnected = false;
      this.streamConnectingTimer = 0;
      this.streamFallbackActive = false;
      audio.src = station.streamUrl;
      audio.load();
    }

    audio.muted = this.muted;
    audio.volume = this.muted ? 0 : 0.42;
    if (!this.muted && audio.paused) {
      void audio.play().catch(() => {
        // Blocked until next gesture or stream offline -> synth fallback catches if needed
      });
    }
  }

  private makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const n = 256;
    const curve = new Float32Array(new ArrayBuffer(n * 4));
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  private async preloadPoliceVoiceClips(): Promise<void> {
    if (!this.ctx || typeof fetch === 'undefined') return;
    this.policeClipsLoading = true;
    await Promise.all(
      POLICE_VOICE_CLIPS.map(async (clip) => {
        try {
          const res = await fetch(assetUrl(clip.url));
          if (!res.ok || !this.ctx) return;
          const arr = await res.arrayBuffer();
          const decoded = await this.ctx.decodeAudioData(arr);
          this.policeClipBuffers.set(clip.id, decoded);
        } catch {
          // Non-fatal if offline or audio decode unsupported
        }
      }),
    );
  }

  private async preloadNpcVoiceClips(): Promise<void> {
    if (!this.ctx || typeof fetch === 'undefined') return;
    this.npcClipsLoading = true;
    await Promise.all(
      NPC_VOICE_CLIPS.map(async (clip) => {
        try {
          const res = await fetch(assetUrl(clip.url));
          if (!res.ok || !this.ctx) return;
          const arr = await res.arrayBuffer();
          const decoded = await this.ctx.decodeAudioData(arr);
          this.npcClipBuffers.set(clip.id, decoded);
        } catch {
          // Non-fatal if offline or audio decode unsupported
        }
      }),
    );
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private initContinuousLayers(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.continuousReady) return;
    this.continuousReady = true;
    const now = this.ctx.currentTime;

    // 1. Authentic American Police Siren (warm triangle wave through gentle 1550 Hz lowpass)
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.setValueAtTime(0, now);
    this.sirenGain.connect(this.sfxGain);

    this.sirenFilter = this.ctx.createBiquadFilter();
    this.sirenFilter.type = 'lowpass';
    this.sirenFilter.frequency.setValueAtTime(1550, now);
    this.sirenFilter.Q.setValueAtTime(0.85, now);
    this.sirenFilter.connect(this.sirenGain);

    this.sirenOsc1 = this.ctx.createOscillator();
    this.sirenOsc1.type = 'triangle';
    this.sirenOsc1.frequency.setValueAtTime(620, now);
    this.sirenOsc1.connect(this.sirenFilter);
    this.sirenOsc1.start(now);

    // 2. 5★ Pursuit Helicopter Rotor Blade Thump + Turbine (isolated chopperModGain so 0★ = 0 output)
    this.chopperGain = this.ctx.createGain();
    this.chopperGain.gain.setValueAtTime(0, now);
    this.chopperGain.connect(this.sfxGain);

    this.chopperModGain = this.ctx.createGain();
    this.chopperModGain.gain.setValueAtTime(0.55, now);
    this.chopperModGain.connect(this.chopperGain);

    this.chopperFilter = this.ctx.createBiquadFilter();
    this.chopperFilter.type = 'lowpass';
    this.chopperFilter.frequency.setValueAtTime(240, now);
    this.chopperFilter.Q.setValueAtTime(2.6, now);
    this.chopperFilter.connect(this.chopperModGain);

    this.chopperNoiseSrc = this.ctx.createBufferSource();
    this.chopperNoiseSrc.buffer = this.noiseBuffer;
    this.chopperNoiseSrc.loop = true;
    this.chopperNoiseSrc.connect(this.chopperFilter);
    this.chopperNoiseSrc.start(now);

    this.chopperLfo = this.ctx.createOscillator();
    this.chopperLfo.type = 'sine';
    this.chopperLfo.frequency.setValueAtTime(11.4, now);
    this.chopperLfoGain = this.ctx.createGain();
    this.chopperLfoGain.gain.setValueAtTime(0.45, now);
    this.chopperLfo.connect(this.chopperLfoGain);
    this.chopperLfoGain.connect(this.chopperModGain.gain);
    this.chopperLfo.start(now);

    this.chopperTurbineGain = this.ctx.createGain();
    this.chopperTurbineGain.gain.setValueAtTime(0, now);
    this.chopperTurbineGain.connect(this.sfxGain);
    this.chopperTurbineOsc = this.ctx.createOscillator();
    this.chopperTurbineOsc.type = 'triangle';
    this.chopperTurbineOsc.frequency.setValueAtTime(255, now);
    this.chopperTurbineOsc.connect(this.chopperTurbineGain);
    this.chopperTurbineOsc.start(now);

    // 3. Multi-Harmonic Combustion Vehicle Engine (fundamental + 2nd overtone + sub-crankcase + intake roar + saturation)
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.setValueAtTime(0, now);
    this.engineGain.connect(this.sfxGain);

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.setValueAtTime(240, now);
    this.engineFilter.Q.setValueAtTime(2.1, now);
    this.engineFilter.connect(this.engineGain);

    this.engineDrive = this.ctx.createWaveShaper();
    this.engineDrive.curve = this.makeDistortionCurve(18);
    this.engineDrive.oversample = '2x';
    this.engineDrive.connect(this.engineFilter);

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.setValueAtTime(42, now);
    const osc1Gain = this.ctx.createGain();
    osc1Gain.gain.setValueAtTime(0.42, now);
    this.engineOsc.connect(osc1Gain);
    osc1Gain.connect(this.engineDrive);
    this.engineOsc.start(now);

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.setValueAtTime(84, now);
    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.32, now);
    this.engineOsc2.connect(osc2Gain);
    osc2Gain.connect(this.engineDrive);
    this.engineOsc2.start(now);

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'sine';
    this.engineSubOsc.frequency.setValueAtTime(24, now);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.48, now);
    this.engineSubOsc.connect(subGain);
    subGain.connect(this.engineFilter);
    this.engineSubOsc.start(now);

    this.engineNoiseGain = this.ctx.createGain();
    this.engineNoiseGain.gain.setValueAtTime(0.05, now);
    this.engineNoiseGain.connect(this.engineGain);
    this.engineNoiseFilter = this.ctx.createBiquadFilter();
    this.engineNoiseFilter.type = 'bandpass';
    this.engineNoiseFilter.frequency.setValueAtTime(360, now);
    this.engineNoiseFilter.Q.setValueAtTime(1.4, now);
    this.engineNoiseFilter.connect(this.engineNoiseGain);
    this.engineNoiseSrc = this.ctx.createBufferSource();
    this.engineNoiseSrc.buffer = this.noiseBuffer;
    this.engineNoiseSrc.loop = true;
    this.engineNoiseSrc.connect(this.engineNoiseFilter);
    this.engineNoiseSrc.start(now);

    // 4. Drift Tire Screech
    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.setValueAtTime(0, now);
    this.screechGain.connect(this.sfxGain);
    this.screechFilter = this.ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.setValueAtTime(1850, now);
    this.screechFilter.Q.setValueAtTime(4.8, now);
    this.screechFilter.connect(this.screechGain);

    this.screechSrc = this.ctx.createBufferSource();
    this.screechSrc.buffer = this.noiseBuffer;
    this.screechSrc.loop = true;
    this.screechSrc.connect(this.screechFilter);
    this.screechSrc.start(now);

    // 5. Soft Atmospheric Tropical Rainstorm Wash (muffles cleanly indoors!)
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.setValueAtTime(0, now);
    this.rainGain.connect(this.sfxGain);
    this.rainFilter = this.ctx.createBiquadFilter();
    this.rainFilter.type = 'lowpass';
    this.rainFilter.frequency.setValueAtTime(1450, now);
    this.rainFilter.connect(this.rainGain);
    this.rainNoiseSrc = this.ctx.createBufferSource();
    this.rainNoiseSrc.buffer = this.noiseBuffer;
    this.rainNoiseSrc.loop = true;
    this.rainNoiseSrc.connect(this.rainFilter);
    this.rainNoiseSrc.start(now);
  }

  getCurrentStation(): RadioStation {
    return RADIO_STATIONS[this.stationIndex];
  }

  /** True when a station can be heard in the given city (default: the player's city). */
  isStationAvailable(station: RadioStation, cityId: CityId | null = this.cityId): boolean {
    return !station.localTo || cityId === null || station.localTo.includes(cityId);
  }

  /**
   * Tells the radio which city the player is in. If the current station is a local one that
   * doesn't reach this city, the radio moves on to the next station that does.
   */
  setCity(cityId: CityId): void {
    if (this.cityId === cityId) return;
    this.cityId = cityId;
    if (this.isStationAvailable(this.getCurrentStation())) return;
    this.stationIndex = this.nextAvailableIndex(this.stationIndex, 1);
    // Before the first tap unlocks audio nothing is playing yet; unlocking tunes the new station.
    if (this.ctx) this.resetStationPlayback(false);
    this.onAutoRetune?.(this.getCurrentStation());
  }

  /** Index of the next station from `from` in direction `dir` that can be heard here. */
  private nextAvailableIndex(from: number, dir: number): number {
    const len = RADIO_STATIONS.length;
    const step = dir < 0 ? -1 : 1;
    let idx = from;
    for (let i = 0; i < len; i++) {
      idx = (((idx + step) % len) + len) % len;
      if (this.isStationAvailable(RADIO_STATIONS[idx])) return idx;
    }
    return from;
  }

  cycleRadio(delta = 1): RadioStation {
    this.unlock();
    const len = RADIO_STATIONS.length;
    this.stationIndex = (((this.stationIndex + delta) % len) + len) % len;
    if (!this.isStationAvailable(this.getCurrentStation())) {
      this.stationIndex = this.nextAvailableIndex(this.stationIndex, delta);
    }
    this.resetStationPlayback(true);
    return this.getCurrentStation();
  }

  private resetStationPlayback(chirp: boolean): void {
    this.stepIdx = 0;
    this.streamConnected = false;
    this.streamConnectingTimer = 0;
    this.streamFallbackActive = false;

    if (this.ctx) {
      this.nextStepTime = this.ctx.currentTime + 0.05;
      if (chirp) this.playRadioTunerChirp();
    }
    this.syncStreamToStation();
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.unlock();
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.65, this.ctx.currentTime, 0.03);
    }
    if (this.streamAudio) {
      this.streamAudio.muted = this.muted;
      this.streamAudio.volume = this.muted ? 0 : 0.42;
    }
    if (this.muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore unavailable speechSynthesis
      }
    }
    return this.muted;
  }

  step(dt: number, state: WorldState, keepRadioPlaying = false, rainBlend = 0): void {
    this.setCity(state.cityId);
    this.currentRainBlend = rainBlend;
    const worldPaused = state.paused || Boolean(state.bustedSequence);
    const radioPaused = (state.paused && !keepRadioPlaying) || Boolean(state.bustedSequence);
    const station = this.getCurrentStation();

    if (this.ctx && this.rainGain && this.rainFilter) {
      const now = this.ctx.currentTime;
      const indoors = state.interior !== 'none';
      const rainVol = worldPaused || this.muted ? 0 : rainBlend * (indoors ? 0.028 : 0.11);
      this.rainGain.gain.setTargetAtTime(rainVol, now, 0.12);
      this.rainFilter.frequency.setTargetAtTime(indoors ? 460 : 1450, now, 0.12);
    }

    if (this.streamAudio) {
      const shouldSilenceStream =
        radioPaused || this.muted || station.style === 'off' || !station.streamUrl;
      this.streamAudio.muted = shouldSilenceStream;
      this.streamAudio.volume = shouldSilenceStream ? 0 : 0.42;
      if (
        station.streamUrl &&
        !radioPaused &&
        !this.muted &&
        !this.streamConnected &&
        !this.streamFallbackActive
      ) {
        this.streamConnectingTimer += dt;
        if (this.streamConnectingTimer > 6.0) {
          this.streamFallbackActive = true;
        }
      }
    } else if (station.streamUrl) {
      this.streamFallbackActive = true;
    }

    if (!this.ctx || !this.musicGain || !this.sfxGain) return;
    if (this.ctx.state !== 'running') {
      this.silenceContinuous();
      return;
    }

    if (worldPaused || this.muted) {
      this.silenceContinuous();
      if (
        !radioPaused &&
        !this.muted &&
        station.style !== 'off' &&
        (!station.streamUrl || this.streamFallbackActive)
      ) {
        this.stepRadioSequencer();
      } else {
        this.nextStepTime = this.ctx.currentTime + 0.06;
      }
      return;
    }

    this.yelpCooldown = Math.max(0, this.yelpCooldown - dt);
    this.speechCooldown = Math.max(0, this.speechCooldown - dt);
    this.npcVoiceCooldown = Math.max(0, this.npcVoiceCooldown - dt);

    // 1. Step 64-Step Evolving Synth Sequencer when on offline station or live stream fallback
    if (!station.streamUrl || this.streamFallbackActive) {
      this.stepRadioSequencer();
    } else {
      this.nextStepTime = this.ctx.currentTime + 0.06;
    }

    // 2. Continuous Spatial Police Escalation, Chopper, Engine & Footsteps
    this.stepContinuousWorldAudio(dt, state);
  }

  private silenceContinuous(): void {
    if (!this.ctx || !this.continuousReady) return;
    const now = this.ctx.currentTime;
    this.sirenGain?.gain.setTargetAtTime(0, now, 0.04);
    this.chopperGain?.gain.setTargetAtTime(0, now, 0.05);
    this.chopperTurbineGain?.gain.setTargetAtTime(0, now, 0.05);
    this.engineGain?.gain.setTargetAtTime(0, now, 0.04);
    this.screechGain?.gain.setTargetAtTime(0, now, 0.03);
  }

  private stepRadioSequencer(): void {
    if (!this.ctx) return;
    const station = this.getCurrentStation();
    if (station.bpm <= 0) return;

    const stepDur = 60 / station.bpm / 4; // 16th-note pulse
    const now = this.ctx.currentTime;

    if (this.nextStepTime < now - stepDur * 2) {
      this.nextStepTime = now + 0.02;
    }

    while (this.nextStepTime < now + 0.14) {
      this.scheduleRadioStep(station, this.nextStepTime);
      this.nextStepTime += stepDur;
      this.stepIdx = (this.stepIdx + 1) % 128; // Full 8-bar AB song form (~16.3s at 118 BPM)
    }
  }

  private scheduleRadioStep(station: RadioStation, time: number): void {
    if (!this.ctx || !this.musicGain) return;
    const bar = Math.floor(this.stepIdx / 16) % 4;
    const sectionB = Math.floor(this.stepIdx / 64) % 2 === 1;
    const step = this.stepIdx % 16;
    const chordShift = sectionB ? PROG_SHIFTS_B[bar] : PROG_SHIFTS_A[bar];

    // Drums + bar-4 turnaround fills on steps 12..15
    const isTurnaroundFill = bar === 3 && step >= 12;
    if (station.style === 'synthwave' || station.style === 'rock') {
      if (step % 4 === 0) this.playDrumKick(time, 0.28);
      if (step === 4 || step === 12 || (isTurnaroundFill && step % 2 === 0)) {
        this.playDrumSnare(time, isTurnaroundFill ? 0.14 : 0.17);
      }
      if (step % 2 === 1) this.playDrumHat(time, 0.05);
    } else if (station.style === 'lounge') {
      if (step === 0 || step === 6 || step === 10) this.playDrumKick(time, 0.2);
      if (step === 4 || step === 12) this.playDrumHat(time, 0.08);
      if (step % 2 === 1) this.playDrumHat(time, 0.032);
    } else if (station.style === 'boombap') {
      if (step === 0 || step === 3 || step === 10) this.playDrumKick(time, 0.34);
      if (step === 4 || step === 12 || (isTurnaroundFill && step === 14)) this.playDrumSnare(time, 0.22);
      if (step % 2 === 0) this.playDrumHat(time, 0.045);
    } else if (station.style === 'dub') {
      if (step === 0 || step === 8) this.playDrumKick(time, 0.28);
      if (step === 8) this.playDrumSnare(time, 0.14);
      if (step % 4 === 2) this.playDrumHat(time, 0.05);
    }

    // Bassline shifted across the 8-bar progression
    const rawBass = station.bassNotes[step] ?? 0;
    const bassFreq = rawBass > 0 ? rawBass * chordShift : 0;
    if (bassFreq > 0) {
      this.playMusicTone(
        bassFreq,
        station.style === 'rock' ? 0.2 : 0.24,
        station.bassWave,
        station.style === 'boombap' || station.style === 'dub' ? 0.25 : 0.18,
        time,
        920,
      );
    }

    // Chord Pads / Reggae Skanks
    const isSkank = station.style === 'dub' && step % 4 === 2;
    const isPad = station.style !== 'dub' && (step === 0 || step === 8);
    if ((isSkank || isPad) && bassFreq > 0 && station.chordIntervals.length > 0) {
      const rootHz = bassFreq * 4;
      const chordDur = isSkank ? 0.12 : 0.48;
      const chordGain = isSkank ? 0.075 : 0.036;
      for (const semi of station.chordIntervals) {
        const hz = rootHz * Math.pow(2, semi / 12);
        this.playMusicTone(hz, chordDur, 'triangle', chordGain, time, 2100);
      }
    }

    // Lead Hook with Section-B octave/motif variation & bar-2 rest space
    const rawLead = station.leadNotes[step] ?? 0;
    const skipThinStep = bar === 1 && step % 4 === 3;
    if (rawLead > 0 && !skipThinStep) {
      const leadFreq = rawLead * chordShift * (sectionB ? 1.25 : 1.0);
      this.playMusicTone(
        leadFreq,
        station.style === 'lounge' ? 0.24 : 0.16,
        station.leadWave,
        station.style === 'rock' ? 0.08 : 0.1,
        time,
        3200,
      );
    }
  }

  private stepContinuousWorldAudio(dt: number, state: WorldState): void {
    if (!this.ctx || !this.continuousReady) return;
    const now = this.ctx.currentTime;
    const p = state.player;
    const indoors = state.interior !== 'none';

    // A. Authentic American Police Siren (Wail / Close Yelp) — exclusive to active police pursuits
    const stars = state.wanted.stars;
    const { level: sirenLevel, minDist: minSirenDist } = computePoliceSirenOutput(state);

    if (this.sirenGain && this.sirenOsc1) {
      if (sirenLevel > 0) {
        const closeYelp = stars >= 3 && minSirenDist < 260;
        const cycleRate = closeYelp ? 1 / 0.55 : 1 / 4.0;
        this.sirenPhase = (this.sirenPhase + dt * cycleRate) % 1;
        const sweep = 0.5 - 0.5 * Math.cos(this.sirenPhase * Math.PI * 2);
        const freq = closeYelp ? 660 + sweep * 720 : 620 + sweep * 840;
        this.sirenOsc1.frequency.setTargetAtTime(freq, now, 0.035);
        this.sirenGain.gain.setTargetAtTime(sirenLevel, now, 0.06);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.035);
      }
    }

    // B. 5★ Pursuit Helicopter Rotor Burr
    const chopper = state.chopper;
    if (
      chopper &&
      chopper.active &&
      !indoors &&
      this.chopperGain &&
      this.chopperTurbineGain &&
      this.chopperTurbineOsc &&
      this.chopperLfo
    ) {
      const cd = Math.hypot(chopper.x - p.x, chopper.y - p.y);
      const prox = Math.max(0, 1 - cd / 1080);
      if (chopper.empDisabledTimer > 0) {
        this.chopperLfo.frequency.setTargetAtTime(4.0, now, 0.2);
        this.chopperTurbineOsc.frequency.setTargetAtTime(115, now, 0.2);
        this.chopperGain.gain.setTargetAtTime(prox * 0.08, now, 0.08);
        this.chopperTurbineGain.gain.setTargetAtTime(prox * 0.02, now, 0.08);
      } else {
        this.chopperLfo.frequency.setTargetAtTime(11.4, now, 0.06);
        this.chopperTurbineOsc.frequency.setTargetAtTime(255, now, 0.06);
        this.chopperGain.gain.setTargetAtTime(Math.pow(prox, 1.15) * 0.34, now, 0.06);
        this.chopperTurbineGain.gain.setTargetAtTime(Math.pow(prox, 1.2) * 0.055, now, 0.06);
      }
    } else {
      this.chopperGain?.gain.setTargetAtTime(0, now, 0.06);
      this.chopperTurbineGain?.gain.setTargetAtTime(0, now, 0.06);
    }

    // C. 1★–5★ Police Radio Walkie-Talkie Chatter & Megaphone Bullhorns
    if (stars >= 1 && !indoors) {
      this.policeRadioTimer -= dt;
      if (this.policeRadioTimer <= 0) {
        this.playPoliceRadioChatter(stars);
        this.policeRadioTimer = Math.max(4.5, 9.0 - stars * 0.75 + Math.random() * 2.2);
      }

      if (this.speechCooldown <= 0) {
        this.triggerPoliceVoiceDispatch(stars, Boolean(p.vehicleId), state.cityId);
        this.speechCooldown = Math.max(7.2, 11.2 - stars * 0.65);
      }
    } else if (!indoors && stars === 0) {
      // Occasional lifelike ambient passerby chatter when walking or cruising past calm pedestrians
      this.ambientChatterTimer -= dt;
      if (this.ambientChatterTimer <= 0) {
        const spoke = this.maybeSpeakAmbientNpcChatter(state, this.currentRainBlend);
        this.ambientChatterTimer = spoke ? 13 + Math.random() * 11 : 4.5 + Math.random() * 3.5;
      }
    }

    // D. Realistic Multi-Gear Combustion Vehicle Engine & Drift Screech
    const activeCar = p.vehicleId
      ? state.vehicles.find((v) => v.id === p.vehicleId) ?? null
      : null;
    if (activeCar && !activeCar.wrecked && !activeCar.sinking) {
      const speedNorm = Math.min(1.15, Math.abs(activeCar.speed) / 380);
      const load = Math.min(1, activeCar.throttleSmooth ?? 0);

      // 5-speed transmission with hysteresis so upshifts drop RPM naturally!
      const upThresholds = [0, 0.2, 0.39, 0.59, 0.8];
      const downThresholds = [0, 0.13, 0.3, 0.49, 0.69];
      if (this.engineGear < 5 && speedNorm > upThresholds[this.engineGear]) {
        this.engineGear += 1;
        this.engineRpm = Math.max(0.36, this.engineRpm - 0.36);
        if (load > 0.45 && speedNorm > 0.25) {
          this.playExhaustPop(0.08 + load * 0.06);
        }
      } else if (this.engineGear > 1 && speedNorm < downThresholds[this.engineGear - 1]) {
        this.engineGear -= 1;
        this.engineRpm = Math.min(0.86, this.engineRpm + 0.22);
      }

      const gearLow = upThresholds[this.engineGear - 1] ?? 0;
      const gearHigh = upThresholds[this.engineGear] ?? 1.15;
      const inGearFrac = Math.max(0, Math.min(1, (speedNorm - gearLow) / Math.max(0.12, gearHigh - gearLow)));
      const targetRpm = Math.min(1, 0.14 + inGearFrac * 0.72 + load * 0.18);
      this.engineRpm += (targetRpm - this.engineRpm) * Math.min(1, dt * (load > 0.2 ? 7.5 : 4.2));

      // Vehicle-class tonal character (V8 rumble vs exotic coupe vs sportbike vs diesel van)
      const isBike = activeCar.kind === 'street_bike';
      const isMuscle = activeCar.kind === 'cyber_muscle';
      const isVan = activeCar.kind === 'van_cargo';
      const isCoupe = activeCar.kind === 'neon_coupe';
      const idleHz = isBike ? 64 : isVan ? 27 : isMuscle ? 31 : isCoupe ? 42 : 35;
      const redlineHz = isBike ? 210 : isVan ? 92 : isMuscle ? 128 : isCoupe ? 168 : 136;
      const baseHz = idleHz + this.engineRpm * (redlineHz - idleHz);
      const harmRatio = isMuscle ? 1.5 : isBike ? 2.02 : 1.98;

      this.engineOsc?.frequency.setTargetAtTime(baseHz, now, 0.03);
      this.engineOsc2?.frequency.setTargetAtTime(baseHz * harmRatio, now, 0.03);
      this.engineSubOsc?.frequency.setTargetAtTime(baseHz * 0.5, now, 0.04);

      const filterHz = (isBike ? 460 : 210) + this.engineRpm * (isVan ? 420 : 880) + load * 340;
      this.engineFilter?.frequency.setTargetAtTime(filterHz, now, 0.04);
      this.engineNoiseFilter?.frequency.setTargetAtTime(320 + this.engineRpm * 1250, now, 0.05);
      this.engineNoiseGain?.gain.setTargetAtTime(0.02 + this.engineRpm * 0.075 + load * 0.065, now, 0.04);
      this.engineGain?.gain.setTargetAtTime(0.075 + this.engineRpm * 0.095 + load * 0.055, now, 0.04);

      const driftingLoud = activeCar.drifting && Math.abs(activeCar.speed) > 95;
      const flatTire = Boolean(
        activeCar.tiresPoppedTimer && activeCar.tiresPoppedTimer > 0 && Math.abs(activeCar.speed) > 70,
      );
      this.screechGain?.gain.setTargetAtTime(driftingLoud ? 0.14 : flatTire ? 0.07 : 0, now, 0.03);
    } else {
      this.engineGear = 1;
      this.engineRpm = 0.14;
      this.engineGain?.gain.setTargetAtTime(0, now, 0.05);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.03);
    }

    // E. Subtle Footsteps (Jon Jon + nearby sprinting NPCs)
    if (!p.vehicleId && !p.isSwimming) {
      const footSpeed = Math.hypot(p.vx, p.vy);
      if (footSpeed > 35) {
        const cycle = Math.floor(p.stepPhase / Math.PI);
        if (cycle !== this.lastPlayerStepCycle) {
          this.lastPlayerStepCycle = cycle;
          this.playSubtleFootstep(footSpeed > 180 ? 0.065 : 0.042, indoors ? 125 : 95);
        }
      }
    }

    if (!indoors) {
      this.npcStepTimer -= dt;
      if (this.npcStepTimer <= 0) {
        let closestRunner = 9999;
        for (const npc of state.npcs) {
          if (npc.health <= 0 || (npc.state !== 'flee' && npc.state !== 'attack' && npc.state !== 'pursue')) continue;
          const d = Math.hypot(npc.x - p.x, npc.y - p.y);
          if (d < closestRunner) closestRunner = d;
        }
        if (closestRunner < 290) {
          const proximity = 1 - closestRunner / 290;
          this.playSubtleFootstep(0.025 * proximity, 110);
        }
        this.npcStepTimer = 0.24 + Math.random() * 0.08;
      }
    }
  }

  playEvents(events: WorldEvent[]): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;

    for (const ev of events) {
      switch (ev.type) {
        case 'melee_swing':
          this.playMeleeSwingSfx(ev.weaponId);
          break;
        case 'shot':
          this.playWeaponShotSfx(ev.weaponId);
          break;
        case 'grenade_bounce':
          this.playTone(1720 + Math.random() * 280, 0.06, 'triangle', 0.12);
          this.playTone(620, 0.04, 'sine', 0.09);
          break;
        case 'npc_yelp':
          if (this.yelpCooldown <= 0) {
            this.playNpcYelp(ev.pitch, ev.kind);
            this.yelpCooldown = 0.09;
          }
          break;
        case 'ped_hit':
          this.playFilteredNoise(0.08, 650, 'lowpass', 0.16);
          if (this.npcVoiceCooldown <= 0 && Math.random() < 0.4) {
            this.speakNpcReaction(1.0 + (Math.random() - 0.5) * 0.25, 'panic');
          }
          break;
        case 'explosion':
          this.playSweep(110, 22, 0.56, 'sawtooth', 0.36);
          this.playFilteredNoise(0.62, 540, 'lowpass', 0.38);
          this.playFilteredNoise(0.22, 1600, 'bandpass', 0.24);
          break;
        case 'crash':
          this.playMetallicCrash(ev.intensity);
          break;
        case 'prop_smash':
          this.playFilteredNoise(0.11, 920, 'bandpass', Math.min(0.24, 0.14 * ev.intensity));
          this.playSweep(185, 62, 0.11, 'triangle', Math.min(0.2, 0.12 * ev.intensity));
          break;
        case 'tire_pop':
          this.playTone(135, 0.08, 'square', 0.22);
          this.playFilteredNoise(0.36, 2800, 'highpass', 0.22);
          break;
        case 'water_splash':
          this.playWaterSplash(ev.intensity);
          break;
        case 'car_sunk':
          this.playWaterSplash(1.45);
          this.playSweep(240, 52, 0.55, 'sine', 0.24);
          break;
        case 'pickup':
          if (ev.amount > 0) {
            this.playTone(587.33, 0.08, 'triangle', 0.16);
            this.playTone(880, 0.12, 'triangle', 0.16, this.ctx.currentTime + 0.055);
          }
          break;
        case 'wanted_changed':
          if (ev.stars > 0) {
            this.playWantedEscalation(ev.stars);
            this.playPoliceRadioChatter(ev.stars);
            this.speechCooldown = Math.min(this.speechCooldown, 0.75);
          } else {
            this.playTone(440, 0.12, 'sine', 0.12);
            this.playTone(659.25, 0.18, 'sine', 0.12, this.ctx.currentTime + 0.08);
          }
          break;
        case 'mission_complete':
          [523.25, 659.25, 783.99, 1046.5].forEach((hz, idx) => {
            this.playTone(hz, 0.24, 'triangle', 0.2, this.ctx!.currentTime + idx * 0.085);
          });
          break;
        case 'weapon_handoff':
          this.playTone(392, 0.08, 'triangle', 0.16, this.ctx.currentTime);
          this.playTone(587.33, 0.12, 'triangle', 0.18, this.ctx.currentTime + 0.07);
          this.playFilteredNoise(0.06, 2200, 'bandpass', 0.14, this.ctx.currentTime + 0.04);
          break;
        case 'rep_rank_up':
          [440, 554.37, 659.25, 880, 1108.73].forEach((hz, idx) => {
            this.playTone(hz, 0.22, 'sine', 0.18, this.ctx!.currentTime + idx * 0.075);
          });
          break;
        case 'reward_icons':
          if (ev.isSpecial) {
            const now = this.ctx.currentTime;
            [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98].forEach((hz, idx) => {
              this.playTone(hz, 0.26, 'triangle', 0.2, now + idx * 0.065);
            });
            // Crisp register ding accent at the top of the fanfare
            this.playTone(2093.0, 0.34, 'sine', 0.16, now + 0.44);
          } else {
            this.playTone(523.25, 0.1, 'triangle', 0.12);
            this.playTone(659.25, 0.14, 'triangle', 0.12, this.ctx.currentTime + 0.07);
          }
          break;
        case 'busted':
          this.playBustedSting();
          break;
        case 'knocked_out':
          this.playWastedSting();
          break;
        default:
          break;
      }
    }
  }

  private playExhaustPop(volume: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playSweep(115, 44, 0.08, 'triangle', volume, now);
    this.playFilteredNoise(0.06, 380, 'lowpass', volume * 0.85, now);
  }

  private lastSplashAudioTime = 0;

  private playWaterSplash(intensity: number): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const mag = Math.min(1.5, Math.max(0.35, intensity));

    // Cooldown prevents overlapping splashes from rapid-firing like firecrackers while wading/sinking
    const minGap = mag >= 0.95 ? 0.16 : 0.3;
    if (now - this.lastSplashAudioTime < minGap) return;
    this.lastSplashAudioTime = now;

    // (a) Soft low-passed rushing water wash (gentle 40ms attack = zero click/crackle!)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.setValueAtTime(0.75, now);
    lp.frequency.setValueAtTime(620 + mag * 380, now);
    lp.frequency.exponentialRampToValueAtTime(240, now + 0.48);

    const washGain = this.ctx.createGain();
    washGain.gain.setValueAtTime(0.001, now);
    washGain.gain.linearRampToValueAtTime(0.2 * mag, now + 0.045);
    washGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);

    src.connect(lp);
    lp.connect(washGain);
    washGain.connect(this.sfxGain);
    src.start(now, Math.random() * 0.4, 0.55);

    // (b) Deep hollow water plunge resonance ONLY on real entry/submersion
    if (mag >= 0.7) {
      this.playSweep(155, 58, 0.2, 'sine', 0.16 * mag, now);
    }

    // (c) Soft low-mid water glugs (gentle liquid swells, no sharp high chirps)
    const bubbles = mag >= 0.95 ? 3 : 2;
    for (let i = 0; i < bubbles; i++) {
      const t = now + 0.08 + i * 0.09 + Math.random() * 0.03;
      const startHz = 230 + Math.random() * 140;
      this.playSweep(startHz, startHz * 1.28, 0.075, 'sine', 0.028 * mag, t);
    }
  }

  /**
   * Tier 4 Cinematic BUSTED sting (GTA IV/V inspired):
   * Heavy chest-thumping sub-bass impact drop + low air whoosh + unmistakable steel handcuff
   * double-ratchet click-clack + dark film-noir minor-9th low-passed brass/pad swell.
   */
  private playBustedSting(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // 1. Heavy cinematic sub-bass impact drop (88Hz -> 26Hz)
    const subOsc = this.ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(88, now);
    subOsc.frequency.exponentialRampToValueAtTime(26, now + 0.85);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.42, now + 0.018);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    subOsc.connect(subGain);
    subGain.connect(this.sfxGain);
    subOsc.start(now);
    subOsc.stop(now + 1.3);

    // 2. Low-passed dramatic pressure whoosh
    const whoosh = this.ctx.createBufferSource();
    whoosh.buffer = this.noiseBuffer;
    const wLp = this.ctx.createBiquadFilter();
    wLp.type = 'lowpass';
    wLp.frequency.setValueAtTime(420, now);
    wLp.frequency.exponentialRampToValueAtTime(75, now + 0.95);
    const wGain = this.ctx.createGain();
    wGain.gain.setValueAtTime(0.001, now);
    wGain.gain.linearRampToValueAtTime(0.24, now + 0.04);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    whoosh.connect(wLp);
    wLp.connect(wGain);
    wGain.connect(this.sfxGain);
    whoosh.start(now, 0, 1.1);

    // 3. Crisp metallic steel handcuff ratchet double-click ("chk-chk!")
    for (const [offset, freq] of [
      [0.065, 3650],
      [0.145, 4420],
      [0.205, 5100],
    ] as const) {
      const t = now + offset;
      const clickSrc = this.ctx.createBufferSource();
      clickSrc.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq, t);
      bp.Q.setValueAtTime(5.5, t);
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.22, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
      clickSrc.connect(bp);
      bp.connect(cg);
      cg.connect(this.sfxGain);
      clickSrc.start(t, Math.random() * 0.4, 0.04);
    }

    // 4. Somber dark minor-9th low-passed film-noir brass/string swell (C2, G2, Bb2, D3, Eb3)
    const padFilter = this.ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.Q.setValueAtTime(1.4, now);
    padFilter.frequency.setValueAtTime(540, now + 0.08);
    padFilter.frequency.exponentialRampToValueAtTime(165, now + 2.35);
    const padGain = this.ctx.createGain();
    padGain.gain.setValueAtTime(0.001, now);
    padGain.gain.linearRampToValueAtTime(0.16, now + 0.24);
    padGain.gain.exponentialRampToValueAtTime(0.001, now + 2.45);
    padFilter.connect(padGain);
    padGain.connect(this.sfxGain);

    for (const hz of [65.41, 98.0, 116.54, 146.83, 155.56]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, now + 0.05);
      osc.frequency.exponentialRampToValueAtTime(hz * 0.988, now + 2.4);
      osc.connect(padFilter);
      osc.start(now + 0.05);
      osc.stop(now + 2.5);
    }
  }

  /**
   * Tier 4 Cinematic WASTED / KNOCKED OUT sting:
   * Deep slow-motion blackout sub-drop + muffled double-heartbeat + dark descending cello drone.
   */
  private playWastedSting(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // 1. Deep blackout sub-bass impact
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(74, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 1.15);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.44, now + 0.025);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 1.5);

    // 2. Slow cinematic muffled heartbeat ("lub-dub")
    for (const [offset, hz, peak] of [
      [0.32, 54, 0.22],
      [0.52, 44, 0.16],
      [1.18, 50, 0.14],
      [1.38, 41, 0.1],
    ] as const) {
      const t = now + offset;
      this.playSweep(hz, hz * 0.62, 0.16, 'sine', peak, t);
    }

    // 3. Dark low-passed descending minor cello/brass drone (D2, A2, F2)
    const droneLp = this.ctx.createBiquadFilter();
    droneLp.type = 'lowpass';
    droneLp.frequency.setValueAtTime(340, now + 0.1);
    droneLp.frequency.exponentialRampToValueAtTime(115, now + 2.4);
    const droneGain = this.ctx.createGain();
    droneGain.gain.setValueAtTime(0.001, now);
    droneGain.gain.linearRampToValueAtTime(0.15, now + 0.28);
    droneGain.gain.exponentialRampToValueAtTime(0.001, now + 2.5);
    droneLp.connect(droneGain);
    droneGain.connect(this.sfxGain);

    for (const hz of [73.42, 110.0, 87.31]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, now + 0.06);
      osc.frequency.exponentialRampToValueAtTime(hz * 0.96, now + 2.45);
      osc.connect(droneLp);
      osc.start(now + 0.06);
      osc.stop(now + 2.55);
    }
  }

  /**
   * Tier 4 Realistic Multi-Stage Car Crash Acoustics:
   * Damped heavy chassis sub-thump + staggered broadband dry sheet-metal/plastic crumple bursts
   * (zero bell-like square-wave FM ringing!) + tire bark + micro-crystalline glass scatter & debris clinks.
   */
  private playMetallicCrash(intensity: number): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const mag = Math.min(1.5, Math.max(0.35, intensity));

    // (a) Heavy damped chassis frame sub-thump (gives authentic 3,500-lb vehicle mass!)
    const thudOsc = this.ctx.createOscillator();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(108 + Math.random() * 18, now);
    thudOsc.frequency.exponentialRampToValueAtTime(26, now + 0.19);
    const thudGain = this.ctx.createGain();
    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(0.42 * mag, now + 0.008);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    thudOsc.connect(thudGain);
    thudGain.connect(this.sfxGain);
    thudOsc.start(now);
    thudOsc.stop(now + 0.26);

    // Low-end broadband body slam impulse
    this.playFilteredNoise(0.11, 210, 'lowpass', 0.34 * mag, now);

    // (b) Staggered dry sheet-metal crumple & plastic bumper crunch (saturated broadband, NOT ringing bells!)
    const crunchShaper = this.ctx.createWaveShaper();
    crunchShaper.curve = this.makeDistortionCurve(42);
    const crunchMaster = this.ctx.createGain();
    crunchMaster.gain.setValueAtTime(0.32 * mag, now);
    crunchMaster.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    crunchShaper.connect(crunchMaster);
    crunchMaster.connect(this.sfxGain);

    const crumpleStages: Array<[number, number, number, number]> = [
      [0.0, 420, 0.11, 1.0],
      [0.024, 960, 0.095, 0.85],
      [0.058, 1620, 0.12, 0.65],
      [0.098, 680, 0.14, 0.5],
    ];
    for (const [delay, centerHz, dur, amp] of crumpleStages) {
      const t = now + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(centerHz * (0.88 + Math.random() * 0.24), t);
      bp.frequency.exponentialRampToValueAtTime(centerHz * 0.58, t + dur);
      bp.Q.setValueAtTime(1.35, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(crunchShaper);
      src.start(t, Math.random() * 0.5, dur + 0.02);
    }

    // (c) Quick impact tire rubber chirp on harder collisions
    if (intensity > 0.55) {
      const tireSrc = this.ctx.createBufferSource();
      tireSrc.buffer = this.noiseBuffer;
      const tireBp = this.ctx.createBiquadFilter();
      tireBp.type = 'bandpass';
      tireBp.frequency.setValueAtTime(980, now);
      tireBp.frequency.exponentialRampToValueAtTime(620, now + 0.13);
      tireBp.Q.setValueAtTime(7.5, now);
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.09 * mag, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      tireSrc.connect(tireBp);
      tireBp.connect(tg);
      tg.connect(this.sfxGain);
      tireSrc.start(now, Math.random() * 0.3, 0.15);
    }

    // (d) Realistic crisp safety-glass scatter ticks + loose trim/hubcap rattle on asphalt
    if (intensity > 0.42) {
      const shards = intensity > 0.9 ? 11 : 6;
      for (let g = 0; g < shards; g++) {
        const gt = now + 0.03 + g * 0.026 + Math.random() * 0.02;
        const shardSrc = this.ctx.createBufferSource();
        shardSrc.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.setValueAtTime(4200 + Math.random() * 5200, gt);
        hp.Q.setValueAtTime(6.0, gt);
        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime((0.08 + Math.random() * 0.05) * mag, gt);
        sg.gain.exponentialRampToValueAtTime(0.001, gt + 0.022 + Math.random() * 0.018);
        shardSrc.connect(hp);
        hp.connect(sg);
        sg.connect(this.sfxGain);
        shardSrc.start(gt, Math.random() * 0.6, 0.05);
      }

      // 2-3 small loose metal debris bounces settling on the street
      for (let d = 0; d < 3; d++) {
        const dt = now + 0.16 + d * 0.085 + Math.random() * 0.03;
        this.playFilteredNoise(0.035, 1900 + d * 450, 'bandpass', (0.075 - d * 0.02) * mag, dt);
      }
    }
  }

  private playMeleeSwingSfx(weapon: WeaponId): void {
    if (!this.ctx) return;
    if (weapon === 'stun_baton') {
      this.playFilteredNoise(0.09, 1450, 'bandpass', 0.18);
      this.playSweep(210, 120, 0.08, 'sawtooth', 0.14);
      this.playFilteredNoise(0.07, 4200, 'highpass', 0.11, this.ctx.currentTime + 0.02);
    } else {
      this.playFilteredNoise(0.07, 750, 'bandpass', 0.14);
      this.playSweep(140, 58, 0.08, 'sine', 0.15);
    }
  }

  private playWeaponShotSfx(weapon: WeaponId): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    switch (weapon) {
      case 'pulse_pistol':
        this.playSweep(310 * jitter, 72, 0.1, 'sawtooth', 0.22);
        this.playFilteredNoise(0.09, 2100, 'bandpass', 0.2);
        break;
      case 'scatter_shotgun':
        this.playSweep(165 * jitter, 42, 0.24, 'sawtooth', 0.34);
        this.playFilteredNoise(0.22, 1150, 'lowpass', 0.32);
        this.playFilteredNoise(0.035, 3200, 'highpass', 0.14, now + 0.17);
        this.playTone(980, 0.03, 'square', 0.08, now + 0.21);
        break;
      case 'plasma_smg':
        this.playSweep(460 * jitter, 110, 0.075, 'square', 0.17);
        this.playFilteredNoise(0.065, 2500, 'bandpass', 0.16);
        break;
      case 'pulse_carbine':
        this.playSweep(360 * jitter, 68, 0.14, 'sawtooth', 0.26);
        this.playFilteredNoise(0.15, 2800, 'bandpass', 0.25);
        break;
      case 'frag_grenade':
        this.playTone(3450, 0.04, 'triangle', 0.1);
        this.playFilteredNoise(0.11, 950, 'bandpass', 0.15, now + 0.03);
        break;
      case 'emp_launcher':
        this.playSweep(940, 58, 0.32, 'sine', 0.28);
        this.playSweep(520, 140, 0.26, 'triangle', 0.16);
        break;
      default:
        this.playSweep(280, 70, 0.11, 'square', 0.18);
        break;
    }
  }

  private playNpcYelp(pitch: number, kind?: 'panic' | 'fight' | 'hit'): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    // Correct npcVoicePitch() multiplier (0.78..1.37) -> real vocal fundamental 155..320 Hz
    const mult = pitch > 10 ? pitch / 220 : Math.max(0.72, Math.min(1.48, pitch || 1.0));
    const baseHz = 215 * mult;

    const osc = this.ctx.createOscillator();
    osc.type = baseHz > 235 ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(baseHz * 1.18, now);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 0.78, now + 0.17);

    const formant1 = this.ctx.createBiquadFilter();
    formant1.type = 'bandpass';
    formant1.frequency.setValueAtTime(baseHz * 2.4, now);
    formant1.Q.setValueAtTime(2.6, now);

    const formant2 = this.ctx.createBiquadFilter();
    formant2.type = 'bandpass';
    formant2.frequency.setValueAtTime(baseHz * 4.8, now);
    formant2.Q.setValueAtTime(3.2, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(formant1);
    osc.connect(formant2);
    formant1.connect(gain);
    formant2.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);

    if (this.npcVoiceCooldown <= 0 && Math.random() < 0.58) {
      this.speakNpcReaction(mult, kind ?? 'panic');
    }
  }

  /** Occasional ambient passerby street chatter using baked neural voice clips & outdoor acoustic shaping. */
  private maybeSpeakAmbientNpcChatter(state: WorldState, rainBlend: number): boolean {
    if (
      this.muted ||
      !this.ctx ||
      !this.sfxGain ||
      this.npcVoiceCooldown > 0 ||
      this.npcClipBuffers.size === 0
    ) {
      return false;
    }

    const p = state.player;
    const activeCar = p.vehicleId
      ? state.vehicles.find((v) => v.id === p.vehicleId) ?? null
      : null;
    // Skip ambient sidewalk chatter if roaring past at highway speed
    if (activeCar && Math.abs(activeCar.speed) > 220) return false;

    let closestNpc = null;
    let closestDist = 215;
    for (const npc of state.npcs) {
      if (npc.role !== 'civilian' || npc.isIndoor || npc.state === 'flee' || npc.state === 'attack') {
        continue;
      }
      const d = Math.hypot(npc.x - p.x, npc.y - p.y);
      if (d < closestDist) {
        closestDist = d;
        closestNpc = npc;
      }
    }
    if (!closestNpc) return false;

    const isShowyCar =
      activeCar !== null &&
      (activeCar.kind === 'exotic_hyper' ||
        activeCar.kind === 'neon_coupe' ||
        activeCar.kind === 'vintage_convertible' ||
        activeCar.kind === 'cyber_truck');

    let candidates = NPC_VOICE_CLIPS.filter((c) => {
      if (state.cityId === 'lambeau_north') return c.category === 'lambeau';
      if (rainBlend > 0.35 && Math.random() < 0.55) {
        return c.category === 'rain' || c.category === (state.cityId === 'oshkosh' ? 'oshkosh' : 'leonida');
      }
      if (isShowyCar && Math.random() < 0.55) {
        return state.cityId === 'oshkosh' ? c.id === 'osh_ride' || c.category === 'car' : c.category === 'car';
      }
      return c.category === (state.cityId === 'oshkosh' ? 'oshkosh' : 'leonida');
    });

    candidates = candidates.filter((c) => this.npcClipBuffers.has(c.id));
    if (candidates.length === 0) {
      candidates = NPC_VOICE_CLIPS.filter(
        (c) => c.category !== 'panic' && c.category !== 'fight' && this.npcClipBuffers.has(c.id),
      );
    }
    if (candidates.length === 0) return false;

    let pick = candidates[Math.floor(Math.random() * candidates.length)];
    if (pick.id === this.lastNpcClipId && candidates.length > 1) {
      pick = candidates[(candidates.indexOf(pick) + 1) % candidates.length];
    }
    const buffer = this.npcClipBuffers.get(pick.id);
    if (!buffer) return false;

    this.lastNpcClipId = pick.id;
    let hash = 0;
    for (let i = 0; i < closestNpc.id.length; i++) hash = (hash * 31 + closestNpc.id.charCodeAt(i)) | 0;
    const prox = Math.max(0.28, 1 - closestDist / 220);
    const rate = 0.96 + (Math.abs(hash) % 9) * 0.01;
    this.playNpcVoiceClip(buffer, prox, false, rate);
    this.npcVoiceCooldown = Math.max(2.6, buffer.duration + 0.85);
    return true;
  }

  private speakNpcReaction(pitchMult: number, kind: 'panic' | 'fight' | 'hit'): void {
    if (
      this.muted ||
      !this.ctx ||
      !this.sfxGain ||
      this.npcVoiceCooldown > 0 ||
      this.npcClipBuffers.size === 0
    ) {
      return;
    }

    const wantCategory = kind === 'fight' ? 'fight' : 'panic';
    let candidates = NPC_VOICE_CLIPS.filter(
      (c) => c.category === wantCategory && this.npcClipBuffers.has(c.id),
    );
    if (candidates.length === 0) {
      candidates = NPC_VOICE_CLIPS.filter((c) => this.npcClipBuffers.has(c.id));
    }
    if (candidates.length === 0) return;

    let pick = candidates[Math.floor(Math.random() * candidates.length)];
    if (pick.id === this.lastNpcClipId && candidates.length > 1) {
      pick = candidates[(candidates.indexOf(pick) + 1) % candidates.length];
    }
    const buffer = this.npcClipBuffers.get(pick.id);
    if (!buffer) return;

    this.lastNpcClipId = pick.id;
    const rate = Math.max(0.95, Math.min(1.08, 0.99 + (pitchMult - 1) * 0.16));
    this.playNpcVoiceClip(buffer, 0.95, true, rate);
    this.npcVoiceCooldown = Math.max(1.45, buffer.duration + 0.35);
  }

  /** Plays a pre-baked neural NPC speech clip through warm chest EQ + distance lowpass + subtle outdoor ground reflection. */
  private playNpcVoiceClip(
    buffer: AudioBuffer,
    prox: number,
    urgent: boolean,
    playbackRate: number,
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(playbackRate, now);

    const lowWarm = this.ctx.createBiquadFilter();
    lowWarm.type = 'lowshelf';
    lowWarm.frequency.setValueAtTime(160, now);
    lowWarm.gain.setValueAtTime(2.5, now);

    const presence = this.ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.setValueAtTime(2200, now);
    presence.Q.setValueAtTime(1.1, now);
    presence.gain.setValueAtTime(2.0, now);

    const airLp = this.ctx.createBiquadFilter();
    airLp.type = 'lowpass';
    airLp.frequency.setValueAtTime(urgent ? 6400 : 4100 + prox * 2500, now);

    const vol = (urgent ? 0.86 : 0.62) * (0.45 + 0.55 * prox);
    const dryGain = this.ctx.createGain();
    dryGain.gain.setValueAtTime(vol, now);

    const echoDelay = this.ctx.createDelay(0.2);
    echoDelay.delayTime.setValueAtTime(0.048, now);
    const echoLp = this.ctx.createBiquadFilter();
    echoLp.type = 'lowpass';
    echoLp.frequency.setValueAtTime(1800, now);
    const echoGain = this.ctx.createGain();
    echoGain.gain.setValueAtTime(vol * 0.16, now);

    src.connect(lowWarm);
    lowWarm.connect(presence);
    presence.connect(airLp);
    airLp.connect(dryGain);
    dryGain.connect(this.sfxGain);

    airLp.connect(echoDelay);
    echoDelay.connect(echoLp);
    echoLp.connect(echoGain);
    echoGain.connect(this.sfxGain);

    src.start(now);
  }

  private playSubtleFootstep(volume: number, cutoffHz: number): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz + Math.random() * 45, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now, Math.random() * 0.5, 0.06);
  }

  private playRadioTunerChirp(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playFilteredNoise(0.09, 2400, 'bandpass', 0.16, now);
    this.playSweep(1400, 620, 0.07, 'sine', 0.09, now);
  }

  private playWantedEscalation(stars: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playSweep(480, 680 + stars * 60, 0.22, 'triangle', 0.16, now);
    this.playTone(1950, 0.045, 'square', 0.12, now + 0.06);
    if (stars >= 5) {
      this.playSweep(320, 960, 0.4, 'triangle', 0.18, now + 0.15);
    }
  }

  private playPoliceRadioChatter(stars: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Authentic Motorola digital walkie-talkie chirp + modulated voice cadence + "kshk!" squelch tail
    this.playTone(1200, 0.035, 'square', 0.12, now);
    this.playTone(1800, 0.035, 'square', 0.12, now + 0.038);
    const bursts = stars >= 3 ? 4 : 3;
    for (let i = 0; i < bursts; i++) {
      const t = now + 0.09 + i * 0.105;
      const formantHz = 850 + Math.random() * 850;
      this.playFilteredNoise(0.085, formantHz, 'bandpass', 0.14, t);
    }
    this.playFilteredNoise(0.065, 3600, 'highpass', 0.12, now + 0.1 + bursts * 0.105);
  }

  private triggerPoliceVoiceDispatch(stars: number, inVehicle: boolean, cityId: CityId = 'leonida_bay'): void {
    if (!this.ctx || !this.sfxGain) return;

    const stopClip =
      cityId === 'oshkosh'
        ? 'bullhorn_stop_oshkosh'
        : cityId === 'lambeau_north'
          ? 'bullhorn_stop_security'
          : 'bullhorn_stop';

    // Choose context-appropriate phrase pool (alternating between Cruiser Bullhorn & Dispatch Radio)
    let pool: string[];
    if (stars >= 5) {
      pool = this.preferBullhornNext
        ? ['bullhorn_surrounded', 'bullhorn_hands']
        : ['radio_airone', 'radio_backup'];
    } else if (stars >= 3) {
      pool = this.preferBullhornNext
        ? ['bullhorn_surrounded', stopClip, inVehicle ? 'bullhorn_pullover' : 'bullhorn_hands']
        : ['radio_spikes', 'radio_backup', 'radio_pursuit'];
    } else {
      pool = this.preferBullhornNext
        ? inVehicle
          ? ['bullhorn_pullover', 'bullhorn_stepout', stopClip]
          : [stopClip, 'bullhorn_hands']
        : ['radio_1031', 'radio_pursuit', 'radio_backup'];
    }
    this.preferBullhornNext = !this.preferBullhornNext;

    const candidates = pool.filter((id) => id !== this.lastPoliceClipId && this.policeClipBuffers.has(id));
    const chosenId =
      candidates.length > 0
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : pool.find((id) => this.policeClipBuffers.has(id));

    if (!chosenId) return;
    const buffer = this.policeClipBuffers.get(chosenId);
    const spec = POLICE_VOICE_CLIPS.find((c) => c.id === chosenId);
    if (!buffer || !spec) return;

    this.lastPoliceClipId = chosenId;
    if (spec.channel === 'radio') {
      this.playPoliceRadioClip(buffer);
    } else {
      this.playBullhornClip(buffer);
    }
  }

  /** Routes a human voice clip through authentic Motorola police radio bandpass + overdrive + static + squelch tail. */
  private playPoliceRadioClip(buffer: AudioBuffer): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // 1. Motorola digital key-up chirp
    this.playTone(1220, 0.035, 'square', 0.11, now);
    this.playTone(1840, 0.035, 'square', 0.11, now + 0.038);

    const startAt = now + 0.095;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(480, startAt);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2850, startAt);
    lp.Q.setValueAtTime(1.4, startAt);

    const drive = this.ctx.createWaveShaper();
    drive.curve = this.makeDistortionCurve(24);

    const outGain = this.ctx.createGain();
    outGain.gain.setValueAtTime(0.88, startAt);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(drive);
    drive.connect(outGain);
    outGain.connect(this.sfxGain);
    src.start(startAt);

    // 2. Subtle radio carrier hiss under the transmission + "kshk!" squelch tail at end
    this.playFilteredNoise(buffer.duration, 1950, 'bandpass', 0.028, startAt);
    this.playFilteredNoise(0.075, 3400, 'highpass', 0.13, startAt + buffer.duration);
  }

  /** Routes a commanding officer clip through a cruiser PA megaphone horn filter + clipping + street slapback echo. */
  private playBullhornClip(buffer: AudioBuffer): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // 1. Brief megaphone mic feedback chirp
    this.playSweep(1820, 2240, 0.05, 'sine', 0.12, now);
    this.playTone(980, 0.022, 'square', 0.08, now + 0.05);

    const startAt = now + 0.085;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(520, startAt);

    const hornBp = this.ctx.createBiquadFilter();
    hornBp.type = 'bandpass';
    hornBp.frequency.setValueAtTime(1480, startAt);
    hornBp.Q.setValueAtTime(1.65, startAt);

    const drive = this.ctx.createWaveShaper();
    drive.curve = this.makeDistortionCurve(52);

    const dryGain = this.ctx.createGain();
    dryGain.gain.setValueAtTime(1.05, startAt);

    // Outdoor street slapback echo 1 (115ms) & echo 2 (245ms) bouncing off city buildings!
    const delay1 = this.ctx.createDelay(0.5);
    delay1.delayTime.setValueAtTime(0.115, startAt);
    const echoLp1 = this.ctx.createBiquadFilter();
    echoLp1.type = 'lowpass';
    echoLp1.frequency.setValueAtTime(1850, startAt);
    const echoGain1 = this.ctx.createGain();
    echoGain1.gain.setValueAtTime(0.36, startAt);

    const delay2 = this.ctx.createDelay(0.5);
    delay2.delayTime.setValueAtTime(0.245, startAt);
    const echoLp2 = this.ctx.createBiquadFilter();
    echoLp2.type = 'lowpass';
    echoLp2.frequency.setValueAtTime(1350, startAt);
    const echoGain2 = this.ctx.createGain();
    echoGain2.gain.setValueAtTime(0.16, startAt);

    src.connect(hp);
    hp.connect(hornBp);
    hornBp.connect(drive);

    drive.connect(dryGain);
    dryGain.connect(this.sfxGain);

    drive.connect(delay1);
    delay1.connect(echoLp1);
    echoLp1.connect(echoGain1);
    echoGain1.connect(this.sfxGain);

    drive.connect(delay2);
    delay2.connect(echoLp2);
    echoLp2.connect(echoGain2);
    echoGain2.connect(this.sfxGain);

    src.start(startAt);
  }

  private playMusicTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startTime: number,
    cutoffHz: number,
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);

    gain.gain.setValueAtTime(0.0008, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.015);
  }

  private playDrumKick(time: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(128, time);
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.14);
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.17);
  }

  private playDrumSnare(time: number, volume: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1350, time);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(time, 0, 0.14);

    this.playMusicTone(185, 0.08, 'triangle', volume * 0.45, time, 900);
  }

  private playDrumHat(time: number, volume: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6200, time);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(time, Math.random() * 0.4, 0.05);
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startTime?: number,
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = startTime ?? this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.015);
  }

  private playSweep(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startTime?: number,
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = startTime ?? this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.015);
  }

  private playFilteredNoise(
    duration: number,
    freq: number,
    filterType: BiquadFilterType,
    volume: number,
    startTime?: number,
  ): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = startTime ?? this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, t);
    if (filterType === 'bandpass') filter.Q.setValueAtTime(1.6, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t, Math.random() * 0.5, duration + 0.02);
  }
}
