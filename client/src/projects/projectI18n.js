// Traduction française → anglaise du module Gestion de projets (écran, rapports PDF, exports Excel, notifications).
// Le français reste la langue source : le code et la base gardent les textes français, l'anglais est appliqué à l'affichage.
// Dictionnaire propre au module : i18n.jsx le consulte en premier dans les blocs .prj, puis le dictionnaire général.
// Utilisé aussi par le serveur (exports) : aucun accès au navigateur obligatoire ici.

export const PROJECT_EN={
  // Navigation et en-tête
  "Gestion de projets":"Project management","Projets d'ingénierie":"Engineering projects",
  "Installations, modifications, CAPEX et améliorations : planning, budget, risques et réception au même endroit.":"Installations, modifications, CAPEX and improvements: schedule, budget, risks and acceptance in one place.",
  "Nouveau projet":"New project","Tableau de bord":"Dashboard","Portefeuille":"Portfolio","Calendrier":"Calendar","Charge équipe":"Team workload","Accès au module":"Module access",
  // Tableau de bord
  "Vue d'ensemble du portefeuille":"Portfolio overview","Données réelles des projets non archivés · mises à jour à chaque ouverture.":"Live data from non-archived projects · refreshed each time you open this page.",
  "Actualiser":"Refresh","Réessayer":"Retry","Total projets":"Total projects","En cours":"In progress","Terminés":"Completed","En retard":"Overdue","En attente":"On hold","Annulés":"Cancelled",
  "Fin dépassée ou écart > 10 pts":"End date passed or gap > 10 pts","Réalisation globale":"Overall completion","Sans planning":"No schedule","Budget consommé":"Budget spent",
  "Répartition par statut":"Breakdown by status","Avancement planifié et réel":"Planned vs actual progress","Projets actifs (10 premiers par échéance)":"Active projects (first 10 by due date)",
  "Aucun projet actif":"No active project","Budget prévu et coût réel":"Planned budget vs actual cost","DA · dépenses engagées et payées":"DA · committed and paid expenses",
  "Aucun budget saisi":"No budget entered","Renseignez le budget approuvé et les dépenses dans la fiche projet.":"Enter the approved budget and the expenses in the project record.",
  "Performance mensuelle":"Monthly performance","Tâches à échéance, terminées et % à temps (12 mois)":"Tasks due, completed and % on time (12 months)",
  "À échéance":"Due","Terminées":"Completed","% à temps":"% on time","Budget":"Budget","Réel":"Actual","Planifié":"Planned",
  "Échéances à venir (14 jours)":"Upcoming due dates (14 days)","Aucune échéance dans les 14 prochains jours.":"Nothing due in the next 14 days.",
  "Tâches critiques":"Critical tasks","Aucune tâche critique, bloquée ou en retard.":"No critical, blocked or overdue task.","Jalons à venir (60 jours)":"Upcoming milestones (60 days)","Aucun jalon à venir.":"No upcoming milestone.","Dépassé":"Overdue",
  "Aucun projet pour l'instant":"No project yet",
  "Créez le premier projet avec le bouton « Nouveau projet ». Le tableau de bord se remplit automatiquement avec les tâches, jalons et dépenses saisis.":"Create the first project with the “New project” button. The dashboard fills in automatically with the tasks, milestones and expenses entered.",
  // Portefeuille
  "Rechercher (référence, titre, service, unité)":"Search (reference, title, department, unit)","Rechercher un projet":"Search for a project",
  "Tous les statuts":"All statuses","Tous statuts":"All statuses","Toutes catégories":"All categories","Toutes priorités":"All priorities","Plus récents":"Most recent","Fin prévue":"Planned end","Avancement":"Progress","Référence":"Reference",
  "Archivés":"Archived","Archivé":"Archived","Affichage":"Display","Cartes":"Cards","Tableau":"Table","Excel":"Excel",
  "Aucun projet ne correspond aux filtres":"No project matches the filters","Aucun projet":"No project","avancement":"progress","tâches":"tasks","en retard":"overdue",
  "Projet":"Project","Catégorie":"Category","Chef de projet":"Project manager","· Chef de projet":"· Project manager","Statut":"Status","Priorité":"Priority","Coût réel":"Actual cost","Retard":"Overdue","projets":"projects","Page":"Page",
  // Charge de l'équipe
  "Aucune tâche assignée":"No assigned task","La charge apparaît dès qu'une tâche de projet est confiée à une personne.":"The workload appears as soon as a project task is assigned to someone.",
  "Charge de l'équipe":"Team workload","Tâches ouvertes de tous les projets · réalisations des 90 derniers jours":"Open tasks across all projects · completions over the last 90 days",
  "Personne":"Person","Tâches ouvertes":"Open tasks","Critiques":"Critical","Heures estimées":"Estimated hours","Projets":"Projects","Terminées 90 j":"Completed (90 d)","À temps":"On time","Personne inactive":"Inactive person",
  // Formulaire projet
  "La référence PRJ-AAAA-NNN est attribuée automatiquement.":"The PRJ-YYYY-NNN reference is assigned automatically.","Annuler":"Cancel","Enregistrement…":"Saving…","Enregistrer":"Save","Créer le projet":"Create project",
  "Identification":"Identification","Titre du projet":"Project title","Ex. Installation d'une nouvelle remplisseuse U4":"E.g. Installation of a new U4 filling machine","Type de projet":"Project type","Libre : CAPEX, OPEX, réglementaire…":"Free text: CAPEX, OPEX, regulatory…",
  "Description":"Description","Organisation":"Organisation","Département":"Department","Unité / localisation":"Unit / location","— Aucune —":"— None —","— Non affecté —":"— Unassigned —","Étape du workflow":"Workflow stage",
  "Équipe du projet":"Project team","Cherchez puis choisissez les personnes une par une. L'équipe reste modifiable dans l'onglet Équipe.":"Search, then select people one by one. The team can still be edited in the Team tab.","Nom, fonction ou service…":"Name, position or department…","Aucune personne trouvée.":"No one found.","Précisez la recherche pour voir les autres personnes.":"Refine your search to see more people.",
  "Planning":"Schedule","Début prévu":"Planned start","Début réel":"Actual start","Fin réelle":"Actual end","Budget (DA)":"Budget (DA)","Budget estimé":"Estimated budget","Budget approuvé":"Approved budget",
  "Sert de référence (BAC) pour le CPI et l'utilisation du budget.":"Used as the baseline (BAC) for the CPI and budget usage.","Contenu technique":"Technical content","Objectifs":"Objectives","Livrables attendus":"Expected deliverables","Spécifications techniques":"Technical specifications",
  // Référentiels
  "Installation d'équipement":"Equipment installation","Modification machine":"Machine modification","Amélioration machine":"Machine improvement","HVAC / CTA / Chiller":"HVAC / AHU / Chiller","Projet électrique":"Electrical project","Automatisme":"Automation",
  "Utilities industrielles":"Industrial utilities","Infrastructure":"Infrastructure","CAPEX":"CAPEX","Amélioration maintenance préventive":"Preventive maintenance improvement","Projet personnalisé":"Custom project",
  "Brouillon":"Draft","Terminé":"Completed","Annulé":"Cancelled","À faire":"To do","Planifiée":"Planned","Bloquée":"Blocked","En revue":"In review","Terminée":"Completed","Annulée":"Cancelled","Annulées":"Cancelled",
  "Basse":"Low","Moyenne":"Medium","Haute":"High","Critique":"Critical","À venir":"Upcoming","Atteint":"Achieved",
  "Pièces de rechange":"Spare parts","Équipement":"Equipment","Main-d'œuvre":"Labour","Services externes":"External services","Autres dépenses":"Other expenses",
  "Prévu":"Planned","DA émise":"PR issued","BC émis":"PO issued","Engagé":"Committed","Payé":"Paid",
  "Outil":"Tool","Pièce de rechange":"Spare part","Matériel":"Material","Sous-traitant":"Subcontractor","Ressource humaine":"Human resource",
  "Ouvert":"Open","Surveillé":"Monitored","Atténué":"Mitigated","Clos":"Closed","Résolu":"Resolved",
  "Technique":"Technical","Sécurité":"Safety","Qualité / GMP":"Quality / GMP","Fournisseur":"Supplier","Ressources":"Resources","Réglementaire":"Regulatory","Autre":"Other",
  "Problème technique":"Technical issue","Problème projet":"Project issue",
  "Devis":"Quotes","Documents d'achat":"Purchasing documents","Plans techniques":"Technical drawings","Plans":"Drawings","Procédures":"Procedures","Rapports":"Reports","Comptes rendus de réunion":"Meeting minutes","Documents de réception":"Acceptance documents","Autres pièces jointes":"Other attachments",
  "Création":"Creation","Étude initiale":"Initial study","Évaluation technique":"Technical evaluation","Approbation":"Approval","Planification":"Planning","Exécution":"Execution","Suivi":"Monitoring","Essais et mise en service":"Testing and commissioning","Réception":"Acceptance","Clôture finale":"Final closure","Clôture":"Closure",
  "Essais fonctionnels réalisés et concluants":"Functional tests completed and passed","Documentation technique remise (plans, notices, schémas)":"Technical documentation handed over (drawings, manuals, diagrams)","Formation des utilisateurs et techniciens":"User and technician training",
  "Qualification / validation (QI, QO) si applicable":"Qualification / validation (IQ, OQ) if applicable","Plan de maintenance préventive créé dans SOPHAL GMAO":"Preventive maintenance plan created in SOPHAL GMAO","Plan de maintenance préventive créé dans SOPHAL APEX":"Preventive maintenance plan created in SOPHAL GMAO","Pièces de rechange stratégiques identifiées":"Strategic spare parts identified","Sécurité et conformité vérifiées":"Safety and compliance verified","PV de réception signé":"Acceptance certificate signed",
  "Faible":"Low","Moyen":"Medium","Élevé":"High",
  // Fiche projet
  "Synthèse":"Summary","Tâches":"Tasks","Gantt":"Gantt","Jalons":"Milestones","Équipe":"Team","Risques":"Risks","Problèmes":"Issues","Documents":"Documents","Réunions":"Meetings","Réception et clôture":"Acceptance and closure","Historique":"History",
  "Retour":"Back","Modifier":"Edit","Rapport PDF":"PDF report","Archiver":"Archive","Désarchiver":"Unarchive","Supprimer":"Delete","Confirmer":"Confirm","Fermer":"Close",
  "Archiver ce projet ? Il disparaît du tableau de bord et du portefeuille actif (réversible).":"Archive this project? It disappears from the dashboard and the active portfolio (reversible).","Supprimer définitivement":"Delete permanently",
  "Avancement réel / planifié":"Actual / planned progress","réalisé":"complete","Workflow du projet":"Project workflow",
  "Écart de planning":"Schedule gap","Réel − planifié":"Actual − planned","SPI":"SPI","CPI":"CPI","Performance délais (EV / PV)":"Schedule performance (EV / PV)","Performance coûts (EV / AC)":"Cost performance (EV / AC)","Budget utilisé":"Budget used","Tâches en retard":"Overdue tasks","Jalons atteints":"Milestones achieved",
  "Description et objectifs":"Description and objectives","Non renseigné.":"Not provided.","Non renseignée.":"Not provided.","· Planifié":"· Planned","Avancement saisi à la main.":"Progress entered manually.",
  "Calculé automatiquement : moyenne des tâches principales pondérée par leur poids (les sous-tâches alimentent leur tâche mère).":"Calculated automatically: average of the main tasks weighted by their weight (subtasks feed their parent task).",
  "Avancement manuel":"Manual progress","Revenir au calcul automatique":"Back to automatic calculation","Saisir l'avancement à la main":"Enter progress manually",
  "Début prévu / réel":"Planned / actual start","Fin prévue / réelle":"Planned / actual end","Budget estimé / approuvé":"Estimated / approved budget","Coût réel (AC)":"Actual cost (AC)","Valeur acquise (EV)":"Earned value (EV)","Écart de coût (CV)":"Cost variance (CV)","Écart de délai (SV)":"Schedule variance (SV)",
  "personne(s)":"person(s)","Créé par":"Created by","Prochaines tâches":"Next tasks","Aucune tâche ouverte.":"No open task.","Aucun jalon.":"No milestone.",
  // Tâches
  "Tâches et sous-tâches":"Tasks and subtasks","Kanban":"Kanban","Nouvelle tâche":"New task","Nouvelle sous-tâche":"New subtask","Rechercher une tâche":"Search for a task","Tous les responsables":"All assignees","Aucune tâche":"No task","Aucune tâche.":"No task.","Créer la première tâche":"Create the first task",
  "Découpez le projet en tâches et sous-tâches : l'avancement du projet est calculé à partir d'elles.":"Break the project down into tasks and subtasks: project progress is calculated from them.",
  "Réf.":"Ref.","Tâche":"Task","Responsable":"Assignee","Début":"Start","Échéance":"Due date","Poids":"Weight","Dépend de":"Depends on","sous-tâche(s)":"subtask(s)","Ajouter":"Add",
  "Glissez une carte dans une autre colonne pour changer son statut. Une tâche terminée passe à 100 %.":"Drag a card to another column to change its status. A completed task goes to 100%.",
  "Terminer":"Complete","Sous-tâche":"Subtask","(calculé depuis les sous-tâches)":"(calculated from subtasks)","Durée estimée":"Estimated duration","Durée réelle":"Actual duration","Terminée le":"Completed on","Créée par":"Created by",
  "Sous-tâches (":"Subtasks (","Dépendances":"Dependencies","Après":"After","Bloque":"Blocks","Retirer la dépendance":"Remove dependency","Aucune dépendance.":"No dependency.","Doit attendre la tâche…":"Must wait for task…",
  "Fin → début":"Finish → start","Début → début":"Start → start","Fin → fin":"Finish → finish","Début → fin":"Start → finish","Commentaires":"Comments","Aucun commentaire.":"No comment.","Ajouter un commentaire":"Add a comment","Commentaire":"Comment",
  "Le titre est obligatoire.":"The title is required.","Choisissez le projet.":"Choose the project.","L'échéance est avant la date de début.":"The due date is before the start date.","— Choisir un projet —":"— Choose a project —","Titre":"Title","Tâche mère":"Parent task","Vide = tâche principale":"Empty = main task",
  "Département responsable":"Responsible department","Planning et suivi":"Schedule and tracking","Part de la tâche dans l'avancement du projet (1 par défaut).":"Share of the task in the project progress (1 by default).","Durée estimée (h)":"Estimated duration (h)","Durée réelle (h)":"Actual duration (h)","Créer":"Create",
  // Gantt
  "Jours":"Days","Semaines":"Weeks","Mois":"Month","Zoom avant":"Zoom in","Zoom arrière":"Zoom out","Aujourd'hui":"Today","Jalon":"Milestone","· Glissez une barre pour la déplacer, sa poignée droite pour changer l'échéance.":"· Drag a bar to move it, or its right handle to change the due date.","Non planifiée":"Not scheduled",
  // Calendrier
  "Jour":"Day","Semaine":"Week","Année":"Year","Période précédente":"Previous period","Période suivante":"Next period","Tous les projets":"All projects","Toutes les personnes":"Everyone","Tous départements":"All departments","Toutes unités":"All units","Réunion":"Meeting",
  "Créer une tâche ce jour":"Create a task on this day","autres":"more","Rien de prévu ce jour.":"Nothing planned on this day.","Créer une tâche":"Create a task","Importante":"Important",
  "Glissez une tâche sur un autre jour pour la replanifier (sa durée est conservée). Double-cliquez sur un jour pour créer une tâche.":"Drag a task to another day to reschedule it (its duration is kept). Double-click a day to create a task.",
  "Ouvrir le projet":"Open project","Intitulé":"Title","Période":"Period","Date prévue":"Planned date","Date":"Date","Lieu":"Location","Participants":"Participants",
  "Feuille de route":"Roadmap","Tâches par statut":"Tasks by status","Trimestres":"Quarters","Échelle":"Scale","Filtres":"Filters","Effacer les filtres":"Clear filters","Grouper par":"Group by","Tout afficher":"Show all","Non affecté":"Unassigned","Sans département":"No department",
  "Jalons et réunions":"Milestones and meetings","Rien de prévu sur cette période":"Nothing planned in this period","Changez de période avec les flèches ou ajoutez une tâche datée.":"Change the period with the arrows or add a task with dates.","Jalon aujourd'hui":"Milestone today","Ouvrir la tâche":"Open task",
  "Sur ordinateur, glissez une barre pour la déplacer ou tirez son bord droit pour changer l'échéance. Cliquez dessus pour voir le détail.":"On a computer, drag a bar to move it or pull its right edge to change the due date. Click it to see the details.",
  // Équipe
  "Équipe et responsabilités":"Team and responsibilities","Ajouter une personne…":"Add a person…","Enregistrer l'équipe":"Save team","Aucun membre":"No member","Ajoutez les personnes de l'Effectif qui participent au projet.":"Add the people from Workforce who take part in the project.",
  "Rôle dans le projet":"Role in the project","Charge %":"Workload %","Ouvertes":"Open","Heures restantes":"Remaining hours","Ex. Responsable électrique":"E.g. Electrical lead","Retirer":"Remove","Responsables de tâches hors équipe :":"Task assignees outside the team:",
  // Rapports
  "Avancement du projet":"Project progress","Rapport mensuel":"Monthly report","Rapport budgétaire":"Budget report","Rapport des retards":"Delay report","Réalisation des tâches":"Task completion","Rapport des risques":"Risk report","Rapport de clôture":"Closure report",
  "Fenêtre bloquée par le navigateur : autorisez les fenêtres pour imprimer le rapport.":"Window blocked by the browser: allow pop-ups to print the report.","Préparation du rapport…":"Preparing the report…","Rapport du projet":"Project report",
  "Le rapport s'ouvre dans un nouvel onglet : choisissez « Enregistrer au format PDF » dans la fenêtre d'impression.":"The report opens in a new tab: choose “Save as PDF” in the print window.","Générer":"Generate","Type de rapport":"Report type",
  "Aucun élément.":"No item.","Avancement réel":"Actual progress","Avancement planifié":"Planned progress","Budget (BAC)":"Budget (BAC)","Utilisation budget":"Budget usage","Avanc.":"Progr.","Montant":"Amount","Libellé":"Label","DA / BC":"PR / PO","Risque":"Risk","P×I":"P×I","P × I":"P × I","Niveau":"Level","Plan d'atténuation":"Mitigation plan","Problème":"Issue","Gravité":"Severity","Date cible":"Target date",
  "Tâches terminées en":"Tasks completed in","Tâches à échéance en":"Tasks due in","Jours de retard":"Days late","Jalons dépassés":"Overdue milestones","Évaluation finale":"Final evaluation","Note":"Rating","Point de contrôle":"Checkpoint","Fait":"Done","Réserve":"Punch item","Oui":"Yes","Non":"No","Levée":"Cleared","Ouverte":"Open","Statut / étape":"Status / stage","Édité le":"Issued on",
  // Sections génériques
  "Rien pour l'instant":"Nothing yet","cet élément":"this item",
  "Aucun jalon. Ajoutez les étapes clés : commande, livraison, mise en service, réception…":"No milestone. Add the key steps: order, delivery, commissioning, acceptance…","Date réelle":"Actual date","Validation":"Validation","Valider le jalon (atteint)":"Validate the milestone (achieved)","Valider le jalon":"Validate the milestone","Nom":"Name",
  "Budget et dépenses":"Budget and expenses","Aucune dépense saisie.":"No expense entered.","Reprendre du stock":"Import from stock","Lié au stock":"Linked to stock","« Prévu » et « Annulé » ne comptent pas dans le coût réel.":"“Planned” and “Cancelled” are not counted in the actual cost.","Montant (DA)":"Amount (DA)","N° demande d'achat (DA)":"Purchase request no. (PR)","N° bon de commande (BC)":"Purchase order no. (PO)","Fournisseur / prestataire":"Supplier / contractor",
  "Dépenses réelles":"Actual expenses","prévus":"planned","Reste":"Remaining","Budget non défini":"Budget not set",
  "Reprendre des coûts de pièces du Stock":"Import part costs from Stock","Sorties valorisées des 12 derniers mois, pas encore comptées dans un projet.":"Priced stock issues from the last 12 months, not yet counted in a project.","sortie(s) ·":"issue(s) ·","Ajouter au budget":"Add to budget","Aucune sortie de stock valorisée disponible":"No priced stock issue available","Pièce":"Part","Machine / WO":"Machine / WO","Qté":"Qty","Sélectionner":"Select",
  "Aucune ressource. Ajoutez équipements, outils, pièces, matériaux, sous-traitants ou personnes.":"No resource. Add equipment, tools, parts, materials, subcontractors or people.","Type":"Type","Ressource":"Resource","Machine":"Machine","Quantité":"Quantity","Coût estimé":"Estimated cost","Désignation":"Designation","TAG machine (référentiel Machines)":"Machine TAG (Machines register)","Pour un équipement existant.":"For existing equipment.","Personne (Effectif)":"Person (Workforce)","Unité":"Unit","Fin":"End","Coût estimé (DA)":"Estimated cost (DA)",
  "Rare":"Rare","Peu probable":"Unlikely","Possible":"Possible","Probable":"Likely","Quasi certain":"Almost certain","Négligeable":"Negligible","Mineur":"Minor","Modéré":"Moderate","Majeur":"Major",
  "Aucun risque identifié.":"No risk identified.","Probabilité (1 à 5)":"Probability (1 to 5)","Impact (1 à 5)":"Impact (1 to 5)","Date cible de résolution":"Target resolution date","Probabilité":"Probability","Impact":"Impact","Matrice des risques ouverts (probabilité × impact)":"Open risk matrix (probability × impact)",
  "Faible (":"Low (","Moyen (":"Medium (","Élevé (":"High (","Critique (":"Critical (",
  "Problèmes et anomalies":"Issues and anomalies","Aucun problème signalé.":"No issue reported.","Créé le":"Created on","Résolution":"Resolution",
  "Réunions et comptes rendus":"Meetings and minutes","Aucune réunion enregistrée.":"No meeting recorded.","Ordre du jour":"Agenda","Décisions":"Decisions","Créer une action (tâche) issue de cette réunion":"Create an action (task) from this meeting","Créer une action":"Create an action","Réunion importante":"Important meeting","Notifier les participants comme importante":"Notify participants as important","Ctrl / Cmd + clic pour en choisir plusieurs.":"Ctrl / Cmd + click to select several.","Compte rendu":"Minutes",
  "Réception : points de contrôle et réserves":"Acceptance: checkpoints and punch items","Aucun point de contrôle. Ajoutez le modèle standard ou vos propres points.":"No checkpoint. Add the standard template or your own points.","Modèle standard":"Standard template","Points validés":"Points validated","Réserves en cours":"Open punch items","À lever avant la clôture":"To be cleared before closure","Aucune réserve ouverte":"No open punch item","Phase":"Phase","Mis à jour par":"Updated by","Réalisé":"Done","Réserve émise":"Punch item raised","Réserve levée":"Punch item cleared","Commentaire / réserve":"Comment / punch item",
  "Évaluation finale et clôture":"Final evaluation and closure","Note globale du projet (1 à 5)":"Overall project rating (1 to 5)","Évaluation finale (retour d'expérience, écarts, enseignements)":"Final evaluation (lessons learned, deviations, feedback)","Enregistrer l'évaluation":"Save evaluation","Clôturer le projet":"Close project",
  "Clôturer définitivement le projet ? Son statut passera à « Terminé » (fin réelle = aujourd'hui si elle est vide).":"Close the project permanently? Its status will change to “Completed” (actual end = today if empty).",
  // Documents
  "Préparation…":"Preparing…","Fichier trop volumineux (10 Mo maximum après compression).":"File too large (10 MB maximum after compression).","Envoi impossible.":"Upload failed.","Type de fichier non accepté.":"File type not accepted.","Fichier trop volumineux.":"File too large.","Envoi au stockage impossible.":"Upload to storage failed.","Téléchargement impossible":"Download failed",
  "Documents du projet":"Project documents","Rechercher un document":"Search for a document","10 Mo max par fichier · images compressées automatiquement · doublons refusés":"10 MB max per file · images compressed automatically · duplicates rejected","Aucun document ne correspond":"No matching document","Aucun document":"No document","Spécifications, devis, plans, procédures, PV de réception…":"Specifications, quotes, drawings, procedures, acceptance certificates…",
  "version(s) précédente(s)":"previous version(s)","Ouvrir":"Open","Aperçu":"Preview","Télécharger":"Download","Nouvelle version":"New version","Ajouter un document":"Add a document","Envoyer":"Upload","Source":"Source","Fichier":"File","Lien (réseau, SharePoint…)":"Link (network, SharePoint…)","PDF, Word, Excel, PowerPoint, images, DWG/DXF, ZIP · 10 Mo maximum.":"PDF, Word, Excel, PowerPoint, images, DWG/DXF, ZIP · 10 MB maximum.","Choisir un fichier":"Choose a file","Nom du document":"Document name","Lien":"Link","https://…, \\\\serveur\\dossier\\fichier ou file:///…":"https://…, \\\\server\\folder\\file or file:///…","Ko":"KB",
  // Historique
  "Historique des activités":"Activity history","300 derniers événements":"Last 300 events","Aucune activité":"No activity","Détails":"Details","Projet créé":"Project created","Projet modifié":"Project updated",
  "Mode d'avancement manuel":"Manual progress mode","Service":"Department","Étape":"Stage","Livrables":"Deliverables","Note finale":"Final rating","Archive":"Archive","Ordre":"Order",
  // Accès au module
  "Seuls les administrateurs et les personnes de cette liste voient la Gestion de projets. Seuls les administrateurs modifient cette liste.":"Only administrators and the people on this list can see Project management. Only administrators can edit this list.",
  "Retirer l'accès":"Remove access","Ajouter une personne":"Add a person","Nom, prénom, poste ou service (2 lettres minimum)":"Name, position or department (2 letters minimum)","Rechercher une personne":"Search for a person","Donner l'accès":"Grant access","Aucune personne active trouvée.":"No active person found.","Personnes autorisées":"Authorised people","Poste":"Position","Voir":"View","Aucune personne autorisée":"No authorised person","Seuls les administrateurs voient le module.":"Only administrators can see the module.","Administrateurs":"Administrators","Accès complet automatique, non modifiable ici.":"Automatic full access, cannot be changed here.",
  // Messages du serveur
  "Le titre du projet est obligatoire.":"The project title is required.","La fin prévue est avant le début prévu.":"The planned end is before the planned start.","Le titre de la tâche est obligatoire.":"The task title is required.",
  "Date et heure invalides.":"Invalid date and time.","Montant invalide.":"Invalid amount.","Nombre invalide.":"Invalid number.","Pourcentage invalide.":"Invalid percentage.","Valeur 1 à 5 attendue.":"A value from 1 to 5 is expected.","Personne invalide.":"Invalid person.","Identifiant invalide.":"Invalid identifier.","Aucune donnée à enregistrer.":"No data to save.",
  "Référence déjà utilisée, réessayez.":"Reference already used, please try again.","Ce fichier est déjà dans les documents du projet.":"This file is already in the project documents.","Cette sortie de stock est déjà comptée dans un projet.":"This stock issue is already counted in a project.","Cette dépendance existe déjà.":"This dependency already exists.","Tables Gestion de projets absentes de la base.":"Project management tables are missing from the database.","Valeur refusée par la base (vérifiez les champs).":"Value rejected by the database (check the fields).","Élément lié introuvable.":"Linked item not found.","Opération Gestion de projets impossible.":"Project management operation failed.","Action non autorisée pour la Gestion de projets.":"Action not allowed for Project management.",
  "Projet introuvable.":"Project not found.","Tâche introuvable.":"Task not found.","Document introuvable.":"Document not found.","Document d'origine introuvable.":"Original document not found.","Personne introuvable.":"Person not found.","Personne introuvable ou inactive.":"Person not found or inactive.","Les administrateurs ont déjà accès au module.":"Administrators already have access to the module.","Réservé aux administrateurs.":"Administrators only.",
  "Tâche mère d'un autre projet.":"The parent task belongs to another project.","Tâche mère invalide.":"Invalid parent task.","Une sous-tâche ne peut pas avoir de sous-tâches.":"A subtask cannot have subtasks.","Une tâche ne peut pas être sa propre tâche mère.":"A task cannot be its own parent task.","Les deux tâches doivent appartenir au même projet.":"Both tasks must belong to the same project.","Une tâche ne peut pas dépendre d'elle-même.":"A task cannot depend on itself.","Dépendance circulaire refusée.":"Circular dependency rejected.",
  "Période invalide.":"Invalid period.","Période trop longue (400 jours maximum).":"Period too long (400 days maximum).","Nom de fichier manquant.":"File name missing.","Nom du document manquant.":"Document name missing.","Fichier vide.":"Empty file.","Fichier trop volumineux (10 Mo maximum).":"File too large (10 MB maximum).","Empreinte du fichier invalide.":"Invalid file fingerprint.","Fichier non envoyé.":"File not uploaded.","Lien invalide (http(s)://, \\\\serveur\\… ou file:).":"Invalid link (http(s)://, \\\\server\\… or file:).",
  "Les prix des pièces sont réservés aux comptes autorisés (Stock — prix et coûts).":"Part prices are restricted to authorised accounts (Stock — prices and costs).","Action réservée aux comptes autorisés à voir les prix.":"Action restricted to accounts allowed to see prices.","Aucune sortie sélectionnée.":"No stock issue selected.","Sorties introuvables ou sans prix.":"Stock issues not found or without a price.",
  // En-têtes des exports Excel
  "Avancement réel %":"Actual progress %","Avancement planifié %":"Planned progress %","Budget approuvé DA":"Approved budget DA","Coût réel DA":"Actual cost DA","Utilisation budget %":"Budget usage %","Indicateur":"Indicator","Valeur":"Value","Écart de planning (points)":"Schedule gap (points)","Budget (BAC) DA":"Budget (BAC) DA","Coût réel (AC) DA":"Actual cost (AC) DA","Valeur acquise (EV) DA":"Earned value (EV) DA","Écart de coût (CV) DA":"Cost variance (CV) DA","Écart de délai (SV) DA":"Schedule variance (SV) DA","Utilisation du budget %":"Budget usage %","Tâches en retard %":"Overdue tasks %","Tâches terminées à temps %":"Tasks completed on time %",
  "Avancement %":"Progress %","Durée estimée h":"Estimated duration h","Durée réelle h":"Actual duration h","Validé par":"Validated by","Montant DA":"Amount DA","DA":"PR","BC":"PO","Score":"Score","Coût estimé DA":"Estimated cost DA"
};

// Textes composés (chiffres, références, noms). Les parties libres (titres, noms de personnes) sont laissées telles quelles.
const en=text=>lookupProject(text)??text;
const cap=text=>text.charAt(0).toUpperCase()+text.slice(1);
export const PROJECT_PATTERNS=[
  [/^(\d+) sélectionnée\(s\)$/,n=>n+" selected"],
  [/^Planifié (.+ %|—)$/,v=>"Planned "+v],
  [/^Réel (\S+ %) · planifié (\S+ %)$/,(a,b)=>"Actual "+a+" · planned "+b],
  [/^Réel (\S+ %)$/,a=>"Actual "+a],
  [/^(.+) des tâches ouvertes$/,v=>v+" of open tasks"],
  [/^Tâches à temps : (.+)$/,v=>"Tasks on time: "+v],
  [/^Avancement : (.+)$/,v=>"Progress: "+v],
  [/^Écart (.+) · (.+) utilisé$/,(a,b)=>"Gap "+a+" · "+b+" used"],
  [/^(\d+) Ko ·$/,n=>n+" KB ·"],
  [/^Envoi (\d+) Ko…$/,n=>"Uploading "+n+" KB…"],
  [/^Modifier le projet (.+)$/,v=>"Edit project "+v],
  [/^Passer le projet à l'étape « (.+) » \?$/,v=>"Move the project to the “"+en(v)+"” stage?"],
  [/^Supprimer définitivement le projet (.+) avec toutes ses tâches, .+$/,v=>"Permanently delete project "+v+" with all its tasks, milestones, expenses, risks, documents and history? Archive it instead if you want to keep it."],
  [/^Supprimer la tâche (\S+) et ses (\d+) sous-tâche\(s\) \?$/,(a,n)=>"Delete task "+a+" and its "+n+" subtask(s)?"],
  [/^Supprimer la tâche (\S+) \?$/,a=>"Delete task "+a+"?"],
  [/^Supprimer le document « (.+) » \((v\d+)\) \? .+$/,(a,v)=>"Delete document “"+a+"” ("+v+")? The file is erased from storage if it is not used anywhere else."],
  [/^Supprimer « (.+) » \? Cette action est définitive\.$/,v=>"Delete “"+en(v)+"”? This cannot be undone."],
  [/^(Ajouter|Modifier) · (.+)$/,(a,b)=>en(a)+" · "+en(b)],
  [/^Champ obligatoire : (.+)\.$/,v=>"Required field: "+en(v)+"."],
  [/^Champ obligatoire manquant : (.+)\.$/,v=>"Required field missing: "+en(cap(v))+"."],
  [/^Nouvelle version · (.+)$/,v=>"New version · "+v],
  [/^(\S+) · sous-tâche de (.*)$/,(a,b)=>a+" · subtask of "+b],
  [/^(\d+) tâches? terminées?$/,n=>n+(n==="1"?" task completed":" tasks completed")],
  [/^(\d+) en retard$/,n=>n+" overdue"],
  [/^Prochain jalon dans (\d+) jours?$/,n=>"Next milestone in "+n+(n==="1"?" day":" days")],
  [/^(\d+) % réalisé$/,n=>n+" % complete"],
  [/^Voir le (.+)$/,v=>"View "+v],
  [/^Semaine du (.+)$/,v=>"Week of "+v],
  [/^Aujourd'hui · (.+)$/,v=>"Today · "+v],
  [/^(\d+) élément\(s\)$/,n=>n+" item(s)"],
  [/^(.+) n'aura plus accès au module (.+)\.$/,(a,b)=>a+" will no longer have access to the "+en(b)+" module."],
  [/^Créer pour (.+)$/,v=>"Create for "+v],
  [/^Modifier pour (.+)$/,v=>"Edit for "+v],
  [/^Retirer l'accès de (.+)$/,v=>"Remove access for "+v],
  [/^Retirer (.+)$/,v=>"Remove "+v],
  // Historique et messages du serveur
  [/^Statut : (.+) → (.+)$/,(a,b)=>"Status: "+en(a)+" → "+en(b)],
  [/^Étape : (.+) → (.+)$/,(a,b)=>"Stage: "+en(a)+" → "+en(b)],
  [/^Équipe mise à jour \((\d+) membres\)$/,n=>"Team updated ("+n+" members)"],
  [/^(Tâche|Sous-tâche) créée : (.+)$/,(a,b)=>en(a)+" created: "+b],
  [/^Tâche supprimée : (.+)$/,v=>"Task deleted: "+v],
  [/^Tâche (\S+) replanifiée$/,v=>"Task "+v+" rescheduled"],
  [/^Tâche (\S+) modifiée$/,v=>"Task "+v+" updated"],
  [/^Tâche (\S+) : (.+) → (.+)$/,(t,a,b)=>"Task "+t+": "+en(a)+" → "+en(b)],
  [/^Tâche (T-\S+)$/,v=>"Task "+v],
  [/^Dépendance : (\S+) après (\S+)$/,(a,b)=>"Dependency: "+a+" after "+b],
  [/^Jalon validé : (.+)$/,v=>"Milestone validated: "+v],
  [/^Coûts de pièces repris du stock \((\d+)\)$/,n=>"Part costs imported from stock ("+n+")"],
  [/^(Jalon|Dépense|Ressource|Risque|Problème|Réunion|Point de contrôle|Document|Commentaire)s ajoutés \((\d+)\)$/,(a,n)=>en(a)+"s added ("+n+")"],
  [/^(Jalon|Dépense|Ressource|Risque|Problème|Réunion|Point de contrôle|Document|Commentaire) (ajouté|modifié|supprimé|introuvable)(?: : (.+)|\.)?$/,
    (a,b,c)=>en(a)+" "+({"ajouté":"added","modifié":"updated","supprimé":"deleted","introuvable":"not found"})[b]+(c?": "+en(c):b==="introuvable"?".":"")],
  [/^Date invalide : (.+)$/,v=>"Invalid date: "+v],
  [/^Valeur non reconnue : (.+)$/,v=>"Unrecognised value: "+v],
  [/^Ce fichier est déjà dans les documents du projet \((.+)\)\.$/,v=>"This file is already in the project documents ("+v+")."]
];
Object.assign(PROJECT_EN,{"Dépense":"Expense","Document":"Document"});

// Cloche de notifications (hors du module) : ajoutés au dictionnaire général.
export const PROJECT_NOTIF_EN={
  "Portefeuille, planning, Gantt et budget des projets":"Project portfolio, schedule, Gantt and budget",
  "Tâche de projet en retard":"Overdue project task","Échéance proche":"Due soon","Nouvelle tâche assignée":"New task assigned","Jalon dépassé":"Overdue milestone","Jalon proche":"Upcoming milestone",
  "Réunion importante":"Important meeting","Réunion de projet":"Project meeting","Projet en retard":"Project behind schedule","Tâches en retard dans votre projet":"Overdue tasks in your project"
};
export const PROJECT_NOTIF_PATTERNS=[
  [/^(PRJ-\S+ · .+) \(échéance (\d{4}-\d{2}-\d{2})\)$/,(a,d)=>a+" (due "+d+")"],
  [/^(PRJ-\S+ · .+) \(fin prévue (\d{4}-\d{2}-\d{2})\)$/,(a,d)=>a+" (planned end "+d+")"],
  [/^(PRJ-\S+) · (\d+) tâche\(s\) en retard$/,(a,n)=>a+" · "+n+" overdue task(s)"]
];

const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const clean=value=>String(value??"").replace(/\s+/g," ").trim();
// Traduction anglaise d'un texte du module, ou null s'il est inconnu (texte saisi par un utilisateur, nombre…).
export function lookupProject(value){
  const key=clean(value);
  if(!key)return null;
  if(own(PROJECT_EN,key))return PROJECT_EN[key];
  for(const [regex,fn] of PROJECT_PATTERNS){const m=key.match(regex);if(m)return fn(...m.slice(1));}
  return null;
}
export const uiLang=()=>{try{return globalThis.localStorage?.getItem("engineering_language")==="en"?"en":"fr";}catch{return "fr";}};
export const uiLocale=()=>uiLang()==="en"?"en-GB":"fr-FR";
// Traduit un texte construit dans le code (rapport, infobulle, export) ; inchangé en français.
export const tr=(value,lang=uiLang())=>lang==="en"?lookupProject(value)??value:value;
// Champ libre avec valeurs proposées : la base garde la valeur française, l'écran montre l'anglais.
export const fromUi=(value,options)=>options.find(o=>tr(o)===value)??value;
