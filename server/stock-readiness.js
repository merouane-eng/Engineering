export function getStockReadiness() {
  return Object.freeze({
    ready: false,
    state: "blocked",
    code: "STOCK_SSO_NOT_IMPLEMENTED",
    message: "La lecture du stock reste désactivée : le broker SSO serveur et les contrôles d'accès multi-entreprises ne sont pas encore implémentés."
  });
}
