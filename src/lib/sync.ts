import { db } from "./db";
import type { JournalEntry, Prayer, Reading } from "./db";
import { api, ApiError } from "./apiClient";

interface EntryRow {
    id: string;
    user_id: string;
    body: string;
    mood: string | null;
    tags: string[];
    image_urls: string[];
    created_at: string;
}

function nowIso() {
    return new Date().toISOString();
}

interface ListResponse<T> {
    rows: T[];
    complete: boolean;
}

async function deleteRemote(path: string): Promise<void> {
    try {
        await api<void>(path, { method: "delete" });
    } catch (err) {
        if (!(err instanceof ApiError) || err.status !== 404) throw err;
    }
}

async function insertEntryRemote(entry: JournalEntry): Promise<{ id: string; created_at: string }> {
    const row = await api<EntryRow>("/entries", {
        method: "post",
        data: {
            body: entry.body,
            mood: entry.mood ?? null,
            tags: entry.tags,
            image_urls: entry.image_urls ?? [],
            created_at: entry.created_at,
        },
    });

    return { id: row.id, created_at: row.created_at };
}

/** Sends unsent changes up. Failures bubble up. */
export async function pushEntries(userId: string): Promise<void> {
    // Deletes go first. Never-sent stuff skips the net; the rest gets removed online, then dropped here.
    const tombstones = await db.entries
        .where("user_id")
        .equals(userId)
        .and((e) => e.dirty === 1 && e.deleted === 1)
        .toArray();

    for (const tomb of tombstones) {
        if (tomb.remote_id) {
            await deleteRemote(`/entries/${tomb.remote_id}`);
        }
        await db.entries.delete(tomb.id!);
    }

    const pending = await db.entries
        .where("user_id")
        .equals(userId)
        .and((e) => e.dirty === 1 && e.deleted !== 1)
        .toArray();

    for (const entry of pending) {
        if (entry.remote_id) {
            try {
                await api(`/entries/${entry.remote_id}`, {
                    method: "patch",
                    data: {
                        body: entry.body,
                        mood: entry.mood ?? null,
                        tags: entry.tags,
                        image_urls: entry.image_urls ?? [],
                    },
                });

                await db.entries.update(entry.id!, {
                    dirty: 0,
                    updated_at: nowIso(),
                });
            } catch (err) {
                if (!(err instanceof ApiError) || err.status !== 404) throw err;

                // Gone online (deleted elsewhere) — re-save it so the offline edit survives.
                const fresh = await insertEntryRemote(entry);
                await db.entries.update(entry.id!, {
                    remote_id: fresh.id,
                    created_at: fresh.created_at,
                    dirty: 0,
                    updated_at: nowIso(),
                });
            }
        } else {
            const fresh = await insertEntryRemote(entry); // ← first upload
            await db.entries.update(entry.id!, {
                remote_id: fresh.id,
                created_at: fresh.created_at,
                dirty: 0,
                updated_at: nowIso(),
            });
        }
    }
}

/** Pulls the online list down. Offline edits trumps whats in DB. */
export async function pullEntries(userId: string): Promise<void> {
    const { rows, complete } = await api<ListResponse<EntryRow>>("/entries");

    for (const row of rows) {
        const local = await db.entries.where("remote_id").equals(row.id).first();
        if (local) {
            // Unsynced rows skip the download; the upload handles them.
            if (local.dirty === 1 || local.deleted === 1) continue;
            await db.entries.update(local.id!, {
                body: row.body,
                mood: row.mood ?? undefined,
                tags: row.tags ?? [],
                image_urls: row.image_urls ?? [],
                created_at: row.created_at,
                updated_at: nowIso(),
            });
        } else {
            await db.entries.add({
                remote_id: row.id,
                user_id: row.user_id,
                body: row.body,
                mood: row.mood ?? undefined,
                tags: row.tags ?? [],
                image_urls: row.image_urls ?? [],
                created_at: row.created_at,
                updated_at: nowIso(),
                dirty: 0,
                deleted: 0,
            });
        }
    }

    // Deletes from another phone come down too — except unsynced rows.
    // Only when the full list arrived, so half a list never looks like deletions.
    if (complete) {
        const remoteIds = new Set(rows.map((r) => r.id));
        const stale = await db.entries
            .where("user_id")
            .equals(userId)
            .and(
                (e) =>
                    e.remote_id != null &&
                    !remoteIds.has(e.remote_id) &&
                    e.dirty !== 1 &&
                    e.deleted !== 1,
            )
            .primaryKeys();
        if (stale.length > 0) {
            await db.entries.bulkDelete(stale);
        }
    }
}

export interface SyncResult {
    ok: boolean;
    error: string | null;
    /** True when the trip got skipped (fresh + nothing unsent). */
    skipped?: boolean;
}

/** Background syncs wait a minute between trips. Visits would cost a call
 *  each otherwise. Writes always go now; unsent stuff always goes. */
const SYNC_TTL_MS = 60_000;
const lastOk = new Map<string, number>();

function isFresh(key: string): boolean {
    return Date.now() - (lastOk.get(key) ?? 0) < SYNC_TTL_MS;
}

function markOk(key: string) {
    lastOk.set(key, Date.now());
}

export interface SyncOptions {
    /** Skips the minute wait (used after taps). */
    force?: boolean;
}

function toMessage(err: unknown): string {
    if (
        err &&
        typeof err === "object" &&
        "message" in err &&
        typeof (err as { message: unknown }).message === "string"
    ) {
        return (err as { message: string }).message;
    }
    return String(err);
}

/** Up first, then down. Never blows up. */
export async function syncEntries(userId: string, opts?: SyncOptions): Promise<SyncResult> {
    try {
        const key = `${userId}:entries`;
        const dirty = await db.entries
            .where("user_id")
            .equals(userId)
            .and((e) => e.dirty === 1)
            .count();
        if (!opts?.force && dirty === 0 && isFresh(key)) {
            return { ok: true, error: null, skipped: true };
        }
        await pushEntries(userId);
        await pullEntries(userId);
        markOk(key);
        return { ok: true, error: null };
    } catch (err) {
        const message = toMessage(err);
        console.warn("[hedraios] entries sync failed:", message, err);
        return { ok: false, error: message };
    }
}

interface PrayerRow {
    id: string;
    user_id: string;
    title: string;
    detail: string;
    status: "active" | "answered";
    created_at: string;
    answered_at: string | null;
}

async function insertPrayerRemote(prayer: Prayer): Promise<{ id: string; created_at: string }> {
    const row = await api<PrayerRow>("/prayers", {
        method: "post",
        data: {
            title: prayer.title,
            detail: prayer.detail,
            status: prayer.status,
            created_at: prayer.created_at,
        },
    });

    return { id: row.id, created_at: row.created_at };
}

/** Sends unsent changes up. Failures bubble up. */
export async function pushPrayers(userId: string): Promise<void> {
    // Deletes go first. Never-sent stuff skips the net; the rest gets
    // removed online, then dropped here.
    const tombstones = await db.prayers
        .where("user_id")
        .equals(userId)
        .and((p) => p.dirty === 1 && p.deleted === 1)
        .toArray();

    for (const tomb of tombstones) {
        if (tomb.remote_id) {
            await deleteRemote(`/prayers/${tomb.remote_id}`);
        }
        await db.prayers.delete(tomb.id!);
    }

    const pending = await db.prayers
        .where("user_id")
        .equals(userId)
        .and((p) => p.dirty === 1 && p.deleted !== 1)
        .toArray();

    for (const prayer of pending) {
        if (prayer.remote_id) {
            try {
                await api(`/prayers/${prayer.remote_id}`, {
                    method: "patch",
                    data: {
                        title: prayer.title,
                        detail: prayer.detail,
                        status: prayer.status,
                        answered_at: prayer.answered_at ?? null,
                    },
                });

                await db.prayers.update(prayer.id!, {
                    dirty: 0,
                    updated_at: nowIso(),
                });
            } catch (err) {
                if (!(err instanceof ApiError) || err.status !== 404) throw err;

                // Gone online (deleted elsewhere) — re-save it so the offline edit survives.
                const fresh = await insertPrayerRemote(prayer);
                await db.prayers.update(prayer.id!, {
                    remote_id: fresh.id,
                    created_at: fresh.created_at,
                    dirty: 0,
                    updated_at: nowIso(),
                });
            }
        } else {
            const fresh = await insertPrayerRemote(prayer);
            await db.prayers.update(prayer.id!, {
                remote_id: fresh.id,
                created_at: fresh.created_at,
                dirty: 0,
                updated_at: nowIso(),
            });
        }
    }
}

/** Pulls the online list down. Offline edits trumps whats in DB. */
export async function pullPrayers(userId: string): Promise<void> {
    const { rows, complete } = await api<ListResponse<PrayerRow>>("/prayers");

    for (const row of rows) {
        const local = await db.prayers.where("remote_id").equals(row.id).first();
        if (local) {
            // Unsynced rows skip the download; the upload handles them.
            if (local.dirty === 1 || local.deleted === 1) continue;
            await db.prayers.update(local.id!, {
                title: row.title,
                detail: row.detail,
                status: row.status,
                created_at: row.created_at,
                answered_at: row.answered_at ?? undefined,
                updated_at: nowIso(),
            });
        } else {
            await db.prayers.add({
                remote_id: row.id,
                user_id: row.user_id,
                title: row.title,
                detail: row.detail,
                status: row.status,
                created_at: row.created_at,
                answered_at: row.answered_at ?? undefined,
                updated_at: nowIso(),
                dirty: 0,
                deleted: 0,
            });
        }
    }

    // Deletes from another phone come down too — except unsynced rows.
    // Only when the full list arrived, so half a list never looks like deletions.
    if (complete) {
        const remoteIds = new Set(rows.map((r) => r.id));
        const stale = await db.prayers
            .where("user_id")
            .equals(userId)
            .and(
                (p) =>
                    p.remote_id != null &&
                    !remoteIds.has(p.remote_id) &&
                    p.dirty !== 1 &&
                    p.deleted !== 1,
            )
            .primaryKeys();
        if (stale.length > 0) {
            await db.prayers.bulkDelete(stale);
        }
    }
}

/** Up first, then down. Never blows up. */
export async function syncPrayers(userId: string, opts?: SyncOptions): Promise<SyncResult> {
    try {
        const key = `${userId}:prayers`;
        const dirty = await db.prayers
            .where("user_id")
            .equals(userId)
            .and((p) => p.dirty === 1)
            .count();
        if (!opts?.force && dirty === 0 && isFresh(key)) {
            return { ok: true, error: null, skipped: true };
        }
        await pushPrayers(userId);
        await pullPrayers(userId);
        markOk(key);
        return { ok: true, error: null };
    } catch (err) {
        const message = toMessage(err);
        console.warn("[hedraios] prayers sync failed:", message, err);
        return { ok: false, error: message };
    }
}

interface ReadingRow {
    id: string;
    user_id: string;
    date: string;
    reference: string;
    notes: string;
    image_urls: string[];
    created_at: string;
}

async function insertReadingRemote(reading: Reading): Promise<{ id: string; created_at: string }> {
    const row = await api<ReadingRow>("/readings", {
        method: "post",
        data: {
            date: reading.date,
            reference: reading.reference,
            notes: reading.notes,
            image_urls: reading.image_urls ?? [],
            created_at: reading.created_at,
        },
    });

    return { id: row.id, created_at: row.created_at };
}

/** Sends unsent changes up. Failures bubble up. */
export async function pushReadings(userId: string): Promise<void> {
    // Deletes go first. Never-sent stuff skips the net; the rest gets
    // removed online, then dropped here.
    const tombstones = await db.readings
        .where("user_id")
        .equals(userId)
        .and((r) => r.dirty === 1 && r.deleted === 1)
        .toArray();

    for (const tomb of tombstones) {
        if (tomb.remote_id) {
            await deleteRemote(`/readings/${tomb.remote_id}`);
        }
        await db.readings.delete(tomb.id!);
    }

    const pending = await db.readings
        .where("user_id")
        .equals(userId)
        .and((r) => r.dirty === 1 && r.deleted !== 1)
        .toArray();

    for (const reading of pending) {
        if (reading.remote_id) {
            try {
                await api(`/readings/${reading.remote_id}`, {
                    method: "patch",
                    data: {
                        date: reading.date,
                        reference: reading.reference,
                        notes: reading.notes,
                        image_urls: reading.image_urls ?? [],
                    },
                });

                await db.readings.update(reading.id!, {
                    dirty: 0,
                    updated_at: nowIso(),
                });
            } catch (err) {
                if (!(err instanceof ApiError) || err.status !== 404) throw err;

                // Gone online (deleted elsewhere) — re-save it so the offline edit survives.
                const fresh = await insertReadingRemote(reading);
                await db.readings.update(reading.id!, {
                    remote_id: fresh.id,
                    created_at: fresh.created_at,
                    dirty: 0,
                    updated_at: nowIso(),
                });
            }
        } else {
            const fresh = await insertReadingRemote(reading);
            await db.readings.update(reading.id!, {
                remote_id: fresh.id,
                created_at: fresh.created_at,
                dirty: 0,
                updated_at: nowIso(),
            });
        }
    }
}

/** Pulls the online list down. Offline edits trumps whats in DB. */
export async function pullReadings(userId: string): Promise<void> {
    const { rows, complete } = await api<ListResponse<ReadingRow>>("/readings");
    for (const row of rows) {
        const local = await db.readings.where("remote_id").equals(row.id).first();
        if (local) {
            // Unsynced rows skip the download; the upload handles them.
            if (local.dirty === 1 || local.deleted === 1) continue;
            await db.readings.update(local.id!, {
                date: row.date,
                reference: row.reference,
                notes: row.notes,
                image_urls: row.image_urls ?? [],
                created_at: row.created_at,
                updated_at: nowIso(),
            });
        } else {
            await db.readings.add({
                remote_id: row.id,
                user_id: row.user_id,
                date: row.date,
                reference: row.reference,
                notes: row.notes,
                image_urls: row.image_urls ?? [],
                created_at: row.created_at,
                updated_at: nowIso(),
                dirty: 0,
                deleted: 0,
            });
        }
    }

    // Deletes from another phone come down too — except unsynced rows.
    // Only when the full list arrived, so half a list never looks like deletions.
    if (complete) {
        const remoteIds = new Set(rows.map((r) => r.id));
        const stale = await db.readings
            .where("user_id")
            .equals(userId)
            .and(
                (r) =>
                    r.remote_id != null &&
                    !remoteIds.has(r.remote_id) &&
                    r.dirty !== 1 &&
                    r.deleted !== 1,
            )
            .primaryKeys();
        if (stale.length > 0) {
            await db.readings.bulkDelete(stale);
        }
    }
}

/** Up first, then down. Never blows up. */
export async function syncReadings(userId: string, opts?: SyncOptions): Promise<SyncResult> {
    try {
        const key = `${userId}:readings`;
        const dirty = await db.readings
            .where("user_id")
            .equals(userId)
            .and((r) => r.dirty === 1)
            .count();
        if (!opts?.force && dirty === 0 && isFresh(key)) {
            return { ok: true, error: null, skipped: true };
        }
        await pushReadings(userId);
        await pullReadings(userId);
        markOk(key);
        return { ok: true, error: null };
    } catch (err) {
        const message = toMessage(err);
        console.warn("[hedraios] readings sync failed:", message, err);
        return { ok: false, error: message };
    }
}
