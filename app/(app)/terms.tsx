// In-app terms-of-service viewer (renders src/content/terms).
import { LegalDocument } from "../../src/components/feature/LegalDocument";
import { TERMS_OF_SERVICE_MD } from "../../src/content/terms";

export default function TermsScreen() {
  return <LegalDocument title="Terms of service" markdown={TERMS_OF_SERVICE_MD} />;
}
