# AI Copilot : réponses orientées solution

- `server/ai/plan.js` : plan d'action calculé (contrôles, réparations de work orders qui ont tenu 30 jours, essai, suite si échec), constats (« cette réparation ne règle pas le fond », « la panne s'accélère »), classement des pannes répétitives, choix proposés quand le défaut n'est pas précisé.
- `server/ai/evidence.js` : machine reconnue par TAG, désignation, marque ou modèle ; contrôle final de chaque réponse (sources réelles, pas de chiffre inventé, pas de contournement de sécurité).
- `server/ai/copilot.js` : l'IA rédige seulement ce qui demande du jugement (réponse, causes, plan, suite). Les faits viennent du calcul. Une réparation réelle qui a tenu reste toujours dans le plan. « Toujours en panne » écarte la cause déjà essayée. Accueil et classement n'appellent pas l'IA.
- `server/ai/manuals.js` : recherche `ai_manuels_rechercher_v2` (fonction ajoutée, l'ancienne reste pour la production) et phrases d'action extraites des pages.
- `client/src/ai/CopilotAnswer.jsx` : affichage de la réponse et du plan, commun au chat et au diagnostic guidé.

## Clé de l'IA

La clé est chiffrée avec le secret de chaque environnement. La production lit `cle_api`, la version test lit `cle_api_test` (table `ai_parametres`). Il faut donc la saisir une fois sur chaque version : AI Usage & Settings, onglet AI Settings.
