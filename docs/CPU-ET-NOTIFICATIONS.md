# CPU et notifications (29 déc. 2026)

## Qui reçoit quoi (`notificationKinds`, `server/notifications.js`)
| Rôle | Notifications |
|---|---|
| Technicien | PM de ses unités seulement |
| Superviseur, manager, shift leader, magasinier | PM + Stock (Stock : seulement avec l'accès au module Stock) |
| Administrateur | PM, work orders, Stock, projets |

Supprimées pour tous : « Work order clôturé », « PM dans la tolérance », « Demande de pièces approuvée ».
« Nouveau work order » dure 24 h. Un type non reçu n'est pas lu dans la base. Le push suit les mêmes règles.

## Calculs
- `server/calcCache.js` : un résultat (Accueil, Statistiques, analyses Stock, module IA, lignes de la cloche) est réutilisé
  tant que ses tables n'ont pas changé. Écriture locale : `bump`. Écriture ailleurs : version des tables
  (`engineering_db_versions`), vérifiée au plus une fois par minute. Un nouveau calcul doit déclarer TOUTES les tables qu'il lit.
- Le résultat partagé ne doit jamais être modifié.
- Compte connecté : relu au plus toutes les 15 s pour les lectures, toujours avant une écriture.

## Vérifications automatiques du navigateur (`client/src/activity.js`)
Arrêtées si l'application est cachée ou inutilisée depuis 10 min ; reprise au premier clic.
Cloche : 10 min (technicien 30 min). Pastille Stock : 10 min et après une action Stock. Présence : 3 min. Centre de contrôle : 5 min.
Balayage push : 30 min ; immédiat après une panne, une réalisation de PM ou un bon, pour le type concerné seulement.
