# Engineering GMAO — règles de travail

## Production et test

- **Production** : https://engineering-1rb3.vercel.app (projet Vercel `engineering-1rb3`). Utilisée par l'équipe.
- **Test** : branche Git `test`, URL fixe https://engineering-1rb3-test.vercel.app (déploiement Preview du même projet Vercel).
- Toute modification se fait d'abord sur la branche `test` (ou une branche partant de `test`), puis est vérifiée sur l'URL de test.
- **Rien n'est publié en production sans l'accord explicite de Merouane.** La mise en production se fait dans le même projet Vercel `engineering-1rb3`, pour que l'équipe reçoive la mise à jour automatiquement.

## Base Supabase partagée (test = prod)

Le test et la production utilisent **la même base Supabase**. Le test peut lire et modifier les données,
mais les changements de structure doivent rester **additifs et rétro-compatibles** :

Autorisé :
- Ajouter une table, une vue, une fonction RPC ou un index.
- Ajouter une colonne **nullable** ou avec une valeur par défaut.
- Modifier ou ajouter des données (avec prudence : ce sont les données réelles de l'équipe).

Interdit sans accord explicite de Merouane :
- Supprimer ou renommer une table, une colonne, une vue ou une fonction utilisée par la production.
- Changer le type d'une colonne existante, ajouter `NOT NULL` ou une contrainte qui ferait échouer les écritures de la production.
- Supprimer en masse, vider (`TRUNCATE`) ou réinitialiser des tables.
- Modifier une fonction RPC existante de façon incompatible (signature ou résultat) : créer plutôt une nouvelle fonction.

Le code de test doit continuer à fonctionner avec l'ancienne structure, et le code de production doit continuer
à fonctionner avec la nouvelle. Une colonne devenue inutile n'est supprimée qu'après la mise en production,
et seulement avec accord.

## Autres règles permanentes

- Ne pas réactiver le module SOP sans demande explicite.
- Conserver la colonne historique `unite`. Ne pas réintroduire le champ Groupe.
- Détails complets : voir `docs/ENVIRONNEMENT-TEST.md`.
- Identité **SOPHAL GMAO** et design system centralisé : couleurs uniquement via les jetons `--apx-*`
  (`client/src/theme/apex.css`, `apexShell.css`). Voir `docs/DESIGN-SYSTEM-SOPHAL-APEX.md`.
