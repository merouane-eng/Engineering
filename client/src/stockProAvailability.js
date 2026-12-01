export const STOCK_PRO_TEST_ORIGIN = "https://engineering-apk-test-essais.vercel.app";

export function supportsStockProTest(hostname) {
  return ["localhost", "127.0.0.1", "engineering-apk-test.vercel.app", new URL(STOCK_PRO_TEST_ORIGIN).hostname].includes(hostname) ||
    /^engineering-apk-test-[a-z0-9-]+-merouane4\.vercel\.app$/.test(hostname);
}
