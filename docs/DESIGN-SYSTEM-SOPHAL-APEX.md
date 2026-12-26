# SOPHAL GMAO — Design system

Nom officiel : **SOPHAL GMAO** · sous-titre **ENGINEERING MANAGEMENT SYSTEM** · slogan
*Engineering Excellence. Industrial Performance.*

Le mot « Engineering » reste utilisé lorsqu'il désigne l'activité ou le département
(ex. « Manager Engineering OSD », « Engineering PC » = ancien logiciel desktop compatible Excel).
Le logo société imprimé sur les WO/PM reste celui des Paramètres (`app_societe`).

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `client/src/theme/apex.css` | Jetons `--apx-*` (sombre par défaut, clair via `:root[data-theme="light"]`). |
| `client/src/theme/apexShell.css` | Sidebar et bandeaux bleu nuit (dans les deux thèmes), connexion, contrôles communs, retouches mobile. |
| `client/public/sophal-apex-logo.svg`, `sophal-apex-maskable.svg`, `icons/*` | Logo, favicon, icônes PWA et notifications. |

## Règles

- **Aucune couleur codée en dur** dans les nouveaux styles : utiliser `var(--apx-…)`.
- Les anciennes familles de variables de modules sont des **alias** des jetons :
  `--skin-*`, `--sm-*` (Statistiques), `--s-*` / `--b-*` (Stock), `--k-*` (Skill matrix),
  `--aimi-*` (IA), `--hm-*` (Accueil), `--pf-*` (Saisie panne), `--ms-*` (fiche machine), `--pm-*` (calendrier PM).
- Fonds : `--apx-bg` (page), `--apx-surface` (cartes), `--apx-surface-2` (zones secondaires),
  `--apx-surface-3` (survol), `--apx-field` (champs).
- Texte : `--apx-text`, `--apx-text-2`, `--apx-muted`. Bordures : `--apx-border`, `--apx-border-strong`.
- Couleurs d'état : `--apx-primary|success|warning|danger|violet` (texte/icône),
  `-solid` (bouton plein, texte `--apx-on-primary`), `-soft` (fond de badge), `-text` (texte lisible sur fond clair).
- Graphiques : `--apx-chart-1..6`, grille `--apx-chart-grid` (Recharts accepte `fill="var(--apx-chart-1)"`).
- Sidebar et bandeaux d'en-tête : les jetons sont redéfinis localement (texte clair sur bleu nuit) ;
  ajouter un nouveau bandeau à la liste `:is(...)` de `apexShell.css` pour qu'il en profite.
- Les palettes « Émeraude » et « Royal » des Statistiques sont des options utilisateur conservées.
- L'aperçu papier de « Informations de la société » et les documents imprimés restent blancs (voulu).

## Tableaux par pages et en-têtes communs (26 déc 2026)

- Toute liste longue passe par `client/src/table/Pager.jsx` (`usePager`, `<Pager>`, `<Paged>`) : 20 lignes par page
  (`PAGE_SIZE` dans `table/paging.js`), boutons Précédent / Suivant, retour en page 1 quand un filtre change (`resetKey`).
  Les filtres, totaux et exports portent sur toute la liste, jamais sur la seule page affichée.
- « Tout cocher » coche la page affichée et garde la sélection des autres pages ; « Toutes les pages (N) » coche tout.
- En-tête de module : `client/src/layout/ModuleHead.jsx` + `moduleHead.css`, couleur par module `--apx-mod-hi-<module>`.
- `client/src/theme/moduleUnify.css`, importé en dernier, aligne cartes de chiffres, filtres, Gestion Excel et espacements.
