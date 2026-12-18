import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../lib/auth-context";
import { loadProfilePhoto, setProfilePhoto } from "../../lib/photo-service";

// One photo shared by every screen that shows it (Home header, You page), so a
// change on one shows up on the others straight away instead of on next focus.
type Shared = { userId: string | null; uri: string | null };
let shared: Shared = { userId: null, uri: null };
const listeners = new Set<(s: Shared) => void>();

function publish(next: Shared) {
  shared = next;
  listeners.forEach((l) => l(next));
}

export function useProfilePhoto() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [uri, setUri] = useState<string | null>(
    shared.userId === userId ? shared.uri : null
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onChange = (s: Shared) => {
      if (s.userId === userId) setUri(s.uri);
    };
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, [userId]);

  const refresh = useCallback(async () => {
    if (!user) {
      setUri(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      publish({ userId: user.id, uri: await loadProfilePhoto(user) });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const save = useCallback(
    async (next: string | null) => {
      if (!user) return;
      setSaving(true);
      try {
        publish({ userId: user.id, uri: await setProfilePhoto(user, next) });
      } finally {
        setSaving(false);
      }
    },
    [user]
  );

  return { uri, loading, saving, save, refresh };
}
