// Privacy policy for signed-out users (linked from the splash / sign-in / sign-up footers).
import { LegalDocument } from "../../src/components/feature/LegalDocument";
import { PRIVACY_POLICY_MD } from "../../src/content/privacy";

export default function AuthPrivacyScreen() {
  return <LegalDocument title="Privacy policy" markdown={PRIVACY_POLICY_MD} />;
}
