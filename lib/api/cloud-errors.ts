// Why a call to one of our Appwrite Functions (chat, scan-label) failed, so the
// UI can say something more useful than "try again".
export type CloudFnError = "unverified" | "rate_limited" | "unavailable" | "failed";

// Maps a function execution's status/body onto a CloudFnError.
export function classifyCloudError(status: number, body: { _error?: string; reason?: string }): CloudFnError {
  if (body._error === "email_unverified") return "unverified";
  if (body._error === "rate_limited" && status === 429) return "rate_limited";
  if (status === 503 || body._error === "unavailable") return "unavailable";
  return "failed";
}

export function cloudErrorMessage(err: CloudFnError, what: string): string {
  switch (err) {
    case "unverified":
      return `Verify your email to use ${what}. Check your inbox for the link.`;
    case "rate_limited":
      return `You've reached the limit for ${what} for now. Try again a little later.`;
    case "unavailable":
      return `${what.charAt(0).toUpperCase()}${what.slice(1)} is temporarily unavailable. Try again in a minute.`;
    default:
      return "Sorry, something went wrong. Check your connection and try again.";
  }
}

// ---------------------------------------------------------------------------
// Account (Appwrite auth) errors. Appwrite's messages are written for
// developers ("Invalid `url` param: Invalid URI. Register your new client…"),
// so only the few that make sense to a person are passed through in our own
// words; everything else gets a calm, action-specific fallback. The raw error
// is logged in development only.

export type AuthAction = "sign-in" | "sign-up" | "reset" | "verify";

const AUTH_FALLBACK: Record<AuthAction, string> = {
  "sign-in": "We couldn't sign you in right now. Please try again later.",
  "sign-up": "We couldn't create your account right now. Please try again later.",
  reset: "We couldn't send the reset email right now. Please try again later.",
  verify: "We couldn't send the verification email right now. Please try again later.",
};

const NETWORK = "Can't reach SimpliCare right now. Check your connection and try again.";
const WEAK_PASSWORD =
  "That password isn't allowed. Choose a stronger one that doesn't include your name or email.";

function errorParts(err: unknown): { message: string; code: number; type: string } {
  const e = (err && typeof err === "object" ? err : {}) as {
    message?: unknown;
    code?: unknown;
    type?: unknown;
  };
  return {
    message: typeof e.message === "string" ? e.message : "",
    code: typeof e.code === "number" ? e.code : 0,
    type: typeof e.type === "string" ? e.type : "",
  };
}

export function authErrorMessage(err: unknown, action: AuthAction): string {
  const { message, code, type } = errorParts(err);
  if (__DEV__) console.warn(`[auth] ${action} failed:`, type || code || "", message || err);

  switch (type) {
    case "user_invalid_credentials":
      return "Invalid credentials. Please check the email and password.";
    case "user_already_exists":
    case "user_email_already_exists":
      return "An account with this email already exists. Try signing in instead.";
    case "user_blocked":
      return "This account has been disabled. Contact support for help.";
    case "user_not_found":
      return action === "reset"
        ? "We couldn't find an account with that email."
        : AUTH_FALLBACK[action];
    case "user_password_mismatch":
      return "Passwords don't match.";
    case "password_recently_used":
    case "password_personal_data":
    case "user_password_personal_data":
      return WEAK_PASSWORD;
    case "general_rate_limit_exceeded":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "general_argument_invalid":
      // Only the user's own input is worth pointing at; a bad redirect URL or
      // other setup problem falls through to the friendly fallback.
      if (/`email`/.test(message)) return "Please enter a valid email address.";
      if (/`password`/.test(message)) return WEAK_PASSWORD;
      break;
  }

  if (code === 429) return "Too many attempts. Please wait a few minutes and try again.";
  // The SDK reports fetch failures (offline, DNS, TLS) with no HTTP status.
  if (code === 0 && /network|fetch|timed? ?out|offline/i.test(message)) return NETWORK;
  if (code >= 500) return "SimpliCare is having trouble right now. Please try again in a few minutes.";
  return AUTH_FALLBACK[action];
}
