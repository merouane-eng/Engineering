# Revue de sécurité et prérequis SSO — Engineering × Gestion Stock Pro

Date de revue : 2026-12-02  
Périmètre : lecture du code sur `feature/gestion-stock-integration` côté Engineering et `main` côté Gestion Stock Pro.  
Statut : audit statique ciblé ; aucun test d'intrusion, aucune modification de base, aucun secret lu ou modifié.

## Résumé exécutif

**Décision : NO-GO pour un SSO réel ou des opérations Stock depuis Engineering à ce stade.**

Les deux applications possèdent des mécanismes d'authentification différents :
- Engineering utilise un login applicatif, un jeton HMAC personnalisé et un accès Supabase REST exécuté avec la clé publishable/anon du projet.
- Gestion Stock Pro utilise Supabase Auth côté navigateur, conserve la session Supabase et s'appuie sur RLS multi-entreprise.

Il n'existe pas encore de preuve d'une identité commune validée ni d'un broker SSO. Le jeton Engineering actuel ne doit donc pas être accepté comme identité Supabase ou comme autorisation Stock.

## 1. Constatations côté Engineering

### E1 — Secret de signature avec valeur de repli — CRITIQUE

Dans `server/server.js`, le secret de signature est défini avec une chaîne de repli :
`SESSION_SECRET || SUPABASE_ANON_KEY || "engineering-local-session"`.

Conséquence : si le secret dédié n'est pas configuré, la sécurité du jeton dépend d'une valeur qui n'est pas destinée à signer des sessions, voire d'une valeur connue du code.

**Exigence avant toute intégration :**
- en environnement de production, refuser le démarrage si `SESSION_SECRET` est absent ;
- générer un secret aléatoire fort, le stocker uniquement dans le gestionnaire de secrets du backend ;
- ne jamais utiliser la clé Supabase publishable/anon comme secret HMAC.

### E2 — Révocation de session non garantie — ÉLEVÉ

Le serveur déclare une `Map` de sessions et la route logout tente de supprimer le jeton de cette Map. Cependant, la validation des jetons repose sur la signature et l'expiration ; la lecture du jeton ne vérifie pas son appartenance à la Map. Le jeton HMAC est donc essentiellement stateless et le logout ne constitue pas une révocation fiable.

**Exigence avant SSO :**
- utiliser un registre de sessions/révocations partagé et persistant, ou un broker qui émet des codes opaques à usage unique ;
- prévoir révocation immédiate, rotation et expiration courte ;
- ne pas se baser sur une Map mémoire en environnement multi-instance.

### E3 — Jeton applicatif non lié à un audience SSO — ÉLEVÉ

Le jeton personnalisé contient un utilisateur et une expiration de 12 heures, mais ne fournit pas de contrat d'audience/intégration, de code à usage unique, ni de liaison vérifiée à un utilisateur Supabase Auth.

**Exigence :** ne jamais transmettre ce jeton comme jeton Stock. Créer un échange serveur-à-serveur distinct, limité à l'audience Stock et à une durée maximale de 60 secondes pour le code d'échange.

### E4 — Appels Supabase sans identité JWT individuelle — CRITIQUE POUR LE SSO

La fonction `supabaseRequest` utilise la clé publishable/anon dans `apikey` et dans `Authorization: Bearer`. Elle ne transmet pas le JWT Supabase propre à l'utilisateur connecté dans Engineering.

Conséquence : les politiques RLS qui reposent sur `auth.uid()` ne peuvent pas identifier l'utilisateur Engineering à partir de ces appels. Les filtres applicatifs (par exemple les unités autorisées) ne remplacent pas une autorisation RLS par utilisateur.

**Exigence :** les appels Stock doivent être exécutés avec une identité Supabase Auth valide liée explicitement à l'utilisateur, ou par un backend privilégié très étroitement contrôlé qui vérifie lui-même toutes les permissions et ne contourne jamais les règles métier. Aucun accès direct avec la clé anon ne doit servir de preuve d'identité.

### E5 — Routes génériques et données sensibles — À AUDITER

Le backend expose des routes génériques de lecture/écriture sur certaines tables Engineering et la route de login lit des enregistrements `effectif` avec des champs incluant le hash de mot de passe avant de le comparer côté serveur.

Ces mécanismes sont hors périmètre du présent changement, mais doivent faire l'objet d'une revue dédiée : liste blanche stricte des colonnes, moindre privilège, scopes par unité et absence d'exposition des champs d'authentification dans les réponses ou journaux.

## 2. Persistance et hébergement

### H1 — SQLite sql.js sous `/tmp` sur Vercel — BLOQUANT PRODUCTION

Le chemin par défaut en environnement Vercel est `/tmp/engineering-data.db`. Ce stockage est éphémère et local à l'instance ; il ne garantit ni persistance après redéploiement/redémarrage, ni cohérence entre plusieurs instances.

**Exigence :** choisir et tester une base persistante adaptée au backend Engineering avant d'activer les flux d'intégration. Un build réussi ou une Preview Vercel ne prouve pas la durabilité des données.

## 3. Constatations côté Gestion Stock Pro

### S1 — Modèle d'authentification distinct

Le client `src/lib/supabase.ts` utilise `@supabase/supabase-js`, une clé publishable côté navigateur et la persistance/rotation de session Supabase Auth. La clé publishable est une clé cliente, pas un secret d'administration.

Le flux d'intégration devra établir une véritable session Supabase Auth ou une identité backend validée. Le compte Engineering ne peut pas être considéré comme un compte Stock par simple correspondance d'email.

### S2 — Isolation multi-entreprise

Les migrations consultées définissent des politiques RLS pour les opérations de stock, avec vérification de `private.has_company_access(company_id)` et contrôle de cohérence entre produits, entrepôts et documents associés.

Le broker et chaque endpoint devront conserver ce modèle : l'entreprise doit être déterminée à partir de la liaison validée et de l'utilisateur authentifié, jamais acceptée depuis le navigateur comme preuve d'accès.

### S3 — Permissions métier dédiées

Le module de pièces de rechange reçoit des permissions distinctes (consultation, création, modification, suppression, approbation, délivrance, réception, transfert et inventaire). L'intégration doit respecter les permissions réelles Stock et les scopes organisationnels, et non mapper uniquement le rôle Engineering.

## 4. Architecture retenue pour corriger ces écarts

1. **Identity mapping explicite** : identifiant Engineering stable ↔ identifiant Supabase Auth ↔ `company_id`, avec approbation et révocation administratives.
2. **Broker SSO serveur** : authentifie la session Engineering côté serveur, vérifie la liaison active, émet un code aléatoire opaque à usage unique (expiration ≤ 60 secondes, audience Stock), puis le consomme une seule fois.
3. **Session Stock** : échange du code côté serveur contre une session Supabase valide selon le flux Auth retenu et documenté. Aucun secret serveur dans le navigateur.
4. **Autorisation à chaque appel** : membership actif, permissions du module, scopes site/unité/service/entrepôt et RLS.
5. **API lecture seule d'abord** : profil intégré, équipement et compatibilité pièce, sans réservation ni mouvement.
6. **Écritures après validation** : demande, réservation puis délivrance à travers les workflows Stock existants, avec idempotence, transaction et audit.

## 5. Tests de sécurité obligatoires

- compte Engineering sans liaison : refus ;
- liaison inactive ou révoquée : refus ;
- utilisateur lié à une autre entreprise : refus ;
- membre supprimé/inactif : refus ;
- permission de lecture présente mais permission de délivrance absente : lecture autorisée, délivrance refusée ;
- code SSO expiré, réutilisé ou destiné à une autre audience : refus ;
- modification du `company_id` dans le payload : aucun changement de contexte ;
- requêtes simultanées et répétées : aucun double mouvement ;
- redémarrage et plusieurs instances backend : sessions et données cohérentes ;
- vérification des journaux : aucun mot de passe, hash, jeton, code SSO ou clé secrète.

## 6. Ordre de travail recommandé

| Priorité | Travail | Condition de sortie |
|---|---|---|
| P0 | Secret de session Engineering obligatoire en production et révocation fiable | Tests de signature, expiration et révocation |
| P0 | Choix d'une persistance backend durable | Tests redémarrage/multi-instance/sauvegarde |
| P1 | Modèle de liaison et broker SSO | Tests liaison, audience, usage unique et révocation |
| P1 | API Stock en lecture seule | Tests RLS, multi-entreprise et scopes |
| P2 | Demandes et réservations | Idempotence, audit et concurrence |
| P3 | Sorties de stock liées aux WO/PM | Transaction et mouvement Stock confirmé |

## Limites de cette revue

- Revue statique de fichiers ciblés, pas un audit exhaustif de toutes les routes.
- Les politiques RLS et migrations doivent être testées avec de vrais utilisateurs de test sur un environnement isolé.
- Aucun changement de schéma, de données Supabase, de secret, de compte ou de déploiement Production n'a été effectué.
- Les endpoints du document `integration-api-contract.md` restent des propositions tant qu'ils ne sont pas implémentés et testés.
