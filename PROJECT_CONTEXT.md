# PROJECT_CONTEXT — Engineering GMAO (contexte technique compact)

- Dépôt `merouane-eng/Engineering`. Travail sur la branche `test` → https://engineering-1rb3-test.vercel.app (Preview du projet Vercel `engineering-1rb3`). Production : uniquement sur accord explicite de Merouane.
- Client React 18 + Vite (`client/src`), API Express (`server/server.js`, servie par `api/index.js`), base Supabase partagée test/prod (`ceetfduiikmnbahpmxbp`) via PostgREST avec la clé serveur. Règles de schéma : voir `CLAUDE.md` (ajouts uniquement).
- Authentification et droits : comptes Engineering (`effectif`), droits par module/action dans `client/src/accessPolicy.js` (partagé client/serveur), réglables dans Paramètres › Autorisations.

## Module Stock (13 déc 2026, branche test)

- Tables `public.stk_*` (migration `supabase/migrations/20261213150000_stock_module.sql`), RLS activé sans policy, aucun accès anon/authenticated. Le schéma `stock_pro` (ancienne application) n'est pas utilisé ni modifié.
- Toute variation de stock passe par la fonction SQL `public.stk_appliquer(p_ops, p_utilisateur, p_transition)` : transaction unique, verrou par pièce/magasin, clé d'idempotence (`stk_cles`), contrôle disponible = physique − réservé, transition de statut gardée, journal `stk_mouvements`.
- API : `server/stock.js` (`/api/stock/*`). Intégrations : réalisation PM (`stock_conso`, consommation réelle), clôture/suppression de WO (libération des réservations), Accueil (`/api/stock/overview`).
- Interface : `client/src/stock/` (module Stock à onglets, section Stock de l'Accueil `StockHome.jsx`, consommation PM `PmStockConsumption.jsx`). QR pièce : `/?p=<référence>`.
- Droits : lignes `stock`, `stock_mouvements`, `stock_magasins`, `stock_transferts`, `stock_inventaire` (Voir / Ajouter / Modifier, sens détaillé dans `STOCK_RIGHTS`). Les opérations sur un magasin exigent qu'il soit affecté à une unité de l'utilisateur (ou qu'il en soit responsable) ; l'admin a tous les magasins.
- Exclus volontairement : achats, fournisseurs, prix, valorisation.
- Stock intelligent v2 (15 déc 2026, migration `20261215170000_stock_intelligence.sql`, additive) :
  - Kits de pièces PM `stk_kits_pm` (machine + fréquence facultative ; une ligne de fréquence remplace la ligne « toutes fréquences »).
  - `stk_demandes.origine` WO|PM, `pm_programmee_id`, `date_besoin`, `priorite`. Réservation anticipée d'un kit PM = demande origine PM validée (RESERVATION). À la réalisation de la PM : LIBERATION + CONSO_PM dans le même appel `stk_appliquer`, demande clôturée. Suppression de PM = libération.
  - Analyse (`server/stockIntelligence.js`, fonctions pures) : couverture, date de rupture estimée, besoins PM sur l'horizon (alloués par date), ABC 12 mois, dormantes, surstock, seuils suggérés, quantité à réapprovisionner. Paramètres dans `stk_parametres` clé `analyse`.
  - Routes : `/api/stock/analyse`, `/actions`, `/pm-besoins`, `/kits`, `/pm/:id` (+ `/reserver`, `/liberer`), `/wo/:id`, `/pieces/:id/seuils`, `/parametres/analyse`.
  - Les sorties WO et consommations PM du stock s'ajoutent à `pieces_historique` (historique machine unique).
  - Interface : navigation groupée (Pilotage, Stock, Opérations, Configuration), tableau de bord avec centre d'actions, Analyse & réappro, Besoins PM & kits, panneau « Pièces » d'un WO dans la Liste des pannes (`WoStockPanel.jsx`), reprise du kit dans la réalisation PM.
- Pièces dédiées et plan 2D (15 déc 2026, migration `20261215190000_stock_pieces_affectation_plan.sql`, additive) :
  - `stk_pieces.unites_affectees` (plusieurs unités, migration `20261215200000`, `unite_affectee` = première unité), `magasin_id`, `emplacement_id`. Visibilité (`isPieceVisible`) : pièce sans unité ni magasin = commune à tous ; sinon visible et demandable seulement par les utilisateurs de son unité ou d'un magasin de leur périmètre ; admin = tout. Appliquée au catalogue, à la fiche, au QR, aux pièces compatibles d'une machine, au plan et aux demandes.
  - Formulaire pièce : stock minimum + quantité physique à la création (mouvement INITIAL dans le magasin dédié, droit `stock_mouvements` Ajouter). Stock max, sécurité, point de commande et lien d'image ne sont plus saisis (colonnes conservées, valeurs existantes gardées).
  - Catégories : écran Configuration › Catégories (catégories, sous-catégories via `parent_id`, renommage suivi par `stk_pieces.sous_categorie`).
  - Plan : `stk_magasins.plan_colonnes/plan_lignes`, `stk_emplacements.type/pos_x/pos_y/largeur/hauteur/couleur`. Écran Stock › Emplacements & plan (`StockPlan.jsx`), routes `/api/stock/plan/:id`, `/api/stock/localiser`, `PUT /api/stock/magasins/:id/plan`.
- Tests : `tests/stock.test.mjs`, `tests/stock-routes.test.mjs`, `tests/stockIntelligence.test.mjs`.

- Demandes de pièces / bons de sortie (15 déc) : tables additives `stk_bons` et `stk_bon_lignes` (migration 20261215210000), routes dans `server/stockBons.js`. Circuit : demande (droit `stock_bons` Créer) → approbation par un superviseur, shift leader ou manager de l'unité du bon, autre que le demandeur (ou admin), qui réserve le disponible → validation et sortie par le magasinier (droit `stock_bons` Modifier sur le magasin, ou responsable du magasin, ou admin), le reste réservé est libéré. Refus avec motif, annulation par le demandeur tant que c'est en attente. Bon imprimable avec 3 signatures (`StockBons.jsx`). L'onglet « Demandes WO / PM » est retiré : les pièces des WO se demandent dans la saisie de panne / panneau « Pièces » du WO, celles des PM dans Besoins PM & kits.
- Excel (15 déc) : `server/stockExcel.js`, `GET /api/stock/excel/:key[?template=1]` et `POST /api/stock/excel/:key/import`. Import + modèle (avec feuille Instructions) : pieces, stock, magasins, emplacements, categories, kits. Export seul : mouvements, bons, transferts, inventaires. Composant `ExcelTools` dans `stockShared.jsx`, présent sur chaque écran. Réimporter le même fichier de stock est ignoré (clé `import:<sha1>:<ligne>`).

- Prix et coût de maintenance (15 déc, demande de Merouane) : `stk_pieces.prix_unitaire` facultatif (DA) dans le formulaire pièce et l'Excel ; `stk_mouvements.prix_unitaire` rempli à l'insertion par le trigger `stk_mouvements_prix` (prix figé au moment de la sortie). Coût = sorties CONSO_WO, CONSO_PM et SORTIE × prix (prix figé, sinon prix actuel). `computeCosts` dans server/stock.js, route `/api/stock/couts`, champ `couts` de `/api/stock/overview`. Indicateurs sur l'Accueil (StockHome) et le tableau de bord Stock. Migration 20261215220000.

## Skill matrix (14 déc 2026, branche test)
- Tables additives `skm_elements` (groupe, unite nullable, type machine|competence, code unique par groupe, niveau_requis 0–4, ordre, actif), `skm_evaluations` (PK effectif_id+element_id, niveau 0–4), `skm_historique`. RLS sans policy. Migration `supabase/migrations/20261214113000_skill_matrix.sql`.
- Groupes : Stérile, OSD, Électricité, Instrumentation (`client/src/skills/skillModel.js`, basé sur LOCALISATION_GROUPS). Personnes = effectif actif affecté (effectif_unites) aux unités du groupe ; non-admin : ses unités et son service.
- API `server/skills.js` (/api/skills/*). Droits `skills` : voir/évaluer = responsables, configurer = admin. Éléments jamais supprimés (masqués).
- Excel : `makeStyledXlsx` (server/excel.js). Feuille « Matrice » en premier (relue à l'import, clé = matricule × code), puis Éléments, Synthèse, Instructions. Import en 2 temps (aperçu puis apply).
