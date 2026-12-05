# Correctifs de durcissement — 2 décembre 2026

Branche : `feature/gestion-stock-integration`  
Commit : `269ffeb299f5642a5e11c3be123174f1796d7bd0`

## Changements appliqués

1. `GET /api/health` ne renvoie plus le chemin local de la base de données. La réponse est limitée à `{ ok: true }` et marquée `Cache-Control: no-store`.
2. `GET /api/supabase/status` exige désormais une session Engineering valide (`requireAuth`). Cette route révélait auparavant, sans authentification, des informations sur la disponibilité de tables Supabase.

Ces changements réduisent la divulgation d'informations opérationnelles. Ils ne corrigent pas les problèmes d'identité SSO, de stockage éphémère, de révocation de session ou d'accès Supabase au nom de l'utilisateur.

## Vérification après commit

- GitHub Actions : aucun run PR associé au commit n'est encore remonté au moment du contrôle.
- Vercel : statuts `engineering-1rb3` et `engineering-apk-test` encore `pending`.
- La connexion Vercel disponible ne trouve pas de projet Preview lié à ce dépôt/commit ; aucun nouveau lien Preview n'est donc confirmé.
- Aucun déploiement Production, aucune modification du Worker Cloudflare et aucune écriture Supabase n'ont été effectués.

## Risques encore ouverts — NO-GO SSO / stock réel

- Secret HMAC de session avec valeur de repli non sûre.
- Logout non révocable de façon fiable entre instances.
- Jeton Engineering de 12 h non adapté à un échange SSO.
- Appels REST Supabase utilisant la clé anon comme Bearer au lieu d'une identité utilisateur Supabase.
- SQLite `sql.js` sous `/tmp` sur Vercel : données éphémères/non partagées.
- Absence d'identité mapping approuvée Engineering ↔ Supabase Auth ↔ entreprise.
- Absence d'API d'intégration stock réellement implémentée et testée.

## Étapes suivantes obligatoires

1. Choisir et provisionner un stockage durable pour Engineering.
2. Configurer un secret de session aléatoire dans le gestionnaire de secrets du bon environnement, puis retirer le fallback sans provoquer d'arrêt imprévu.
3. Définir un registre partagé de sessions/révocations.
4. Faire approuver le mapping des identités et le broker SSO.
5. Implémenter et tester une première API strictement en lecture seule.
6. Valider RLS, permissions, scopes multi-entreprises et audit avant les écritures de stock.
