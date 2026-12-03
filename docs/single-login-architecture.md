# Architecture SSO — Engineering comme point d'entrée unique

## Décision produit

L'utilisateur démarre sa session dans Engineering. Le module Gestion de stock apparaît dans la navigation Engineering et réutilise cette identité logique. L'utilisateur ne doit pas saisir un second mot de passe dans le parcours cible.

## Pourquoi un simple partage de session navigateur ne suffit pas

Engineering utilise aujourd'hui un jeton applicatif HMAC dans `engineering_token`, émis par son API Express. Gestion Stock Pro utilise Supabase Auth et les sessions Supabase, puis applique les rôles et l'isolation `company_id` avec PostgreSQL RLS. Ces jetons ne sont pas interchangeables et les stocker/copier dans le navigateur ne crée pas un SSO sécurisé.

## Flux cible

1. L'utilisateur s'authentifie auprès d'Engineering.
2. Le backend Engineering valide le jeton de session et récupère le compte serveur, jamais les champs utilisateur envoyés par le navigateur.
3. Un service d'identité de confiance résout une liaison explicite `engineering_user_id ↔ stock_auth_user_id ↔ company_id`.
4. Le service émet un code SSO opaque, à usage unique, de courte durée (60 secondes maximum), lié à l'utilisateur, à l'entreprise et à une audience précise.
5. Le client Stock échange ce code côté serveur contre une session adaptée. Le code ne doit jamais contenir un mot de passe, une clé service-role ou un JWT signé avec un secret partagé exposé au client.
6. Les opérations Stock sont autorisées par les rôles Stock et les politiques RLS de l'entreprise résolue.
7. Les opérations d'inventaire et de délivrance sont atomiques et idempotentes ; elles enregistrent un audit et le WO/PM source.

## Données de liaison nécessaires

Table privée (non exposée à l'API publique) avec :
- `engineering_user_id` unique ;
- `stock_auth_user_id` unique ;
- `company_id` ;
- état actif/révoqué ;
- date de création, auteur de liaison et dates d'audit.

La liaison doit être créée et validée par un administrateur autorisé. Ne pas faire de rapprochement automatique uniquement par nom ou adresse e-mail.

## Rôles et autorisations

Le rôle Engineering autorise l'accès au domaine maintenance. Le rôle Gestion Stock Pro autorise les opérations de stock. Le contrôle effectif est l'intersection des deux ensembles de droits. Le frontend peut masquer une action, mais le backend et PostgreSQL RLS doivent toujours la refuser si elle n'est pas autorisée.

## Modèle de données et synchronisation

- Stock Pro reste la source de vérité pour articles, entrepôts, quantités, réservations et mouvements.
- Engineering reste la source de vérité pour machines, WO, pannes, PM et techniciens.
- Une clé stable lie une machine (tag/UUID Engineering) à l'actif correspondant.
- La délivrance de pièces depuis un WO/PM est une commande transactionnelle Stock Pro avec une clé d'idempotence, puis une référence de retour est enregistrée dans Engineering.
- Ne jamais synchroniser des quantités en écrasant des champs de part et d'autre.

## Déploiement Cloudflare

Le projet Pages existant `gestion-stock-pro` est relié au dépôt Stock Pro et à `main`. Il reste inchangé. Le backend Engineering actuel dépend d'Express, de `sql.js` et du système de fichiers ; il ne peut pas être rendu fonctionnel en le copiant dans un déploiement Pages statique.

Avant le preview Cloudflare :
- choisir un runtime backend compatible (Workers avec stockage persistant adapté, ou backend Node externe derrière Cloudflare) ;
- migrer SQLite fichier vers D1 ou base durable, après étude des requêtes et des transactions, ou conserver l'API Node sur un hébergement adapté ;
- configurer secrets côté serveur uniquement ;
- définir une URL preview et un projet distincts de la production ;
- exécuter build, tests API, tests d'authentification, RLS, flux mobile et scanner.

## État de la branche

Le module de navigation et une page d'accueil d'intégration sont ajoutés comme squelette visible. Ils n'activent pas encore les opérations de stock et n'imitent pas une authentification unique. L'activation attend le broker SSO, la table de liaison, les tests d'autorisation et le backend durable.
