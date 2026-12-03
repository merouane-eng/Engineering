# Plan d'activation — connexion Engineering × Gestion Stock Pro

Date : 2026-12-02  
Branche cible : `feature/gestion-stock-integration`  
Statut : préparation technique uniquement — aucun flux métier activé.

## 1. Décision d'architecture

- **Gestion Stock Pro / Supabase** reste la source de vérité pour les entreprises, utilisateurs Stock, équipements organisationnels, articles, pièces, entrepôts, demandes, réservations, mouvements et quantités.
- **Engineering** reste la source de vérité pour les machines, WO/pannes, PM, techniciens, SOP et temps de fonctionnement.
- Ne pas dupliquer les quantités ni créer un second stock dans Engineering.
- Toute opération de réservation/sortie passe par les workflows Stock Pro existants et retourne un identifiant d'opération traçable.
- Chaque appel est lié à un `company_id` résolu côté serveur ; un identifiant envoyé par le navigateur n'est jamais une preuve d'appartenance.

## 2. Stockage durable — prérequis bloquant

Le backend actuel initialise `sql.js` et choisit `/tmp/engineering-data.db` sur Vercel. Ce fichier n'est ni durable ni partagé entre instances. Le build vert ne prouve donc pas la persistance des données.

Avant toute écriture métier, choisir et tester une base durable partagée (PostgreSQL recommandé) et migrer les données Engineering avec :
1. inventaire des tables, colonnes, index et relations SQLite ;
2. migration idempotente avec comptage source/cible ;
3. validation des UUID/tags uniques et des références WO/PM ;
4. tests de redémarrage, concurrence et multi-instance ;
5. plan de sauvegarde et retour arrière.

Ne pas migrer le backend Express vers un Worker Cloudflare en copiant simplement le fichier SQLite. Le Worker `engeneering` de production ne doit pas être remplacé tant que son code source et son runtime ne sont pas vérifiés.

## 3. Modèle d'identité à implémenter

Créer une liaison administrée et révocable entre :
- issuer / tenant Engineering ;
- identifiant utilisateur Engineering (texte, identifiant stable) ;
- `auth.users.id` Supabase ;
- `company_id` Stock Pro ;
- état actif, créateur, dates de création/révocation et motif.

Contraintes :
- unicité de la liaison par issuer + utilisateur Engineering ;
- unicité du compte Supabase dans le périmètre d'entreprise convenu ;
- vérifier à chaque échange que le membre Supabase est actif ;
- ne jamais déduire `company_id` d'un paramètre navigateur ;
- ne jamais faire confiance au rôle Engineering pour accorder les permissions Stock.

Les identifiants doivent être liés explicitement par un administrateur autorisé. Aucun rapprochement automatique par nom ou adresse e-mail ne doit accorder des droits.

## 4. Flux SSO cible

1. Engineering authentifie l'utilisateur avec son mécanisme existant.
2. Le serveur vérifie la session, l'état du compte et la révocation.
3. Le serveur demande au broker un code aléatoire opaque, à usage unique, TTL maximum 60 secondes et audience précise.
4. Le navigateur ne reçoit que ce code temporaire, jamais un secret serveur.
5. Le backend Stock échange le code côté serveur, le consomme atomiquement et vérifie audience, expiration, issuer, mapping, membership active et entreprise.
6. Le backend établit une vraie session Supabase Auth pour l'utilisateur mappé. Ne pas transformer le token Engineering en JWT Supabase et ne pas partager les clés service-role avec le navigateur.
7. Les requêtes suivantes utilisent le JWT individuel Supabase et les politiques RLS habituelles.

L'implémentation est bloquée tant que la stratégie de session Supabase et le broker serveur-à-serveur ne sont pas choisis et testés.

## 5. Contrat fonctionnel

| Fonction Engineering | Source / action Stock Pro |
|---|---|
| Voir les pièces compatibles d'une machine | lecture filtrée par entreprise, équipement et scopes |
| Consulter disponibilité | lecture des stocks autorisés par entrepôt |
| Demander une pièce pour WO/PM | création d'une demande Stock avec référence externe stable |
| Réserver une pièce | workflow de réservation existant, jamais une décrémentation directe |
| Préparer / approuver / délivrer | rôles et permissions Stock Pro existants |
| Confirmer une sortie | mouvement Stock Pro atomique et audit |
| Annuler / restituer | workflow de retour/annulation, pas de correction silencieuse |

Chaque commande d'écriture exige une clé d'idempotence, un identifiant externe WO/PM, un contrôle de permission et une réponse persistée consultable après retry.

## 6. Permissions effectives

Les droits sont l'intersection des permissions Engineering et Stock Pro :
- identité et membership actifs ;
- `user_module_permissions` ;
- scopes organisationnels (site, unité, service, équipement, entrepôt) ;
- accès explicite à l'entrepôt ;
- permission spécifique pour demander, approuver, réserver, délivrer ou retourner.

Le backend doit refuser par défaut si une vérification manque. Le frontend masque les actions non permises, mais le contrôle serveur reste obligatoire.

## 7. Risques de sécurité à corriger avant SSO

L'audit statique précédent a relevé :
- secret de session avec fallback vers la clé anon ou une valeur locale ;
- registre de sessions en mémoire et révocation non fiable ;
- token Engineering de 12 h non limité à une audience et non utilisable comme code SSO ;
- appels Supabase Engineering utilisant la clé anon comme Bearer au lieu du JWT individuel ;
- routes génériques et exposition potentielle de champs sensibles à revoir ;
- base SQLite temporaire sur Vercel.

Ne pas activer le SSO avant correction et tests de ces points. En particulier, ne pas déployer un guard qui bloque le serveur avant d'avoir provisionné le secret de production et validé le démarrage.

## 8. Contrôles Supabase constatés le 2026-12-02

- Projet actif : `kguywkmfiddztkpotmbo`, PostgreSQL 17, région `eu-west-1`.
- Les tables métier existantes couvrent déjà produits, entrepôts, mouvements, détails de pièces, réservations, demandes, équipements organisationnels, entreprises et permissions.
- Sept Edge Functions apparaissent actives ; aucune fonction SSO Engineering dédiée n'a été confirmée.
- Le contrôle sécurité a signalé `private.user_scope_assignments_legacy_archive` sans RLS. Ce tableau d'archive n'a pas été modifié : activer RLS sans définir les politiques appropriées pourrait bloquer l'accès prévu.
- Le projet principal est actif, mais l'état du suivi de migrations de la branche Supabase apparaît `MIGRATIONS_FAILED`. Il faut diagnostiquer l'historique des migrations avant d'ajouter du DDL.

Aucune table, donnée, politique, clé ou fonction Supabase n'a été modifiée pendant cette préparation.

## 9. Plan de tests obligatoire

- mapping absent, désactivé, révoqué ou inter-entreprise ;
- utilisateur Supabase inactif et rôle sans permission ;
- code expiré, réutilisé, altéré ou mauvaise audience ;
- `company_id` falsifié par le client ;
- utilisateur autorisé sur un entrepôt mais pas un autre ;
- deux demandes concurrentes sur la dernière unité disponible ;
- retry après timeout avec même clé d'idempotence ;
- audit complet de chaque approbation, réservation, sortie et retour ;
- redémarrage et plusieurs instances backend ;
- parcours mobile QR/Barcode et lien équipement ↔ WO/PM ↔ demande ↔ mouvement.

## 10. Statut réel et critères d'activation

À ce stade, la page Gestion de stock dans Engineering reste une interface Preview. Le menu et le squelette UI ne sont pas une connexion fonctionnelle.

Activation uniquement après :
- stockage durable et migration vérifiée ;
- broker et mapping identité opérationnels ;
- correction des défauts de session ;
- endpoints serveur testés avec RLS ;
- tests d'isolation, permissions, idempotence et concurrence ;
- Preview validée par les deux propriétaires ;
- approbation explicite avant toute mise en production.

**Aucun déploiement Production, merge de `main`, modification de données Stock Pro ou publication Cloudflare n'est autorisé par ce document.**
