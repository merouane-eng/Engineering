// Base de connaissances maintenance : causes probables typiques par famille de composant.
// Ces causes sont des HYPOTHÈSES à vérifier sur le terrain, jamais des causes confirmées.
// Classement 6M (Ishikawa) : Machine, Méthode, Main-d'œuvre, Matière, Milieu, Mesure.
// boost : concepts (symptômes / actions) qui, présents dans l'historique, renforcent l'hypothèse.

const C=(cause,m6,explication,verifier,confirmer,boost,actions)=>({cause,m6,explication,verifier,confirmer,boost,actions});
const A=(immediate,corrective,preventive,controles,pieces,tests,anti)=>({immediate,corrective,preventive,controles,pieces,tests,anti});

export const KNOWLEDGE={
 moteur:[
  C("Surcharge mécanique ou point dur sur la chaîne cinématique","Machine","Un effort anormal (frottement, grippage, blocage aval) fait chauffer ou déclencher le moteur.","Mesurer le courant absorbé en charge et à vide ; tourner l'axe à la main moteur consigné.","Courant en charge supérieur au nominal et point dur identifié à la main.",["bourrage","surchauffe","arret","alarme"],
   A("Consigner, libérer le point dur","Remettre en état l'élément grippé (palier, guide, accouplement)","Ajouter la mesure du courant moteur au plan PM","Courant, température carcasse, bruit","Roulements moteur, accouplement","Marche à vide puis en charge 30 min, courant stable","Surveiller le courant chaque mois et comparer au relevé de référence")),
  C("Usure des roulements moteur / réducteur","Machine","Des roulements usés provoquent bruit, échauffement puis blocage.","Écouter au stéthoscope, mesurer les vibrations et le jeu radial.","Niveau vibratoire élevé et jeu mesurable au démontage.",["bruit_vibration","surchauffe","casse_usure","roulement"],
   A("Réduire la cadence ou arrêter si bruit fort","Remplacer roulements et contrôler l'arbre","Graissage et contrôle vibratoire périodiques","Vibrations, température, jeu","Roulements, joints d'arbre","Contrôle vibratoire après remontage","Définir une fréquence de graissage et de mesure vibratoire")),
  C("Défaut d'alimentation ou de variateur","Machine","Une phase manquante, un réglage variateur ou un câble endommagé provoque des arrêts.","Lire l'historique des défauts variateur, contrôler les 3 phases et le serrage des bornes.","Code défaut variateur ou déséquilibre de phases mesuré.",["alarme","arret","electrique","commande"],
   A("Relever le code défaut avant tout reset","Resserrer / remplacer le câble ou le composant fautif","Thermographie des armoires 1 fois/an","Tensions, serrage bornes, défauts variateur","Câble, fusibles, ventilateur variateur","Essai en charge, aucun défaut","Archiver les codes défaut dans le WO"))
 ],
 roulement:[
  C("Lubrification insuffisante ou inadaptée","Méthode","Le manque de graisse ou une graisse inadaptée use rapidement les roulements.","Vérifier la présence et l'état de la graisse, la fréquence réelle de graissage.","Graisse absente/dégradée au démontage, roulement bleui ou piqué.",["bruit_vibration","surchauffe","a_lubrification","casse_usure"],
   A("Graisser et surveiller","Remplacer les roulements endommagés","Plan de graissage avec quantité et fréquence","Bruit, température palier","Roulements, graisse adaptée","Écoute et température après 1 h","Ajouter le graissage aux PM de la machine")),
  C("Désalignement ou surcharge du palier","Machine","Un arbre désaligné ou une tension excessive (courroie, chaîne) charge le roulement.","Contrôle d'alignement, tension de courroie/chaîne, état de l'arbre.","Défaut d'alignement mesuré ou usure asymétrique de la bague.",["desalignement","transmission","a_reglage"],
   A("Réduire la tension, contrôler l'alignement","Réaligner et remplacer les roulements","Contrôle d'alignement après chaque intervention mécanique","Alignement, tension, jeu","Roulements","Mesure vibratoire après remontage","Procédure de remontage avec contrôle d'alignement")),
  C("Pollution (poudre, eau de lavage)","Milieu","La poudre ou l'eau de nettoyage pénètre dans le roulement.","Vérifier l'état des joints/flasques et la méthode de nettoyage.","Contaminants trouvés dans la graisse.",["fuite","a_nettoyage","dosage","eau_vapeur"],
   A("Nettoyer et regraisser","Remplacer par roulements étanches (2RS/2Z)","Protéger la zone lors du lavage","État des joints","Roulements étanches","Contrôle visuel après lavage","Adapter la méthode de nettoyage"))
 ],
 transmission:[
  C("Tension de courroie / chaîne incorrecte","Méthode","Une tension trop faible fait patiner ou sauter, trop forte use poulies et roulements.","Mesurer la tension (fréquence ou flèche), état du tendeur.","Tension hors tolérance constructeur.",["desalignement","a_reglage","casse_usure"],
   A("Retendre selon la valeur constructeur","Remplacer courroie/chaîne usée et le tendeur si besoin","Contrôle de tension dans la PM","Tension, alignement des poulies","Courroie, chaîne, tendeur","Marche 30 min puis recontrôle de tension","Noter la valeur de tension dans le WO")),
  C("Usure des poulies / pignons ou désalignement","Machine","Des dents usées ou des poulies désalignées détruisent la courroie prématurément.","Contrôler l'usure des dents au gabarit et l'alignement à la règle.","Usure visible des flancs ou désalignement mesuré.",["casse_usure","bruit_vibration","desalignement"],
   A("Contrôle visuel","Remplacer l'ensemble courroie + poulies usées","Inspection périodique des flancs","Alignement, usure","Poulies, pignons, courroie","Essai et contrôle d'alignement","Remplacer par jeu complet"))
 ],
 chauffage:[
  C("Résistance chauffante en fin de vie","Machine","La résistance perd sa puissance ou se coupe, la température n'est plus tenue.","Mesurer la résistance ohmique et l'isolement, comparer à la valeur nominale.","Valeur ohmique hors tolérance ou isolement faible.",["surchauffe","casse_usure","a_remplacement","alarme"],
   A("Vérifier la consigne et la température réelle","Remplacer la résistance","Mesure ohmique périodique des résistances","Ohms, isolement, courant","Résistance chauffante","Montée en température et stabilité","Suivre la durée de vie des résistances")),
  C("Sonde de température (thermocouple / PT100) défaillante ou mal positionnée","Mesure","Une mesure fausse fait réguler à une mauvaise température.","Comparer avec un thermomètre étalon, vérifier le positionnement et le câble.","Écart de mesure avec l'étalon.",["capteur","alarme","qualite","scellage"],
   A("Contrôle avec thermomètre étalon","Remplacer / repositionner la sonde","Vérification métrologique périodique","Écart de mesure","Thermocouple / PT100","Comparaison étalon après remplacement","Intégrer la sonde au plan d'étalonnage")),
  C("Relais statique (SSR) ou régulateur défaillant","Machine","Le SSR reste ouvert/fermé, la température dérive ou surchauffe.","Mesurer la commande et la sortie du SSR, vérifier le paramétrage du régulateur.","SSR qui ne commute plus correctement.",["surchauffe","electrique","commande","alarme"],
   A("Vérifier la commande","Remplacer le SSR / régulateur","Thermographie armoire","Commutation, dissipation","SSR, régulateur","Cycle de chauffe complet","Ajouter un contrôle annuel des SSR"))
 ],
 scellage:[
  C("Température / pression / temps de scellage non maîtrisés","Méthode","Des paramètres hors fenêtre donnent un scellage mauvais ou des pièces abîmées.","Comparer paramètres réels et validés, contrôler la température de la plaque.","Paramètre hors fenêtre validée.",["chauffage","qualite","a_reglage","commande"],
   A("Revenir aux paramètres validés","Corriger les paramètres et la régulation","Contrôle des paramètres en début de lot","Température, pression, temps","—","Test d'étanchéité / visuel","Verrouiller les paramètres validés")),
  C("Plaque ou outillage de scellage usé / encrassé","Machine","Une plaque rayée ou encrassée donne un scellage irrégulier.","Inspection visuelle de la plaque, planéité.","Usure ou dépôt visible.",["casse_usure","a_nettoyage","formage"],
   A("Nettoyer la plaque","Remplacer / rectifier la plaque","Nettoyage planifié","Planéité, état de surface","Plaque de scellage","Test d'étanchéité","Ajouter le nettoyage à la PM"))
 ],
 pneumatique:[
  C("Air comprimé humide ou pollué","Milieu","L'eau ou l'huile dans l'air dégrade vérins et électrovannes.","Purger les filtres, vérifier le sécheur, contrôler le point de rosée.","Eau présente aux purges ou point de rosée élevé.",["fuite","a_nettoyage","eau_vapeur"],
   A("Purger les filtres","Réparer / remplacer le sécheur ou les purges automatiques","Purge et contrôle du sécheur planifiés","Point de rosée, état des filtres","Cartouches filtrantes, purgeur","Contrôle d'air sec après intervention","Purges automatiques sur les points bas")),
  C("Fuite ou joint de vérin usé","Machine","Une fuite fait perdre la pression et la vitesse du vérin.","Recherche de fuite (bruit, détecteur), contrôle de la pression au vérin.","Fuite localisée.",["fuite","casse_usure","joint"],
   A("Isoler la fuite","Remplacer joints / raccords / vérin","Chasse aux fuites périodique","Pression, vitesse","Joints, raccords, vérin","Cycle complet sans fuite","Planifier une chasse aux fuites")),
  C("Électrovanne ou régleur de débit déréglé","Machine","Un régleur déplacé ou une électrovanne collée modifie le mouvement.","Contrôler la commande électrique et le réglage des débits.","Électrovanne qui colle ou réglage différent du standard.",["desalignement","a_reglage","bourrage"],
   A("Rétablir le réglage","Remplacer l'électrovanne","Repérer les réglages standards","Temps de cycle","Électrovanne","Essai de cycle","Marquer les réglages de référence"))
 ],
 vanne:[C("Vanne usée ou siège encrassé","Machine","La vanne ne ferme plus ou fuit.","Contrôle d'étanchéité, état du siège et de la membrane.","Fuite au siège.",["fuite","casse_usure"],
   A("Isoler","Remplacer membrane / joint / vanne","Remplacement préventif des membranes","Étanchéité","Membrane, joints","Essai d'étanchéité","Suivre la durée de vie des membranes"))],
 pompe:[
  C("Garniture ou joints de pompe usés","Machine","L'usure des joints provoque des fuites et une baisse de débit.","Contrôler la fuite à la garniture, le débit et la pression.","Fuite à la garniture ou débit faible.",["fuite","joint","casse_usure"],
   A("Réduire la sollicitation","Remplacer la garniture / les joints","Remplacement préventif selon heures","Débit, pression, fuite","Garniture mécanique, joints","Essai débit/pression","Suivre les heures de marche")),
  C("Cavitation ou fonctionnement à sec","Méthode","Un manque de liquide à l'aspiration détruit la pompe.","Vérifier l'aspiration, le niveau, le bruit caractéristique.","Bruit de cavitation, pression d'aspiration faible.",["bruit_vibration","surchauffe"],
   A("Arrêter la pompe","Corriger l'aspiration, remplacer les pièces abîmées","Sécurité manque de liquide","Pression aspiration","Turbine, joints","Essai","Ajouter une sécurité de niveau"))
 ],
 capteur:[
  C("Capteur encrassé ou mal positionné","Méthode","Poudre, film ou vibration décalent la détection.","Nettoyer, vérifier la fixation et la distance de détection.","Détection rétablie après nettoyage / repositionnement.",["a_nettoyage","a_reglage","desalignement","alarme"],
   A("Nettoyer / repositionner","Fixer solidement et repérer la position","Nettoyage des capteurs dans la PM","Distance de détection, fixation","—","Test de détection sur plusieurs cycles","Repérer la position de référence")),
  C("Capteur ou câble défaillant","Machine","Le capteur ou son câble (flexion) donne un signal intermittent.","Contrôler le signal à l'automate, l'état du câble et du connecteur.","Signal intermittent ou câble abîmé.",["electrique","casse_usure","alarme"],
   A("Contrôler le signal","Remplacer capteur / câble","Protéger les câbles en zone mobile","Signal automate","Capteur, câble, connecteur","Essai sur cycles","Utiliser des câbles adaptés aux flexions"))
 ],
 electrique:[
  C("Connexion desserrée ou câble endommagé","Machine","Vibrations et échauffement desserrent les bornes, les câbles en mouvement se coupent.","Contrôle de serrage, thermographie, inspection des câbles.","Point chaud ou câble abîmé trouvé.",["casse_usure","arret","surchauffe"],
   A("Consigner et sécuriser","Resserrer / remplacer le câble, la prise","Thermographie annuelle et resserrage","Serrage, isolement","Câbles, prises, borniers","Essai sous charge","Ajouter le contrôle des connexions à la PM")),
  C("Protection inadaptée ou surcharge","Machine","Un disjoncteur ou fusible déclenche à cause d'une surcharge ou d'un calibre inadapté.","Mesurer le courant, comparer au calibre.","Courant proche ou supérieur au calibre.",["arret","moteur","surchauffe"],
   A("Rechercher la surcharge avant réarmement","Corriger la cause ou le calibre","Mesure périodique des courants","Courant","Fusibles, disjoncteur","Essai en charge","Documenter les calibres"))
 ],
 commande:[
  C("Paramètre ou recette modifié","Méthode","Un paramètre changé (format, vitesse, temporisation) crée des défauts.","Comparer les paramètres avec la sauvegarde / la recette validée.","Écart de paramètre trouvé.",["a_reglage","alarme","qualite"],
   A("Restaurer les paramètres validés","Corriger et sauvegarder","Gestion des droits et sauvegarde des recettes","Paramètres","—","Essai de production","Tracer les modifications de paramètres")),
  C("Défaut matériel automate / IHM / variateur","Machine","Carte, alimentation ou communication défaillante.","Lire les diagnostics automate, contrôler alimentation 24 V et réseau.","Diagnostic matériel ou alimentation instable.",["alarme","arret","electrique"],
   A("Relever le diagnostic","Remplacer le composant fautif","Sauvegarde programme et pièces critiques en stock","Alimentations, diagnostics","Carte, alimentation 24 V","Essai complet","Tenir une sauvegarde à jour"))
 ],
 impression:[
  C("Réglage de l'imprimante (position, hauteur, synchronisation)","Méthode","Une position ou une synchronisation incorrecte rend l'impression illisible ou décalée.","Contrôler la position de la tête, la distance au support et le capteur de déclenchement.","Impression correcte après réglage de référence.",["desalignement","a_reglage","capteur","qualite"],
   A("Réglage et test d'impression","Fixer la position de référence","Contrôle d'impression au démarrage","Lisibilité, position","—","Test sur échantillons","Repérer la position de référence")),
  C("Consommables ou tête d'impression usés (ruban, encre, tête)","Matière","Un ruban mal tendu, une encre inadaptée ou une tête usée dégradent l'impression.","Contrôler le ruban, l'encre, la tête d'impression.","Qualité rétablie après remplacement du consommable.",["casse_usure","a_remplacement","a_nettoyage"],
   A("Remplacer le consommable","Nettoyer / remplacer la tête","Nettoyage périodique de la tête","Qualité d'impression","Ruban, encre, tête","Test d'impression","Suivre la consommation des consommables"))
 ],
 etiquetage:[C("Réglage de la dépose ou de la vitesse étiquette","Méthode","Une désynchronisation entre étiquette et produit donne étiquettes décalées ou manquantes.","Contrôler cellule de détection, vitesse et tension de bande.","Étiquetage correct après synchronisation.",["desalignement","capteur","a_reglage"],
   A("Resynchroniser","Remplacer cellule/brosse usée","Contrôle au démarrage","Position étiquette","Brosses, cellule","Test sur 50 produits","Repérer les réglages par format"))],
 formage:[
  C("Outillage / moule / poinçon usé ou mal positionné","Machine","Un outillage usé ou décalé forme mal ou écrase le produit.","Inspection de l'outillage, contrôle du centrage et des jeux.","Usure ou décalage mesuré.",["qualite","desalignement","casse_usure","a_reglage"],
   A("Recentrer l'outillage","Remplacer / rectifier la pièce usée","Inspection d'outillage à chaque changement de format","Centrage, jeux","Poinçon, moule, couteau","Contrôle des alvéoles / découpe","Fiche de réglage par format")),
  C("Réglage au changement de format","Méthode","Les réglages refaits à chaque format varient selon l'intervenant.","Comparer aux réglages de référence du format.","Écart au réglage de référence.",["a_reglage","desalignement"],
   A("Appliquer les réglages de référence","Corriger et documenter","Fiche de changement de format","Réglages","—","Essai de production","Former les équipes à la fiche de format")),
  C("Température de formage inadaptée","Méthode","Un film mal chauffé forme mal.","Vérifier la température des plaques de chauffe.","Température hors fenêtre.",["chauffage","qualite"],
   A("Corriger la consigne","Contrôler la régulation","Contrôle de température en début de lot","Température","—","Contrôle des alvéoles","Verrouiller les consignes"))
 ],
 convoyage:[
  C("Guides, étoiles ou pousseurs déréglés pour le format","Méthode","Un écart de réglage provoque bourrages, écrasements et chutes.","Contrôler les guides et la synchronisation avec les pièces de format.","Écart de réglage par rapport au format.",["bourrage","qualite","desalignement","a_reglage"],
   A("Régler guides / pousseurs","Repérer les positions par format","Fiche de réglage par format","Synchronisation, jeux","Pièces de format","Essai sur plusieurs cycles","Repères visuels de réglage")),
  C("Usure des pièces de transfert (étoiles, vis, pousseurs)","Machine","Une pièce usée ou déformée perd la synchronisation.","Inspection visuelle, contrôle des cotes.","Pièce usée ou déformée.",["casse_usure","bourrage"],
   A("Inspecter","Remplacer la pièce usée","Inspection des pièces de format","Cotes, usure","Étoile, vis, pousseur","Essai","Stock de pièces de format critiques")),
  C("Courroie de convoyeur / entraînement","Machine","Patinage ou usure de la courroie de convoyeur.","Contrôle de tension et d'usure.","Tension faible ou usure visible.",["transmission","casse_usure"],
   A("Retendre","Remplacer la courroie","Contrôle de tension","Tension","Courroie","Essai","Ajouter à la PM"))
 ],
 vide:[C("Ventouses usées ou circuit de vide fuyard / filtre colmaté","Machine","Le vide insuffisant fait perdre la prise des pièces.","Mesurer le vide, contrôler ventouses, flexibles et filtre.","Niveau de vide faible ou ventouse fissurée.",["fuite","casse_usure","a_nettoyage","bourrage"],
   A("Nettoyer / remplacer ventouses","Remplacer flexibles, filtre, contrôler la pompe à vide","Remplacement préventif des ventouses","Niveau de vide","Ventouses, filtre, flexibles","Test de prise sur cycles","Suivre la durée de vie des ventouses"))],
 dosage:[
  C("Encrassement par le produit (poudre, liquide)","Milieu","Le produit s'accumule et perturbe le dosage ou l'alimentation.","Inspection de la trémie, des racleurs et des buses.","Accumulation de produit constatée.",["a_nettoyage","bourrage","qualite"],
   A("Nettoyer","Remplacer racleur / buse usés","Nettoyage planifié","Dosage","Racleur, buse","Contrôle de poids / volume","Adapter la fréquence de nettoyage")),
  C("Réglage du dosage ou de l'alimentation","Méthode","Un réglage incorrect donne des variations de dose.","Comparer aux réglages validés, contrôle pondéral.","Écart au réglage validé.",["a_reglage","qualite"],
   A("Régler","Corriger et documenter","Contrôle pondéral au démarrage","Poids","—","Contrôle pondéral","Verrouiller les réglages"))
 ],
 bouchage:[C("Têtes de bouchage / sertissage usées ou déréglées","Machine","Couple ou hauteur incorrects donnent bouchage défectueux.","Contrôle du couple / hauteur de sertissage, état des têtes.","Couple ou hauteur hors tolérance.",["qualite","casse_usure","a_reglage"],
   A("Régler","Remplacer les pièces des têtes","Contrôle de couple périodique","Couple, hauteur","Têtes, mâchoires","Contrôle sur échantillons","Contrôle de couple au démarrage"))],
 hvac:[
  C("Filtres colmatés","Méthode","Des filtres encrassés réduisent le débit et la performance.","Mesurer la perte de charge des filtres.","Perte de charge au-dessus du seuil.",["a_nettoyage","surchauffe"],
   A("Remplacer les filtres","Ajuster la fréquence de remplacement","Suivi de perte de charge","ΔP filtres","Filtres","Mesure de débit","Seuil d'alarme ΔP")),
  C("Défaut compresseur / fluide frigorigène","Machine","Manque de fluide ou compresseur défaillant.","Contrôle des pressions, recherche de fuite.","Pressions anormales ou fuite.",["fuite","surchauffe","alarme"],
   A("Sécuriser","Réparer la fuite et recharger","Contrôle d'étanchéité réglementaire","Pressions","Compresseur, fluide","Essai de performance","Suivi des pressions"))
 ],
 eau_vapeur:[C("Fuite ou dégradation de canalisation / purgeur","Machine","Corrosion, joints ou purgeurs défaillants.","Inspection visuelle, contrôle des purgeurs.","Fuite ou purgeur bloqué.",["fuite","joint","casse_usure"],
   A("Isoler","Remplacer joint / purgeur / tronçon","Tournée de contrôle des purgeurs","Fuites, températures","Joints, purgeurs","Remise en service contrôlée","Planifier la tournée"))],
 porte_securite:[C("Capteur de sécurité ou serrure de porte déréglé","Machine","Un interverrouillage mal aligné provoque des arrêts intempestifs.","Contrôle de l'alignement de la porte et du capteur de sécurité.","Arrêts reproduits en manipulant la porte.",["arret","capteur","desalignement","alarme"],
   A("Réaligner","Remplacer le capteur / la serrure","Contrôle des sécurités dans la PM","Fonction sécurité","Capteur de sécurité, charnières","Test fonctionnel sécurité","Ne jamais shunter : traçer chaque intervention"))],
 notice:[C("Réglage de la plieuse ou alimentation des notices","Méthode","Un réglage des poches ou de l'aspiration provoque des notices mal pliées ou manquantes.","Contrôle des poches, de l'aspiration et du papier.","Pliage correct après réglage de référence.",["a_reglage","bourrage","vide","qualite"],
   A("Régler les poches","Remplacer rouleaux / ventouses usés","Fiche de réglage par format de notice","Pliage, détection","Rouleaux, ventouses","Essai sur 100 notices","Repérer les réglages par format"))],
 etui:[C("Réglage de la formation / fermeture des étuis","Méthode","Rabats, colle ou magasin mal réglés provoquent étuis mal formés ou ouverts.","Contrôle du magasin, des rabatteurs et du collage.","Défaut reproduit puis corrigé par le réglage.",["a_reglage","bourrage","qualite","desalignement"],
   A("Régler","Remplacer les pièces usées (rabatteurs, ventouses)","Fiche de réglage par format","Formation, fermeture","Ventouses, rabatteurs","Essai sur cycles","Repérer les réglages"))],
 vision:[C("Caméra encrassée, déplacée ou éclairage dégradé","Mesure","Une caméra déplacée ou un éclairage affaibli génère des rejets non justifiés.","Contrôle de la position, de la netteté et de l'éclairage ; test avec échantillons.","Rejets non justifiés supprimés après réglage.",["qualite","a_reglage","a_nettoyage","alarme"],
   A("Nettoyer et tester avec échantillons","Refixer / régler la caméra","Test de challenge périodique","Rejets, netteté","Éclairage","Test de challenge","Repérer la position de la caméra"))],
 mecanique:[C("Usure ou rupture d'une pièce mécanique (axe, goupille, ressort)","Machine","Une pièce de liaison usée ou cassée crée jeux et décalages.","Inspection des jeux et des pièces de liaison.","Pièce usée/cassée trouvée.",["casse_usure","desalignement","bruit_vibration"],
   A("Sécuriser","Remplacer la pièce","Inspection des jeux dans la PM","Jeux","Goupilles, ressorts, axes","Essai","Stock des pièces d'usure"))],
 visserie:[
  C("Boulon desserré ou cisaillé par les vibrations","Machine","Une vis serrée sans couple défini ou sans freinage se desserre, puis casse sous les chocs répétés.","Regarder la cassure et les vis voisines : traces de jeu, filets marqués, vis déjà desserrées.","Vis voisines desserrées ou traces de mouvement sur l'appui.",["casse_usure","bruit_vibration","a_serrage","a_remplacement"],
   A("Resserrer toutes les vis de la station","Remplacer toutes les vis de la station par la bonne classe (8.8 ou plus selon la pièce d'origine), avec frein-filet ou rondelle frein, au couple prévu","Contrôle du serrage dans la PM, avec repère au marqueur sur chaque vis","Serrage, jeu","Vis de la classe d'origine, rondelles frein, frein-filet","Marche 30 min puis contrôle des repères de serrage","Noter le couple et la classe de vis dans le WO")),
  C("Effort anormal sur la station : pièce mal alignée ou qui force","Machine","Quand les vis cassent plusieurs fois au même endroit, c'est la station qui force : la vis est la victime, pas la cause.","Faire tourner à la main, machine consignée : chercher un point dur, un choc ou un défaut d'alignement de l'outillage.","Point dur, trace de choc ou décalage trouvé.",["desalignement","casse_usure","formage","scellage","bourrage"],
   A("Arrêter les changements de vis en série","Réaligner l'outillage et remplacer la pièce qui force (guide, ressort, roulement)","Contrôle d'alignement après chaque changement de format","Alignement, jeux","Guides, ressorts, roulements de la station","Cycle à la main puis à vitesse lente sans choc","Suivre le nombre de vis cassées par station")),
  C("Filetage usé ou arraché","Machine","Un taraudage abîmé ne tient plus le serrage, la vis repart vite.","Démonter la vis et contrôler le filet avec une vis neuve ou un tampon.","Vis neuve qui prend du jeu ou ne bloque pas.",["casse_usure","a_reparation"],
   A("Ne pas forcer la vis","Refaire le taraudage ou poser un filet rapporté","Contrôle des filets au démontage","Filetage","Filet rapporté, vis neuve","Serrage au couple sans glissement","Limiter les démontages inutiles"))
 ],
 joint:[C("Joint inadapté ou en fin de vie","Matière","Un joint durci ou inadapté au produit / à la température fuit.","Contrôle de l'état et de la référence du joint.","Joint durci ou mauvaise référence.",["fuite","casse_usure"],
   A("Remplacer le joint","Vérifier la compatibilité du matériau","Remplacement préventif des joints","Étanchéité","Joints","Essai d'étanchéité","Suivre la durée de vie"))],
 sterilisation:[C("Défaut de cycle (vapeur, température, étanchéité porte)","Machine","Un joint de porte, une sonde ou l'alimentation vapeur perturbe le cycle.","Lire le rapport de cycle, contrôler joint de porte et sondes.","Écart dans le rapport de cycle.",["alarme","fuite","chauffage","capteur"],
   A("Analyser le rapport de cycle","Remplacer joint / sonde","Qualification et étalonnage périodiques","Températures, pressions","Joint de porte, sondes","Cycle d'essai","Suivi des rapports de cycle"))]
};

// Hypothèses génériques si aucune famille de composant n'est identifiée.
export const GENERIC=[
  C("Réglage non maîtrisé (pas de référence documentée)","Méthode","Des réglages répétés sans référence indiquent une cause de fond non traitée.","Comparer les interventions : mêmes réglages répétés ?","Réglage qui revient à la même dérive.",["a_reglage","desalignement"],
   A("Régler et noter la valeur","Rechercher la cause de la dérive","Créer une fiche de réglage de référence","Valeur de réglage","—","Essai de production","Documenter le réglage dans le WO")),
  C("Usure de pièce non remplacée à temps","Machine","Des interventions rapprochées peuvent signaler une pièce en fin de vie.","Inspecter les pièces d'usure de la zone.","Pièce usée trouvée.",["casse_usure","a_remplacement"],
   A("Inspecter","Remplacer la pièce","Remplacement préventif","Usure","Pièce d'usure","Essai","Suivre la durée de vie")),
  C("Description insuffisante pour conclure","Mesure","Les WO ne contiennent pas assez d'informations techniques.","Compléter les WO (composant, cause constatée, action).","—",[],
   A("—","Compléter la saisie des WO","Former à la saisie détaillée","—","—","—","Rendre obligatoires composant et cause constatée"))
];

export function hypothesesFor(conceptId){return KNOWLEDGE[conceptId]||[];}
