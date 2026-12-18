import { storage } from "../src/utils/storage";
import { medsApi } from "./appwrite";
import { createCloudStore } from "./store/cloud";
import { createLocalStore } from "./store/local";

const LOCAL_MEDS_KEY = "meds:local";
const LOCAL_ADHERENCE_KEY = "adherence:local";
const LOCAL_USER_NAME_KEY = "local-user-name";

export type MigrationResult = {
  medsMigrated: number;
  adherenceMigrated: number;
  partial: boolean;
};

/**
 * Copies everything from the local store into the cloud under the given
 * userId. Safe to call when the local store is empty (returns null).
 *
 * Each med is copied with its dose times, original creation date (the anchor
 * for "every N days" schedules) and its per-dose adherence history. A med is
 * removed from the local store only after it was copied, so a failure partway
 * (e.g. a network drop) leaves the remaining meds on the device instead of
 * losing them; `partial` is true in that case.
 */
export async function migrateLocalToCloud(cloudUserId: string): Promise<MigrationResult | null> {
  const localMedsRaw = await storage.get<unknown>(LOCAL_MEDS_KEY, []);
  if (!Array.isArray(localMedsRaw) || localMedsRaw.length === 0) return null;

  const localStore = createLocalStore();
  const cloudStore = createCloudStore(cloudUserId);

  const localMeds = await localStore.meds.list();
  // Use a window wide enough to capture all dated adherence the local store has.
  const allAdherence = await localStore.adherence.listForWindow("0000-01-01", "9999-12-31");
  let medsMigrated = 0;
  let adherenceMigrated = 0;
  let partial = false;

  for (const m of localMeds) {
    let newMedId: string;
    try {
      const created = await medsApi.create({
        userId: cloudUserId,
        name: m.name,
        dosage: m.dosage,
        frequency: m.frequency,
        timeHHmm: m.timeHHmm,
        times: m.times,
        timeOfDayISO: m.timeOfDayISO,
        note: m.note,
        notify: m.notify,
        kind: m.kind,
        asNeeded: m.asNeeded,
        endDate: m.endDate,
        weekdays: m.weekdays,
        followUp: m.followUp,
        createdAt: m.createdAt,
      });
      newMedId = created.$id;
      medsMigrated++;
    } catch (err) {
      // Leave this med (and its history) in local storage.
      partial = true;
      if (__DEV__) console.warn("[migration] med failed", m.name, err);
      continue;
    }

    for (const a of allAdherence) {
      if (a.medId !== m.id) continue;
      const write = () =>
        cloudStore.adherence.setTaken({ medId: newMedId, date: a.date, time: a.time, taken: a.taken });
      try {
        // One retry: the med is already in the cloud, so a dropped record
        // can't be recovered by re-running the migration later.
        await write().catch(write);
        if (a.taken) adherenceMigrated++;
      } catch (err) {
        partial = true;
        if (__DEV__) console.warn("[migration] adherence failed", a.medId, a.date, err);
      }
    }

    // The med now lives in the cloud; drop it (and its adherence) locally.
    await localStore.meds.remove(m.id);
  }

  // Keep the guest name while anything is still stored locally, so the
  // leftover meds still belong to the same guest profile.
  if (!partial) {
    await storage.set(LOCAL_MEDS_KEY, []);
    await storage.set(LOCAL_ADHERENCE_KEY, {});
    await storage.set(LOCAL_USER_NAME_KEY, "");
  }

  return { medsMigrated, adherenceMigrated, partial };
}
