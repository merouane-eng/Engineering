# Gestion Stock Pro dans Engineering TEST

Source autorisée : aminegounani9-ai/gestion-stock-pro, commit `0efed323d60dff1bd68517b7320ffb509dc4bf88`.

L’application Stock Pro est compilée séparément et servie sous `/stock-pro/`. Son HTML, ses feuilles de style, sa session Supabase et son service worker utilisent ce point d’entrée. L’espace Stock et Magasin d’Engineering donne accès à cette interface depuis le menu de TEST.

Depuis la racine, `npm ci` installe les deux espaces, et `npm run build` compile les deux applications. `npm run dev --workspace stock-pro` permet de charger le module localement sous `/stock-pro/`.

## Connexion à la base

L’interface consulte le schéma `stock_pro` du projet Supabase Engineering via `/api/stock-pro`. Elle utilise la session Engineering en cours. La passerelle est limitée aux administrateurs Engineering autorisés pour le module Stock et aux hôtes de TEST. Les clés `STOCK_PRO_PUBLISHABLE_KEY` et `STOCK_PRO_API_TOKEN` restent dans l’environnement du serveur. `VITE_STOCK_PRO_ENGINEERING_AUTH=1` active le parcours de connexion Engineering à la compilation.

Le schéma et les règles de la passerelle sont conservés dans `engineering/`. L’export d’entreprise servant au chargement et le secret de passerelle restent hors de Git. La copie ne reprend ni les mots de passe, ni les invitations, ni les abonnements push source. Les identifiants des auteurs historiques sont conservés dans le schéma privé pour les relations existantes.

## Dépendances de la migration

L’inventaire de référence se trouve dans `upstream/supabase`, hors du dossier de migrations Engineering. Le dépôt source contient des migrations incrémentales qui dépendent d’objets préexistants, dont `companies`, `company_members`, `products`, `warehouses`, `projects`, `stock_movements` et des fonctions privées d’accès. La définition complète doit venir du projet Supabase source. Les migrations de départ utilisent le schéma `public` et les identifiants Supabase Auth du projet source.

Le schéma de destination doit être validé avec ses relations, index, politiques par entreprise et fonctions transactionnelles. L’import doit conserver les identifiants métier, mapper les utilisateurs aux comptes autorisés de destination et vérifier les écritures de stock avec les permissions de TEST. Les authentifiants, sessions et invitations sont gérés par Supabase Auth. Les fonctions Edge source dépendent de ce projet et doivent être adaptées à la destination avant leur activation.
