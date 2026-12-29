# Manuels techniques (module IA)

- **Où** : module IA, section « Manuels techniques » (un bouton d'import par machine). Import : Admin, Admin2 et responsables ;
  lecture : comptes ayant accès au Copilot, seulement pour les machines de leur périmètre (contrôle côté serveur).
- **Fichier** : bucket Supabase privé `manuels` (PDF, 50 Mo maximum), envoyé directement par le navigateur (URL signée).
  Un même PDF (empreinte SHA-256) n'est stocké qu'une fois et peut servir à plusieurs machines. Limite de l'app : 850 Mo.
- **Texte** : lu dans le navigateur (pdf.js), enregistré par page dans `engineering_private.manuels_pages`
  (hors API et hors sauvegarde de nuit, car il se relit depuis le PDF).
- **Recherche** : `ai_manuels_rechercher` renvoie au plus 4 pages utiles (termes français et anglais du dictionnaire `server/ai/text.js`).
- **Analyses** : Copilot, diagnostic guidé et analyse des causes croisent les work orders et ces pages. Clé de source :
  `DOC-<manuel>-p<page>` ; toute clé ou page non lue est retirée de la réponse.
- **Limites** : un PDF scanné sans texte s'ouvre, mais l'IA ne peut pas le lire. « Retirer » archive le manuel sans effacer le fichier.
