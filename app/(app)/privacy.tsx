// In-app privacy-policy viewer (renders src/content/privacy).
import { LegalDocument } from "../../src/components/feature/LegalDocument";
import { PRIVACY_POLICY_MD } from "../../src/content/privacy";

export default function PrivacyScreen() {
  return <LegalDocument title="Privacy policy" markdown={PRIVACY_POLICY_MD} />;
}
