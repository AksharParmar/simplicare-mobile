// One-time permission to share data with the third-party AI (App Store
// Guideline 5.1.2(i)). The assistant sends the user's question plus their
// medication & supplement list, and the label scanner sends the photo, to
// Anthropic's Claude via our Appwrite Functions. Nothing goes out until the
// user taps "Allow" on AiConsentSheet.
//
// The decision is stored with the policy version it was given for. Bump
// AI_CONSENT_VERSION when what's shared (or who it's shared with) changes, and
// everyone is asked again.
import { storage } from "./storage";

export const AI_CONSENT_VERSION = 1;

// "unset" = never asked for the current version.
export type AiConsent = "granted" | "declined" | "unset";

type Stored = { version: number; granted: boolean; decidedAt: string };

const KEY_AI_CONSENT = "prefs.ai-consent";

// In-memory mirror so screens render the right state on their first frame and
// a change made elsewhere (e.g. revoking in Settings) reaches open screens.
// undefined = not read from storage yet.
let cache: AiConsent | undefined;
const listeners = new Set<(c: AiConsent) => void>();

function toConsent(s: Stored | null): AiConsent {
  if (!s || s.version !== AI_CONSENT_VERSION) return "unset";
  return s.granted ? "granted" : "declined";
}

function publish(c: AiConsent) {
  cache = c;
  listeners.forEach((l) => l(c));
}

export async function getAiConsent(): Promise<AiConsent> {
  if (cache === undefined) {
    const stored = await storage.get<Stored | null>(KEY_AI_CONSENT, null);
    // A decision made while the read was in flight wins.
    if (cache === undefined) cache = toConsent(stored);
  }
  return cache;
}

export function peekAiConsent(): AiConsent | undefined {
  return cache;
}

export async function setAiConsent(granted: boolean): Promise<void> {
  publish(granted ? "granted" : "declined");
  await storage.set<Stored>(KEY_AI_CONSENT, {
    version: AI_CONSENT_VERSION,
    granted,
    decidedAt: new Date().toISOString(),
  });
}

// Withdraws permission. Stored as a decline (not cleared) so the sheet doesn't
// pop up again on its own; the user can opt back in from the assistant or
// scanner.
export async function revokeAiConsent(): Promise<void> {
  await setAiConsent(false);
}

export function subscribeAiConsent(listener: (c: AiConsent) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
