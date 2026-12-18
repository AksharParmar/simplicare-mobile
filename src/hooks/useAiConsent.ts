import { useEffect, useState } from "react";
import { type AiConsent, getAiConsent, peekAiConsent, subscribeAiConsent } from "../utils/ai-consent";

// The current AI data-sharing choice, kept live across screens.
export function useAiConsent(): AiConsent {
  const [consent, setConsent] = useState<AiConsent>(() => peekAiConsent() ?? "unset");
  useEffect(() => {
    getAiConsent().then(setConsent);
    return subscribeAiConsent(setConsent);
  }, []);
  return consent;
}
