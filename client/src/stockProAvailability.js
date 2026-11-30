export function supportsStockProTest(hostname) {
  return ["localhost", "127.0.0.1", "engineering-apk-test.vercel.app", "engineering-apk-test-essais.vercel.app"].includes(hostname) ||
    /^engineering-apk-test-[a-z0-9-]+-merouane4\.vercel\.app$/.test(hostname);
}
