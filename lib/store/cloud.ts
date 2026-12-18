import { adherenceApi, medsApi, type MedicationDoc } from "../appwrite";
import type { CreateMedInput, RawAdherence, RawMed, Store } from "./types";

function fromDoc(d: MedicationDoc): RawMed {
  return {
    id: d.$id,
    userId: d.userId,
    name: d.name,
    // Optional since supplements can skip it; Appwrite returns null for "".
    dosage: d.dosage ?? "",
    frequency: d.frequency,
    timeHHmm: d.timeHHmm,
    times: d.times,
    timeOfDayISO: d.timeOfDayISO,
    note: d.note,
    notify: d.notify,
    kind: d.kind ?? undefined,
    asNeeded: d.asNeeded ?? undefined,
    endDate: d.endDate || undefined,
    weekdays: d.weekdays?.length ? d.weekdays : undefined,
    followUp: d.followUp ?? undefined,
    createdAt: d.createdAt ?? d.$createdAt,
  };
}

export function createCloudStore(userId: string): Store {
  return {
    kind: "cloud",
    meds: {
      async list() {
        const docs = await medsApi.listMine(userId);
        return docs.map(fromDoc);
      },
      async get(id) {
        return fromDoc(await medsApi.get(id));
      },
      async create(input: CreateMedInput) {
        const doc = await medsApi.create({ userId, ...input });
        return fromDoc(doc);
      },
      async update(id, { endDate, ...patch }) {
        // "" clears an end date; Appwrite clears an optional field with null.
        const doc = await medsApi.update(id, endDate === undefined ? patch : { ...patch, endDate: endDate || null });
        return fromDoc(doc);
      },
      async remove(id) {
        await medsApi.remove(id);
      },
    },
    adherence: {
      async listForDate(date): Promise<RawAdherence[]> {
        const docs = await adherenceApi.listForDate(userId, date);
        return docs.map((d) => ({
          medId: d.medId,
          date: d.date,
          time: d.time,
          taken: d.taken,
          takenAtISO: d.takenAtISO,
        }));
      },
      async listForWindow(from, to) {
        const docs = await adherenceApi.listForWindow(userId, from, to);
        return docs.map((d) => ({
          medId: d.medId,
          date: d.date,
          time: d.time,
          taken: d.taken,
          takenAtISO: d.takenAtISO,
        }));
      },
      async setTaken(input) {
        await adherenceApi.setTaken({ userId, ...input });
      },
    },
  };
}
