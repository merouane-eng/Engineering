# Gestion Stock Pro ↔ Engineering — intégration de test

## Périmètre protégé

- Cible de travail : `feature/gestion-stock-integration`.
- La branche `main` d'Engineering n'est pas modifiée.
- Le dépôt source Gestion Stock Pro (`aminegounani9-ai/gestion-stock-pro`) est lu uniquement ; aucune modification n'y est poussée.
- Aucun schéma ni aucune donnée de production Supabase/SQLite ne doit être modifié pendant cette phase.

## Analyse des deux applications

### Gestion Stock Pro

- Frontend React 19 + TypeScript + Vite.
- Authentification Supabase Auth et base PostgreSQL Supabase.
- Isolation multi-entreprises par `company_id`, politiques RLS et rôles (owner/admin/manager/warehouse/sales/viewer/staff).
- Modules identifiés dans le README et les sources : tableau de bord, articles, catégories, entrepôts, mouvements, achats, ventes, transferts, inventaires, retours, dépenses, paiements, rapports, documents, scanner QR/code-barres, utilisateurs, paramètres, mobile warehouse, équipements et gestion de projets.
- Fonctions Edge Supabase pour la gestion des utilisateurs et l'assistant IA ; migrations SQL pour les transactions de stock, paiements, rôles, intégrité tenant et notifications.
- Clés frontend Supabase publishable uniquement ; aucun secret service_role ne doit être copié dans le client.

### Engineering

- Frontend React 18 + Vite + PWA.
- Backend Node.js + Express dans `server/server.js`.
- Données opérationnelles principalement dans SQLite via `sql.js` et fichier `data.db`.
- Authentification Engineering propre avec jeton de session signé et rôles admin/superviseur/technicien.
- Modèle maintenance existant : machines, techniciens, pannes/WO, PM programmées/réalisées, operating time, SOP, référentiels, pièces de rechange, pièces liées aux machines et pièces consommées.
- Le backend synchronise déjà certains référentiels/pièces avec Supabase ; cela ne constitue pas encore une intégration complète du système de stock multi-entrepôts.

## Écart technique bloquant avant un déploiement Cloudflare intégré

Les deux produits n'ont pas le même modèle d'identité ni la même base :
- Gestion Stock Pro dépend de Supabase Auth/PostgreSQL/RLS et de son contexte d'entreprise.
- Engineering dépend de son API Express, de ses sessions propres et de SQLite `data.db`.
- Le serveur Engineering utilise le système de fichiers et lit potentiellement `config.py`. Le publier comme simple site Cloudflare Pages ne déploierait pas ce backend et rendrait les routes `/api/*` inopérantes.
- Une copie brute du frontend Stock dans Engineering créerait deux connexions, deux contextes d'autorisation et des données potentiellement incohérentes.

**Conclusion : ne pas déployer le dépôt Engineering comme Pages statique à ce stade.** Le projet Pages `gestion-stock-pro` existant est relié au dépôt Gestion Stock Pro et à sa branche de production `main`; il ne doit pas être reconfiguré pour Engineering ni recevoir un déploiement de production pendant cette intégration.

## Architecture d'intégration recommandée

1. Garder les deux systèmes isolés pendant la phase de test et exposer le module Stock comme une zone dédiée dans l'interface Engineering, sans fusionner les tables ni les sessions par raccourci.
2. Définir une identité de correspondance stable entre machine Engineering (tag/UUID) et équipement/actif du stock ; ne pas utiliser le libellé libre comme clé.
3. Faire correspondre les pièces consommées d'un WO/PM aux mouvements de sortie du stock. L'opération doit être atomique côté backend : validation du rôle, entreprise, entrepôt, disponibilité, mouvement de stock et lien au WO.
4. Conserver les demandes/réservations comme un workflow explicite (créée, approuvée/refusée, préparée, délivrée/annulée) avec journal d'audit et protection contre la double délivrance.
5. Définir la source d'autorité pour chaque donnée. Les quantités ne doivent jamais être modifiées directement dans deux bases.
6. Préserver les politiques RLS et le cloisonnement multi-entreprises de Gestion Stock Pro ; ne jamais exposer de clé Supabase secrète dans le navigateur.
7. Pour un déploiement Cloudflare complet, choisir et implémenter un backend compatible Workers (ou un service Node hébergé séparément derrière Cloudflare). Si le backend est déplacé vers Workers, planifier explicitement la migration des accès SQLite vers D1/une base compatible, la gestion des sessions/secrets et les routes API. Ne pas remplacer la base sans plan de migration et sauvegarde.

## Séquence de livraison

- Phase A — analyse et contrat d'intégration : terminée dans ce document.
- Phase B — construire un adaptateur API sécurisé pour lier machines, WO, pièces et mouvements ; tests sur données de test uniquement.
- Phase C — intégrer le module dans la navigation Engineering et vérifier les autorisations admin/superviseur/technicien.
- Phase D — tests de bout en bout : demande, approbation, réservation, délivrance, consommation sur WO/PM, annulation, stock insuffisant, double clic, accès inter-entreprises.
- Phase E — déploiement Cloudflare de prévisualisation sur une ressource distincte, avec variables/secrets de test. Validation du build, routes API, authentification, PWA et scanner mobile.
- Phase F — décision explicite avant toute promotion en production.

## Critères d'acceptation

- Aucune modification de `main` ni de production pendant les tests.
- Aucun secret dans Git ou dans le bundle frontend.
- Aucun mouvement de stock sans utilisateur autorisé et rattachement valide au WO/PM.
- Une délivrance ne peut être appliquée deux fois.
- Les rôles Engineering et les rôles/entreprises Stock sont vérifiés côté serveur, pas seulement masqués dans l'interface.
- Build et tests de parcours réussis avant de fournir une URL de prévisualisation.
