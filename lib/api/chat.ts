import { CHAT_FUNCTION_ID, functions } from "../appwrite";
import { classifyCloudError, type CloudFnError } from "./cloud-errors";
import type { Medication } from "./medications";

export type ChatRole = "user" | "assistant";
export type ChatMessage = { role: ChatRole; content: string };

// Compact med context the assistant uses as ground truth.
function medsPayload(meds: Medication[]) {
  return meds.map((m) => ({
    name: m.name,
    dosage: m.dosage,
    frequency: m.freq,
    times: m.asNeeded ? [] : m.times,
    kind: m.kind,
    asNeeded: m.asNeeded,
    endDate: m.endDate,
  }));
}

export type ChatResult = { reply: string } | { error: CloudFnError };

/**
 * Send the conversation to the `chat` Appwrite Function. Never throws: returns
 * the reply, or why it failed so the UI can show a matching message.
 */
export async function sendChat(messages: ChatMessage[], meds: Medication[]): Promise<ChatResult> {
  try {
    const execution = await functions.createExecution(
      CHAT_FUNCTION_ID,
      JSON.stringify({ messages, meds: medsPayload(meds) }),
      false // synchronous
    );
    let parsed: { reply?: string; _error?: string; reason?: string } = {};
    try {
      parsed = JSON.parse(execution.responseBody || "{}");
    } catch {
      /* non-JSON body: treated as a failure below */
    }
    if (execution.responseStatusCode >= 400 || parsed._error || !parsed.reply) {
      return { error: classifyCloudError(execution.responseStatusCode, parsed) };
    }
    return { reply: parsed.reply };
  } catch {
    return { error: "failed" };
  }
}
