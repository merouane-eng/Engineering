// Fichiers joints (stockage Supabase) recopiés dans Neon, pour que la bascule d'urgence garde aussi
// les documents : manuels, pièces, projets, sauvegardes. Seuls les fichiers nouveaux ou modifiés sont
// téléchargés à chaque copie. Quand Neon est la base active, l'application lit et dépose les fichiers
// dans Neon par des liens signés de courte durée ; au retour sur Supabase, les fichiers déposés
// pendant l'urgence sont renvoyés dans le stockage Supabase.
import crypto from "node:crypto";

const CHUNK = 1024 * 1024;              // morceaux de 1 Mo (requêtes Neon de taille raisonnable)
export const MAX_UPLOAD = 4 * 1024 * 1024; // limite Vercel d'une requête (4,5 Mo)

const SQL = [
  "CREATE SCHEMA IF NOT EXISTS gmao_bascule",
  `CREATE TABLE IF NOT EXISTS gmao_bascule.fichiers (
     bucket text NOT NULL, path text NOT NULL, taille bigint NOT NULL DEFAULT 0, mime text, maj text,
     a_renvoyer boolean NOT NULL DEFAULT false, depose_le timestamptz DEFAULT now(), PRIMARY KEY (bucket, path))`,
  `CREATE TABLE IF NOT EXISTS gmao_bascule.fichiers_morceaux (
     bucket text NOT NULL, path text NOT NULL, n integer NOT NULL, data bytea NOT NULL, PRIMARY KEY (bucket, path, n))`
];

const enc = p => String(p).split("/").map(encodeURIComponent).join("/");

export function createNeonFiles({ neonDb, storageFetch, secret, now = Date.now }) {
  let ready = null;
  const ensure = () => ready || (ready = (async () => { for (const s of SQL) await neonDb.raw(s); })().catch(e => { ready = null; throw e; }));

  // ---------- Liens signés (pas de session nécessaire : le lien expire après 10 min) ----------
  const sign = (action, bucket, path, exp) => crypto.createHmac("sha256", String(secret)).update([action, bucket, path, exp].join("\n")).digest("base64url");
  function link(action, bucket, path, name) {
    const exp = Math.floor(now() / 1000) + 600;
    const q = new URLSearchParams({ b: bucket, p: path, e: String(exp), s: sign(action, bucket, path, exp) });
    if (name) q.set("n", name);
    return (action === "get" ? "/api/base/fichier?" : "/api/base/fichier-envoi?") + q.toString();
  }
  function verify(action, q) {
    const exp = Number(q.e);
    if (!q.b || !q.p || !exp || exp < now() / 1000) return false;
    const want = Buffer.from(sign(action, String(q.b), String(q.p), exp)), got = Buffer.from(String(q.s || ""));
    return want.length === got.length && crypto.timingSafeEqual(want, got);
  }

  async function store(bucket, path, buffer, mime, maj, aRenvoyer) {
    await ensure();
    await neonDb.raw("DELETE FROM gmao_bascule.fichiers_morceaux WHERE bucket=$1 AND path=$2", [bucket, path]);
    for (let i = 0, n = 0; i < buffer.length || n === 0; i += CHUNK, n++)
      await neonDb.raw("INSERT INTO gmao_bascule.fichiers_morceaux (bucket,path,n,data) VALUES ($1,$2,$3,decode($4,'base64'))",
        [bucket, path, n, buffer.subarray(i, i + CHUNK).toString("base64")]);
    await neonDb.raw(`INSERT INTO gmao_bascule.fichiers (bucket,path,taille,mime,maj,a_renvoyer,depose_le) VALUES ($1,$2,$3,$4,$5,$6,now())
      ON CONFLICT (bucket,path) DO UPDATE SET taille=excluded.taille, mime=excluded.mime, maj=excluded.maj, a_renvoyer=excluded.a_renvoyer, depose_le=now()`,
      [bucket, path, buffer.length, mime || null, maj || null, Boolean(aRenvoyer)]);
  }
  async function read(bucket, path) {
    await ensure();
    const rows = await neonDb.raw("SELECT encode(data,'base64') d FROM gmao_bascule.fichiers_morceaux WHERE bucket=$1 AND path=$2 ORDER BY n", [bucket, path]);
    return Buffer.concat(rows.map(r => Buffer.from(r.d, "base64")));
  }
  async function info(bucket, path) {
    await ensure();
    const [row] = await neonDb.raw("SELECT taille, mime FROM gmao_bascule.fichiers WHERE bucket=$1 AND path=$2", [bucket, path]);
    return row || null;
  }

  // ---------- Copie Supabase → Neon (seulement ce qui a changé) ----------
  async function listBucket(bucket, prefix = "") {
    const out = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await (await storageFetch(`object/list/${bucket}`, { method: "POST",
        body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: "name", order: "asc" } }) })).json();
      for (const f of page) {
        if (f.id === null || f.id === undefined) out.push(...await listBucket(bucket, prefix + f.name + "/"));
        else out.push({ path: prefix + f.name, taille: Number(f.metadata?.size) || 0, mime: f.metadata?.mimetype || null, maj: f.updated_at || f.created_at || null });
      }
      if (page.length < 1000) return out;
    }
  }
  async function syncFromSupabase() {
    await ensure();
    const buckets = (await (await storageFetch("bucket", { method: "GET" })).json()).map(b => b.name || b.id);
    const known = new Map((await neonDb.raw("SELECT bucket, path, taille, maj, a_renvoyer FROM gmao_bascule.fichiers"))
      .map(r => [r.bucket + "\n" + r.path, r]));
    const seen = new Set(); let fichiers = 0, copies = 0, octets = 0, supprimes = 0;
    for (const bucket of buckets) {
      for (const f of await listBucket(bucket)) {
        fichiers++; const key = bucket + "\n" + f.path; seen.add(key);
        const k = known.get(key);
        if (k && !k.a_renvoyer && Number(k.taille) === f.taille && String(k.maj || "") === String(f.maj || "")) continue;
        const buffer = Buffer.from(await (await storageFetch(`object/${bucket}/${enc(f.path)}`, { method: "GET" })).arrayBuffer());
        await store(bucket, f.path, buffer, f.mime, f.maj, false);
        copies++; octets += buffer.length;
      }
    }
    // Fichiers supprimés de Supabase : retirés de Neon (sauf ceux déposés pendant une urgence, pas encore renvoyés).
    for (const [key, k] of known) if (!seen.has(key) && !k.a_renvoyer) {
      await neonDb.raw("DELETE FROM gmao_bascule.fichiers_morceaux WHERE bucket=$1 AND path=$2", [k.bucket, k.path]);
      await neonDb.raw("DELETE FROM gmao_bascule.fichiers WHERE bucket=$1 AND path=$2", [k.bucket, k.path]);
      supprimes++;
    }
    return { fichiers, copies, octets, supprimes };
  }

  // ---------- Retour : fichiers déposés dans Neon pendant l'urgence → Supabase ----------
  async function pushToSupabase(simulate) {
    await ensure();
    const rows = await neonDb.raw("SELECT bucket, path, mime FROM gmao_bascule.fichiers WHERE a_renvoyer ORDER BY depose_le");
    if (simulate) return { fichiers: rows.length, renvoyes: 0, erreurs: [] };
    let renvoyes = 0; const erreurs = [];
    for (const r of rows) {
      try {
        const body = await read(r.bucket, r.path);
        await storageFetch(`object/${r.bucket}/${enc(r.path)}`, { method: "POST", body, type: r.mime || "application/octet-stream", upsert: true });
        await neonDb.raw("UPDATE gmao_bascule.fichiers SET a_renvoyer=false WHERE bucket=$1 AND path=$2", [r.bucket, r.path]);
        renvoyes++;
      } catch (e) { erreurs.push({ fichier: r.bucket + "/" + r.path, erreur: String(e?.message || e).slice(0, 160) }); }
    }
    return { fichiers: rows.length, renvoyes, erreurs };
  }

  // Même interface que le stockage Supabase de server.js, pour un bucket donné.
  const bucket = name => ({
    signUpload: async p => link("put", name, p),
    signDownload: async (p, fileName) => link("get", name, p, fileName),
    size: async p => Number((await info(name, p))?.taille) || 0,
    remove: async paths => { await ensure(); for (const p of paths) {
      await neonDb.raw("DELETE FROM gmao_bascule.fichiers_morceaux WHERE bucket=$1 AND path=$2", [name, p]);
      await neonDb.raw("DELETE FROM gmao_bascule.fichiers WHERE bucket=$1 AND path=$2", [name, p]); } }
  });

  function registerRoutes(app, express) {
    app.get("/api/base/fichier", async (req, res) => {
      if (!verify("get", req.query)) return res.status(403).json({ error: "Lien expiré ou invalide." });
      try {
        const meta = await info(String(req.query.b), String(req.query.p));
        if (!meta) return res.status(404).json({ error: "Fichier introuvable dans la copie Neon." });
        res.setHeader("Content-Type", meta.mime || "application/octet-stream");
        res.setHeader("Cache-Control", "private, max-age=300");
        res.setHeader("Content-Disposition", (req.query.n ? "attachment" : "inline") + "; filename*=UTF-8''" + encodeURIComponent(String(req.query.n || String(req.query.p).split("/").pop())));
        const rows = await neonDb.raw("SELECT n FROM gmao_bascule.fichiers_morceaux WHERE bucket=$1 AND path=$2 ORDER BY n", [String(req.query.b), String(req.query.p)]);
        // Envoi morceau par morceau (réponse en flux : pas de limite de taille de réponse).
        for (const { n } of rows) {
          const [c] = await neonDb.raw("SELECT encode(data,'base64') d FROM gmao_bascule.fichiers_morceaux WHERE bucket=$1 AND path=$2 AND n=$3", [String(req.query.b), String(req.query.p), n]);
          res.write(Buffer.from(c.d, "base64"));
        }
        res.end();
      } catch (e) { if (!res.headersSent) res.status(503).json({ error: "Copie Neon indisponible." }); else res.end(); }
    });
    app.put("/api/base/fichier-envoi", express.raw({ type: () => true, limit: MAX_UPLOAD }), async (req, res) => {
      if (!verify("put", req.query)) return res.status(403).json({ error: "Lien expiré ou invalide." });
      try {
        const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        await store(String(req.query.b), String(req.query.p), body, req.get("content-type"), new Date().toISOString(), true);
        res.json({ Key: req.query.b + "/" + req.query.p });
      } catch (e) { res.status(503).json({ error: "Dépôt du fichier dans Neon impossible." }); }
    });
    // Fichier trop gros pour passer par le serveur pendant une urgence.
    app.use("/api/base/fichier-envoi", (err, _req, res, next) => err?.type === "entity.too.large"
      ? res.status(413).json({ error: "Pendant l'urgence (base Neon), un fichier joint est limité à 4 Mo." }) : next(err));
  }

  return { bucket, syncFromSupabase, pushToSupabase, registerRoutes, ensure, verify, link, store, read };
}
