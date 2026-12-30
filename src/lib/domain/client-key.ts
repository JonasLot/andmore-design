// A client is identified by its normalized name. Pure module, so the repository, the services and the tests share it.

/** Before December 2026 letters outside a–z were dropped, so “Bø AS” and “Bå AS” became the same client. Kept for the migration. */
export function legacyClientKey(name: string | null): string {
  return (name ?? "client").trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
}

/** Æ, ø and å get their own spelling and other accents fall back to the base letter, so different names stay different clients. */
export function clientKey(name: string | null): string {
  const spelled = (name ?? "client").normalize("NFC").toLowerCase().replace(/æ/g, "ae").replace(/ø/g, "oe").replace(/å/g, "aa");
  return legacyClientKey(spelled.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
}
