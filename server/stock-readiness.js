const SOPHAL_COMPANY_ID = "496c6d2b-df22-4859-af96-48196b0a39c3";

export function getStockReadiness(env = process.env) {
  const callbackValue = String(env.STOCK_PRO_SSO_CALLBACK_URL || "").trim();
  let callbackValid = false;
  try {
    const callback = new URL(callbackValue);
    callbackValid = callback.protocol === "https:" && callback.hostname.endsWith(".vercel.app");
  } catch {
    callbackValid = false;
  }

  const checks = {
    engineeringDatabase: Boolean(env.SUPABASE_URL && env.ENGINEERING_DB_SERVICE_ROLE_KEY),
    stockProServerKey: Boolean(env.STOCK_PRO_SERVICE_ROLE_KEY),
    sharedSsoSecret: typeof env.ENGINEERING_SSO_SHARED_SECRET === "string" &&
      env.ENGINEERING_SSO_SHARED_SECRET.length >= 32,
    stockProCallback: callbackValid
  };
  const missing = Object.entries(checks)
    .filter(([, configured]) => !configured)
    .map(([name]) => name);

  if (missing.length) {
    return Object.freeze({
      ready: false,
      state: "blocked",
      code: "STOCK_SSO_CONFIGURATION_INCOMPLETE",
      checks,
      missing,
      companyId: SOPHAL_COMPANY_ID,
      message: "La passerelle SSO est implémentée, mais une ou plusieurs variables serveur nécessaires sont absentes ou invalides. Vérifiez la configuration Vercel Preview."
    });
  }

  return Object.freeze({
    ready: true,
    state: "ready",
    code: "STOCK_SSO_SERVER_CONFIGURED",
    checks,
    missing: [],
    companyId: SOPHAL_COMPANY_ID,
    message: "La passerelle SSO serveur est configurée. L'accès reste limité à SOPHAL et aux modules et dépôts attribués par un administrateur Engineering."
  });
}
