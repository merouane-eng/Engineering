# Engineering + Gestion Stock Pro — intégration (test)

## Règles de livraison
- Tous les changements de cette intégration restent sur `develop/stock-pro-relations-test` ou une branche de test issue de celle-ci.
- Ne jamais fusionner ni déployer cette intégration vers `main` sans validation explicite.
- Engineering reste l'application principale et le référentiel des comptes, rôles, affectations et données de maintenance.
- Gestion Stock Pro reste le référentiel des stocks, articles, dépôts, demandes et mouvements.

## État vérifié dans le code
- Engineering contient déjà un fournisseur de session Stock Pro, un contrôle d'accès par modules et deux écrans de consultation : pièces de rechange et demandes.
- La fiche machine possède un écran de compatibilité des pièces basé sur le tag équipement.
- Ces écrans lisent les données Stock Pro en direct. Ils ne constituent pas encore une intégration fonctionnelle complète.
- Le flux actuel demande encore des identifiants Stock Pro distincts. Le SSO Engineering → Stock Pro n'est donc pas considéré comme terminé.
- Les opérations d'écriture (création/approbation des demandes, sorties, transferts, réceptions, inventaire et administration des dépôts) ne sont pas encore implémentées dans ces écrans.
- Le backend Engineering actuel est Express + sql.js. Le déploiement du seul frontend sur Cloudflare Pages ne fournit pas ce backend.

## Configuration de l'environnement de test
Définir uniquement dans l'environnement Preview d'Engineering :
- `VITE_STOCK_RELATIONS_SUPABASE_KEY` : clé publishable Supabase Stock Pro (`sb_publishable_...`). Ne jamais utiliser une clé secret/service_role dans le navigateur.
- `VITE_STOCK_RELATIONS_ALLOWED_HOSTS` : liste séparée par virgules des noms d'hôtes Preview exacts autorisés, sans protocole ni chemin.

L'intégration reste désactivée sur tout hôte absent de la liste d'autorisation. Ne pas ajouter `engineering.com` ou un domaine de production avant validation de sécurité.

## Conditions avant mise en production
1. Remplacer la connexion séparée par un échange SSO court, signé, à usage unique, vérifié côté serveur.
2. Implémenter et tester les permissions côté API, pas seulement masquer les liens dans l'interface.
3. Ajouter les opérations stock avec validation métier et journal d'audit.
4. Définir les responsabilités de synchronisation et les conflits entre les deux référentiels.
5. Préparer un backend compatible avec l'hébergement cible (ou garder le backend Express sur un hébergeur compatible).
6. Exécuter tests unitaires, build, tests API et parcours E2E avec des comptes de test SOPHAL.
7. Faire une revue de sécurité et une recette utilisateur avant toute promotion.

## Tests
`npm test` exécute les tests unitaires de normalisation des tags, détection des correspondances ambiguës, résolution des compatibilités et autorisation explicite des hôtes Preview.
