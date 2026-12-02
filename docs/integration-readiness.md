# Audit de préparation — intégration Engineering × Gestion de stock

Date de vérification : 2026-12-02  
Branche : `feature/gestion-stock-integration`  
Commit audité : `c60ec9247aecd62a83438757c4c8c7ac4e6b86ec`

## Résultat des vérifications

- Le workflow GitHub Actions `build` a terminé avec `success` sur le commit audité.
- Le contrôle Vercel a terminé avec `success` et a produit des previews de branche.
- Le statut de déploiement confirme uniquement le déploiement de l'application Engineering existante avec le squelette d'intégration. Il ne prouve ni un SSO fonctionnel, ni une connexion à la base Stock Pro, ni la disponibilité des opérations de stock.
- Aucun déploiement Cloudflare de cette branche n'a été effectué.
- La branche de production `main` n'a pas été modifiée.

## Constats techniques bloquants avant activation

### 1. Persistance du backend Engineering

Le backend utilise `sql.js` et écrit le fichier SQLite via `fs.writeFileSync`. En environnement Vercel, le chemin par défaut est `/tmp/engineering-data.db`. Ce répertoire est éphémère et n'est pas un stockage durable partagé entre instances serverless.

Conséquence : ne pas utiliser ce mode comme base de données de production pour les mouvements, réservations ou sorties de stock. Une architecture durable est nécessaire avant toute activation métier.

### 2. Initialisation API

Le handler `api/index.js` lance `initDatabase()` à la première requête et journalise l'erreur d'initialisation, puis transmet quand même la requête à Express. Les tests de déploiement devront vérifier explicitement que l'initialisation a réussi ; un déploiement vert ne suffit pas à valider les routes métier.

### 3. Identités distinctes

Engineering signe ses propres sessions HMAC. Gestion Stock Pro utilise Supabase Auth et ses politiques RLS. Les sessions ne sont pas interchangeables. Il faut un échange serveur-à-serveur avec code opaque à usage unique, expiration courte, audience vérifiée et liaison explicite entre identités.

### 4. Autorisations et multi-entreprise

Chaque liaison doit associer explicitement un compte Engineering à un compte Supabase et à un `company_id`. Les autorisations Stock doivent être évaluées côté serveur et par RLS. Le rôle Engineering seul ne doit jamais donner automatiquement des droits Stock.

## Décisions d'architecture à prendre avant le prochain lot

1. Choisir le stockage durable : conserver le backend Node sur un hébergement adapté avec PostgreSQL, ou planifier une migration vérifiée vers Workers + D1. Ne pas déplacer mécaniquement le fichier SQLite vers Pages.
2. Désigner le service de confiance qui émet et consomme les codes SSO.
3. Définir le processus administrateur de liaison/révocation des comptes.
4. Définir le contrat API pour les articles, entrepôts, disponibilités, réservations et délivrances liées aux WO/PM.
5. Définir les clés d'idempotence, transactions, audit et stratégie de reprise en cas d'échec partiel.

## Critères de validation avant mise en production

- tests d'authentification et d'expiration des sessions ;
- tests SSO : code expiré, code réutilisé, mauvaise audience, utilisateur révoqué ;
- tests d'isolation entre entreprises et tests RLS ;
- tests de droits par rôle sur lecture, réservation, transfert et délivrance ;
- tests de concurrence et d'idempotence sur les quantités ;
- tests de persistance après redémarrage et entre plusieurs instances ;
- tests du parcours mobile, QR/Barcode et liaison machine ↔ WO/PM ;
- build frontend et backend, puis déploiement Preview isolé.

## État fonctionnel actuel

Le menu Engineering affiche « Gestion de stock » et ouvre une page de présentation d'intégration. Cette page est volontairement un squelette : aucune opération réelle de stock ni authentification unique n'est activée. Conserver cet état jusqu'à ce que les critères ci-dessus soient satisfaits.


## Vérification complémentaire du projet Supabase Stock Pro

Vérification en lecture seule du projet Supabase actif (région `eu-west-1`, PostgreSQL 17) le 2026-12-02 :

- Le schéma `public` contient les tables métier nécessaires ; RLS est activé sur toutes les tables publiques listées lors de l'audit.
- Les tables de stock existantes comprennent notamment `products`, `warehouses`, `stock_movements`, `spare_part_details`, `spare_part_reservations`, `spare_part_requests` et `spare_part_request_items`.
- Les liens organisationnels existent déjà : `companies`, `company_members`, `user_module_permissions`, `org_equipment`, `org_sites`, `org_units` et `org_services`.
- Les contraintes multi-entreprise observées relient plusieurs données par `company_id`, notamment produits ↔ détails de pièces, mouvements ↔ produits/entrepôts, demandes ↔ lignes de demande.
- Données présentes au moment de l'audit : 54 produits, 41 fiches de pièces, 75 compatibilités pièce-équipement, 26 mouvements, 9 demandes de pièces et 72 équipements. Ces nombres sont des instantanés et peuvent évoluer.
- Sept Edge Functions sont actuellement listées comme actives. Aucune fonction SSO Engineering dédiée n'a été confirmée pendant cet audit.
- Les contrôles Supabase de sécurité ont été exécutés ; aucune modification de schéma, donnée, politique RLS, clé ou fonction n'a été effectuée.

### Conséquence pour l'intégration

Il n'est pas nécessaire de recopier les produits, les entrepôts ou les mouvements dans une nouvelle base Engineering. Stock Pro doit rester la source de vérité de ces données. Engineering doit consommer une API d'intégration authentifiée qui référence les identifiants UUID existants et respecte le contexte `company_id`, les permissions de module et les scopes organisationnels.

Pour les Work Orders et PM, prévoir un identifiant externe stable et une clé d'idempotence par opération. La réservation et la délivrance doivent passer par les workflows Stock Pro existants (validation, autorisation, mouvement et audit), et non par une écriture directe de quantité depuis Engineering.

## État des vérifications du commit d'audit

Le commit `53efe12d9760acf4672942263a77f7860180164f` a été vérifié après publication : GitHub Actions `build = success`, et les deux statuts Vercel Preview = `success`. Cela confirme la construction et le déploiement Preview du frontend/backend Engineering existant, pas la validation fonctionnelle du SSO ni des flux de stock.
