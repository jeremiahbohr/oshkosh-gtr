/**
 * SaveClient — Deep client persistence facade hiding transport & fallback details.
 *
 * Primary backend: Local Node/SQLite service (`/api/saves`).
 * Fallback backend: Browser IndexedDB (automatically used if the local server isn't running,
 * defining offline save errors out of existence).
 */

import type { SaveSlotSummary, SaveSnapshot } from '../shared/types';

const IDB_NAME = 'neon-vice-jon-jon-saves';
const IDB_STORE = 'slots';
const IS_STATIC_HOST =
  typeof import.meta !== 'undefined' &&
  (import.meta.env?.VITE_STATIC_HOST === '1' || import.meta.env?.VITE_STATIC_HOST === 'true');

export interface ExportedSaveFile {
  format: 'oshkosh-gtr-save';
  version: 1;
  exportedAt: string;
  snapshot: SaveSnapshot;
}

export function serializeSaveFile(snapshot: SaveSnapshot): string {
  const payload: ExportedSaveFile = {
    format: 'oshkosh-gtr-save',
    version: 1,
    exportedAt: new Date().toISOString(),
    snapshot,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseSaveFile(rawJson: string): SaveSnapshot | null {
  try {
    const parsed = JSON.parse(rawJson) as { format?: unknown; snapshot?: unknown } | SaveSnapshot;
    if (!parsed || typeof parsed !== 'object') return null;
    const candidate =
      'snapshot' in parsed && parsed.snapshot && typeof parsed.snapshot === 'object'
        ? (parsed.snapshot as Partial<SaveSnapshot>)
        : (parsed as Partial<SaveSnapshot>);

    const p = candidate.player as Partial<SaveSnapshot['player']> | undefined;
    const stats = candidate.stats as Partial<SaveSnapshot['stats']> | undefined;
    if (
      !p ||
      typeof p.x !== 'number' ||
      !Number.isFinite(p.x) ||
      typeof p.y !== 'number' ||
      !Number.isFinite(p.y) ||
      typeof p.cash !== 'number' ||
      !Number.isFinite(p.cash) ||
      typeof p.health !== 'number' ||
      !Number.isFinite(p.health) ||
      !stats ||
      typeof stats.playTimeSec !== 'number' ||
      typeof candidate.savedAt !== 'string'
    ) {
      return null;
    }

    return candidate as SaveSnapshot;
  } catch {
    return null;
  }
}

export class SaveClient {
  private sqliteAvailable: boolean | null = null;

  async getBackendStatus(): Promise<'sqlite' | 'indexeddb'> {
    if (IS_STATIC_HOST) {
      this.sqliteAvailable = false;
      return 'indexeddb';
    }
    try {
      const res = await fetch('/api/health', { signal: AbortSignal.timeout(1200) });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json()) as { ok?: boolean; backend?: string };
        if (data?.ok === true && data?.backend === 'sqlite') {
          this.sqliteAvailable = true;
          return 'sqlite';
        }
      }
    } catch {
      // Fall through cleanly to IndexedDB
    }
    this.sqliteAvailable = false;
    return 'indexeddb';
  }

  async listSlots(): Promise<SaveSlotSummary[]> {
    const backend = await this.getBackendStatus();
    if (backend === 'sqlite') {
      try {
        const res = await fetch('/api/saves');
        if (res.ok) {
          const data = (await res.json()) as { slots: SaveSlotSummary[] };
          return data.slots;
        }
      } catch {
        this.sqliteAvailable = false;
      }
    }
    return this.idbListSlots();
  }

  async saveSlot(slotId: string, snapshot: SaveSnapshot): Promise<SaveSlotSummary> {
    if (this.sqliteAvailable === null) {
      await this.getBackendStatus();
    }

    if (this.sqliteAvailable) {
      try {
        const res = await fetch(`/api/saves/${encodeURIComponent(slotId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ snapshot }),
        });
        if (res.ok) {
          const data = (await res.json()) as { summary: SaveSlotSummary };
          // Also mirror locally as an extra safety net
          await this.idbPutSlot(slotId, snapshot).catch(() => undefined);
          return data.summary;
        }
      } catch {
        this.sqliteAvailable = false;
      }
    }

    return this.idbPutSlot(slotId, snapshot);
  }

  async loadSlot(slotId: string): Promise<SaveSnapshot | null> {
    if (this.sqliteAvailable === null) {
      await this.getBackendStatus();
    }

    if (this.sqliteAvailable) {
      try {
        const res = await fetch(`/api/saves/${encodeURIComponent(slotId)}`);
        if (res.ok) {
          const data = (await res.json()) as { snapshot: SaveSnapshot };
          return data.snapshot;
        }
      } catch {
        this.sqliteAvailable = false;
      }
    }

    return this.idbGetSlot(slotId);
  }

  async deleteSlot(slotId: string): Promise<void> {
    if (this.sqliteAvailable) {
      await fetch(`/api/saves/${encodeURIComponent(slotId)}`, { method: 'DELETE' }).catch(
        () => undefined,
      );
    }
    await this.idbDeleteSlot(slotId).catch(() => undefined);
  }

  private openIdb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'slotId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  private async idbListSlots(): Promise<SaveSlotSummary[]> {
    const db = await this.openIdb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const rows = (req.result as Array<{ slotId: string; snapshot: SaveSnapshot }>) || [];
        const summaries: SaveSlotSummary[] = rows
          .map(({ slotId, snapshot }) => ({
            slotId,
            slotName: snapshot.slotName || slotId,
            playerName: snapshot.player?.name?.trim() || 'Player',
            updatedAt: snapshot.savedAt,
            playTimeSec: snapshot.stats.playTimeSec,
            cash: Math.round(snapshot.player.cash),
            district: snapshot.currentDistrict,
            missionsCompleted: snapshot.stats.missionsCompleted,
            backend: 'indexeddb' as const,
          }))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        resolve(summaries);
      };
      req.onerror = () => reject(req.error);
    });
  }

  private async idbPutSlot(slotId: string, snapshot: SaveSnapshot): Promise<SaveSlotSummary> {
    const db = await this.openIdb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({ slotId, snapshot });
      tx.oncomplete = () =>
        resolve({
          slotId,
          slotName: snapshot.slotName || slotId,
          playerName: snapshot.player?.name?.trim() || 'Player',
          updatedAt: snapshot.savedAt,
          playTimeSec: snapshot.stats.playTimeSec,
          cash: Math.round(snapshot.player.cash),
          district: snapshot.currentDistrict,
          missionsCompleted: snapshot.stats.missionsCompleted,
          backend: 'indexeddb',
        });
      tx.onerror = () => reject(tx.error);
    });
  }

  private async idbGetSlot(slotId: string): Promise<SaveSnapshot | null> {
    const db = await this.openIdb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(slotId);
      req.onsuccess = () => {
        const row = req.result as { snapshot: SaveSnapshot } | undefined;
        resolve(row?.snapshot ?? null);
      };
      req.onerror = () => reject(req.error);
    });
  }

  private async idbDeleteSlot(slotId: string): Promise<void> {
    const db = await this.openIdb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(slotId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
