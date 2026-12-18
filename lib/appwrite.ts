// Appwrite client + config, and the medications/adherence data APIs (document-level scoped).
import { Platform } from "react-native";
import {
  Account,
  Client,
  Databases,
  Functions,
  ID,
  Permission,
  Query,
  Role,
  Storage,
  type Models,
} from "react-native-appwrite";

// IMPORTANT: each env var must be read as a static `process.env.X` literal.
// Production bundling inlines only static accesses — a dynamic lookup like
// `process.env[name]` returns undefined in release builds (this shipped a
// build with empty Appwrite config once; don't reintroduce it).
const ENV = {
  ENDPOINT: process.env.EXPO_PUBLIC_APPWRITE_ENDPOINT || "",
  PROJECT_ID: process.env.EXPO_PUBLIC_APPWRITE_PROJECT_ID || "",
  PLATFORM: process.env.EXPO_PUBLIC_APPWRITE_PLATFORM || "",
  DB_ID: process.env.EXPO_PUBLIC_APPWRITE_DB_ID || "",
  MEDS_COLLECTION_ID: process.env.EXPO_PUBLIC_APPWRITE_MEDS_COLLECTION_ID || "",
  ADHERENCE_COLLECTION_ID: process.env.EXPO_PUBLIC_APPWRITE_ADHERENCE_COLLECTION_ID || "",
  PHOTOS_BUCKET_ID: process.env.EXPO_PUBLIC_APPWRITE_PHOTOS_BUCKET_ID || "",
};

const missingCore = ["ENDPOINT", "PROJECT_ID", "PLATFORM"].filter((k) => !(ENV as Record<string, string>)[k]);
if (missingCore.length) {
  console.warn(
    `[appwrite] Missing env vars: ${missingCore
      .map((k) => `EXPO_PUBLIC_APPWRITE_${k}`)
      .join(", ")}. Add to .env.local and restart with 'npx expo start -c'.`
  );
}

export const PROJECT_ID = ENV.PROJECT_ID;

export const client = new Client();
if (ENV.ENDPOINT) client.setEndpoint(ENV.ENDPOINT);
if (ENV.PROJECT_ID) client.setProject(ENV.PROJECT_ID);
// The SDK sends `appwrite-<os>://<platform>` as the Origin, and Appwrite checks
// it against the registered Apps. iOS uses the real bundle ID. Android still
// sends the env value (com.aksharparmar.simplicare) because the Play Store build
// is registered under it; move it to the real package once that build is retired.
const IOS_BUNDLE_ID = "com.aksharp21.simplicare-mobile";
const PLATFORM_ID = Platform.OS === "ios" ? IOS_BUNDLE_ID : ENV.PLATFORM;
if (PLATFORM_ID) client.setPlatform(PLATFORM_ID);

export const account = new Account(client);
export const database = new Databases(client);
export const storage = new Storage(client);
export const functions = new Functions(client);

// Appwrite Function that reads a prescription label image and returns structured
// fields. Deployed via `appwrite push` / `create-deployment` (see appwrite.json).
export const SCAN_FUNCTION_ID = "scan-label";

// Appwrite Function backing the in-app assistant (Claude proxy). Account
// deletion is folded into this same function (POST { action: "delete-account" })
// to fit the free-tier 2-function cap.
export const CHAT_FUNCTION_ID = "chat";

export const config = {
  db: ENV.DB_ID,
  col: {
    meds: ENV.MEDS_COLLECTION_ID,
    adherence: ENV.ADHERENCE_COLLECTION_ID,
  },
  buckets: {
    photos: ENV.PHOTOS_BUCKET_ID,
  },
};

export function assertAppwriteReady() {
  const stillMissing = ["ENDPOINT", "PROJECT_ID", "PLATFORM"].filter(
    (k) => !(ENV as Record<string, string>)[k]
  );
  if (stillMissing.length) {
    throw new Error(
      `Appwrite not configured. Missing: ${stillMissing
        .map((k) => `EXPO_PUBLIC_APPWRITE_${k}`)
        .join(", ")}`
    );
  }
}

function userPerms(userId: string) {
  return [
    Permission.read(Role.user(userId)),
    Permission.update(Role.user(userId)),
    Permission.delete(Role.user(userId)),
    Permission.write(Role.user(userId)),
  ];
}

// Appwrite returns 25 documents per list call unless told otherwise, so every
// "list all of X" read pages through with a cursor until a short page comes back.
const PAGE_SIZE = 100;
const MAX_PAGES = 50;

async function listAll<T extends Models.Document>(collectionId: string, queries: string[]): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await database.listDocuments<T>(config.db, collectionId, [
      ...queries,
      Query.limit(PAGE_SIZE),
      ...(cursor ? [Query.cursorAfter(cursor)] : []),
    ]);
    out.push(...res.documents);
    if (res.documents.length < PAGE_SIZE) break;
    cursor = res.documents[res.documents.length - 1].$id;
  }
  return out;
}

// Server-shape (Appwrite document attributes).
export type MedicationDoc = Models.Document & {
  userId: string;
  name: string;
  dosage: string | null;
  frequency: string;
  timeOfDayISO: string;
  timeHHmm: string;
  times?: string[];
  createdAt: string;
  note?: string;
  notify?: boolean;
  // Personalization fields (scripts/appwrite/personalization-v1.sh). All
  // optional: older documents don't have them.
  kind?: "medication" | "supplement" | null;
  asNeeded?: boolean | null;
  endDate?: string | null;
  weekdays?: number[] | null;
  followUp?: boolean | null;
};

export const medsApi = {
  async create(input: {
    userId: string;
    name: string;
    dosage: string;
    frequency: string;
    timeOfDayISO: string;
    timeHHmm: string;
    times?: string[];
    note?: string;
    notify?: boolean;
    kind?: "medication" | "supplement";
    asNeeded?: boolean;
    endDate?: string;
    weekdays?: number[];
    followUp?: boolean;
    // Only set when migrating an existing med, so interval meds keep their
    // original cycle anchor. New meds use the current time.
    createdAt?: string;
  }): Promise<MedicationDoc> {
    assertAppwriteReady();
    if (!config.db || !config.col.meds) {
      throw new Error("Missing meds collection — set EXPO_PUBLIC_APPWRITE_DB_ID and EXPO_PUBLIC_APPWRITE_MEDS_COLLECTION_ID.");
    }
    const payload: Omit<MedicationDoc, keyof Models.Document> = {
      userId: input.userId,
      name: input.name,
      dosage: input.dosage,
      frequency: input.frequency,
      timeOfDayISO: input.timeOfDayISO,
      timeHHmm: input.timeHHmm,
      createdAt: input.createdAt ?? new Date().toISOString(),
    };
    if (input.times !== undefined) payload.times = input.times;
    if (input.note !== undefined) payload.note = input.note;
    if (input.notify !== undefined) payload.notify = input.notify;
    if (input.kind !== undefined) payload.kind = input.kind;
    if (input.asNeeded !== undefined) payload.asNeeded = input.asNeeded;
    if (input.endDate) payload.endDate = input.endDate;
    if (input.weekdays?.length) payload.weekdays = input.weekdays;
    if (input.followUp !== undefined) payload.followUp = input.followUp;

    return (await database.createDocument<MedicationDoc>(
      config.db,
      config.col.meds,
      ID.unique(),
      payload,
      userPerms(input.userId)
    ));
  },

  async update(id: string, patch: Partial<Omit<MedicationDoc, keyof Models.Document | "userId">>): Promise<MedicationDoc> {
    assertAppwriteReady();
    return (await database.updateDocument<MedicationDoc>(config.db, config.col.meds, id, patch));
  },

  async remove(id: string): Promise<void> {
    assertAppwriteReady();
    await database.deleteDocument(config.db, config.col.meds, id);
  },

  async listMine(userId: string): Promise<MedicationDoc[]> {
    assertAppwriteReady();
    if (!config.db || !config.col.meds) return [];
    return listAll<MedicationDoc>(config.col.meds, [
      Query.equal("userId", userId),
      Query.orderDesc("$createdAt"),
    ]);
  },

  async get(id: string): Promise<MedicationDoc> {
    assertAppwriteReady();
    return (await database.getDocument<MedicationDoc>(config.db, config.col.meds, id));
  },
};

// SETUP NOTE — create an `adherence` collection in Appwrite with:
//   userId    string  required
//   medId     string  required
//   date      string  required  (YYYY-MM-DD)
//   time      string  optional  (HH:mm — which dose, for per-dose tracking)
//   taken     boolean required
//   takenAtISO string optional
// Permissions: document-level, user-scoped (created by `userPerms` above).
// Set EXPO_PUBLIC_APPWRITE_ADHERENCE_COLLECTION_ID in .env.local.

export type AdherenceDoc = Models.Document & {
  userId: string;
  medId: string;
  date: string;
  time?: string;
  taken: boolean;
  takenAtISO?: string;
};

const adherenceConfigured = () => Boolean(config.db && config.col.adherence);

export const adherenceApi = {
  async listForDate(userId: string, date: string): Promise<AdherenceDoc[]> {
    if (!adherenceConfigured()) return [];
    return listAll<AdherenceDoc>(config.col.adherence, [
      Query.equal("userId", userId),
      Query.equal("date", date),
    ]);
  },

  async setTaken(input: {
    userId: string;
    medId: string;
    date: string;
    time?: string;
    taken: boolean;
  }): Promise<AdherenceDoc | null> {
    if (!adherenceConfigured()) return null;
    const existing = await database.listDocuments<AdherenceDoc>(config.db, config.col.adherence, [
      Query.equal("userId", input.userId),
      Query.equal("medId", input.medId),
      Query.equal("date", input.date),
      ...(input.time ? [Query.equal("time", input.time)] : []),
      Query.limit(1),
    ]);
    const takenAtISO = input.taken ? new Date().toISOString() : undefined;
    const data: Omit<AdherenceDoc, keyof Models.Document> = {
      userId: input.userId,
      medId: input.medId,
      date: input.date,
      taken: input.taken,
    };
    if (input.time !== undefined) data.time = input.time;
    if (takenAtISO) data.takenAtISO = takenAtISO;
    if (existing.documents[0]) {
      return await database.updateDocument<AdherenceDoc>(
        config.db,
        config.col.adherence,
        existing.documents[0].$id,
        data
      );
    }
    return await database.createDocument<AdherenceDoc>(
      config.db,
      config.col.adherence,
      ID.unique(),
      data,
      userPerms(input.userId)
    );
  },

  async listForWindow(userId: string, fromDate: string, toDate: string): Promise<AdherenceDoc[]> {
    if (!adherenceConfigured()) return [];
    return listAll<AdherenceDoc>(config.col.adherence, [
      Query.equal("userId", userId),
      Query.greaterThanEqual("date", fromDate),
      Query.lessThanEqual("date", toDate),
    ]);
  },
};

export { ID, Permission, Query, Role };
