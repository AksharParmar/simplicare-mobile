// Terms of service for signed-out users (linked from the splash / sign-in / sign-up footers).
import { LegalDocument } from "../../src/components/feature/LegalDocument";
import { TERMS_OF_SERVICE_MD } from "../../src/content/terms";

export default function AuthTermsScreen() {
  return <LegalDocument title="Terms of service" markdown={TERMS_OF_SERVICE_MD} />;
}
