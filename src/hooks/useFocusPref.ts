import { useEffect, useState } from "react";
import { DEFAULT_FOCUS, type Focus, getSavedFocus, peekSavedFocus, subscribeFocus } from "../utils/profile-prefs";

// The user's tracking focus, live. Falls back to the medications focus until
// one is chosen.
export function useFocusPref(): Focus {
  const [focus, setFocusState] = useState<Focus | null>(peekSavedFocus);
  useEffect(() => {
    getSavedFocus().then(setFocusState);
    return subscribeFocus(setFocusState);
  }, []);
  return focus ?? DEFAULT_FOCUS;
}
