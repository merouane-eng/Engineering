# Gestion Stock Pro dans Engineering TEST

Source autorisée : aminegounani9-ai/gestion-stock-pro, commit `0efed323d60dff1bd68517b7320ffb509dc4bf88`.

L’application Stock Pro est compilée séparément et servie sous `/stock-pro/`. Son HTML, ses feuilles de style, sa session Supabase et son service worker utilisent ce point d’entrée. L’espace Stock et Magasin d’Engineering donne accès à cette interface depuis le menu de TEST.

Depuis la racine, `npm ci` installe les deux espaces, et `npm run build` compile les deux applications. `npm run dev --workspace stock-pro` permet de charger le module localement sous `/stock-pro/`.

## Magasin opérationnel TEST

Le magasin intégré dans Engineering est activé par `VITE_STOCK_TEST_SHARED=1`. Une connexion PostgreSQL TLS côté serveur utilise le rôle `engineering_stock_test`, limité à la table privée `stock_pro_private.engineering_test_workspace`. `STOCK_TEST_DATABASE_URL` et `SESSION_SECRET` doivent être configurés dans la prévisualisation Vercel de `develop/apk-web-test`. Les API de ce magasin recalculent les permissions Engineering et sont limitées aux hôtes TEST.

Les utilisateurs autorisés à Stock et Machines voient leurs propres demandes et peuvent en saisir pour leurs équipements. Les administrateurs peuvent traiter les demandes, valider la distribution et enregistrer les paramètres partagés. Chaque opération verrouille l’état du magasin, valide sa révision et conserve le compte Engineering à l’origine de l’action.

Le magasin est initialisé depuis la copie isolée de Sophal SPA. Les anciennes demandes restent disponibles comme historique. Les états d’essai locaux du navigateur restent distincts du magasin partagé. L’application source servie sous `/stock-pro/` conserve le design d’origine et son ancien parcours de consultation séparé.

## Dépendances de la migration

L’inventaire de référence se trouve dans `upstream/supabase`, hors du dossier de migrations Engineering. Le dépôt source contient des migrations incrémentales qui dépendent d’objets préexistants, dont `companies`, `company_members`, `products`, `warehouses`, `projects`, `stock_movements` et des fonctions privées d’accès. La définition complète doit venir du projet Supabase source. Les migrations de départ utilisent le schéma `public` et les identifiants Supabase Auth du projet source.

Le schéma de destination doit être validé avec ses relations, index, politiques par entreprise et fonctions transactionnelles. L’import doit conserver les identifiants métier, mapper les utilisateurs aux comptes autorisés de destination et vérifier les écritures de stock avec les permissions de TEST. Les authentifiants, sessions et invitations sont gérés par Supabase Auth. Les fonctions Edge source dépendent de ce projet et doivent être adaptées à la destination avant leur activation.
