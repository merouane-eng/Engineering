# Contrat cible d’intégration API — Engineering × Gestion Stock Pro

> **Statut : proposition technique, non implémentée.** Aucun endpoint ci-dessous ne doit être considéré comme disponible tant qu’il n’est pas développé, sécurisé et testé. Ce document ne déclenche aucune écriture dans Supabase ni dans les bases de production.

## 1. Responsabilités et sources de vérité

- **Gestion Stock Pro / Supabase** reste la source de vérité pour les produits, pièces de rechange, entrepôts, stocks, réservations, demandes, mouvements et autorisations Stock.
- **Engineering** reste la source de vérité pour les machines, pannes, Work Orders (WO), programmes PM, techniciens et interventions.
- Engineering ne modifie jamais directement une quantité de stock et ne réplique pas un stock local faisant autorité.
- Toute opération initiée depuis une WO/PM doit être exécutée par le workflow métier Stock Pro, avec contrôle d’accès, transaction, mouvement et audit.

## 2. Principes de sécurité obligatoires

1. TLS uniquement ; aucun secret serveur dans le navigateur.
2. Authentification SSO par échange serveur-à-serveur d’un code opaque, aléatoire, à usage unique, expirant en 60 secondes maximum et lié à une audience précise.
3. Liaison administrée et révocable : `engineering_user_id ↔ stock_auth_user_id ↔ company_id`. Ne jamais déduire le compte Stock à partir d’un email seul.
4. Le serveur résout le `company_id` depuis la liaison validée. Un `company_id` fourni par le client n’est jamais une preuve d’autorisation.
5. Contrôler l’adhésion active (`company_members`), les permissions (`user_module_permissions`) et les scopes organisationnels à chaque requête.
6. Appliquer les politiques RLS Supabase avec l’identité Stock de l’utilisateur ; ne jamais exposer une clé `service_role` ou `sb_secret_*` au frontend.
7. Renvoyer uniquement les champs nécessaires à l’écran demandé. Journaliser acteur, entreprise, ressource, action, résultat, horodatage et référence externe ; ne jamais journaliser mot de passe, jeton ou code SSO.
8. Refuser par défaut les accès cross-company, les comptes inactifs, les liaisons révoquées et les permissions absentes.

## 3. Endpoints cibles (à implémenter)

Base proposée : `/integration/v1`. Ces routes sont un contrat de conception et non des routes existantes confirmées.

| Méthode | Route cible | Usage | Permission minimale |
|---|---|---|---|
| GET | `/me` | Identité Stock liée, entreprise, rôles/scopes effectifs | session valide |
| GET | `/equipment/{equipment_id}` | Lire l’équipement autorisé et ses références | stock read + scope |
| GET | `/spare-parts?equipment_id=...` | Pièces compatibles, disponibilité calculée et entrepôts autorisés | stock read + scope |
| POST | `/requests` | Créer une demande liée à une WO/PM | request/create |
| POST | `/reservations` | Réserver selon disponibilité et règles Stock | reservation/create |
| POST | `/issues` | Délivrer une quantité via le workflow de sortie Stock | issue |
| GET | `/operations/{operation_id}` | Consulter l’état d’une opération et sa référence de mouvement | stock read + scope |

Les identifiants doivent être des UUID stables côté Stock Pro. Le tag machine Engineering peut servir à rechercher une correspondance, mais ne doit pas remplacer l’identifiant canonique après résolution.

## 4. Enveloppes de requête et réponse

Chaque requête doit porter une clé d’idempotence pour les opérations d’écriture :

```http
Authorization: Bearer <short-lived-integration-session>
Idempotency-Key: <unique-operation-key>
Content-Type: application/json
```

Exemple de demande (schéma illustratif) :

```json
{
  "external_reference": {
    "system": "engineering",
    "type": "work_order",
    "id": "stable-engineering-wo-uuid",
    "display_reference": "WO-2026-00125"
  },
  "equipment_id": "stock-equipment-uuid",
  "items": [
    {
      "product_id": "stock-product-uuid",
      "quantity": 2,
      "unit": "pcs"
    }
  ],
  "required_at": "2026-12-05T08:00:00Z",
  "note": "Pièces nécessaires à l'intervention"
}
```

La réponse d’écriture doit inclure au minimum : `operation_id`, `status`, `external_reference`, `created_at`, et, si généré, `stock_request_id`, `reservation_id` ou `stock_movement_id`. Ne jamais annoncer une réservation ou une sortie comme confirmée avant la confirmation transactionnelle de Stock Pro.

## 5. Idempotence, concurrence et transactions

- La clé d’idempotence est unique par entreprise, utilisateur et type d’opération ; conserver son empreinte de requête et le résultat final.
- Même clé + même payload : retourner le résultat initial sans rejouer le mouvement.
- Même clé + payload différent : répondre `409 IDEMPOTENCY_CONFLICT`.
- Réservation et délivrance doivent vérifier la disponibilité au moment de la transaction, verrouiller ou sérialiser la ressource concernée et empêcher les quantités négatives.
- La création de la demande, la réservation éventuelle, le mouvement de sortie et l’audit doivent suivre une transaction atomique ou un mécanisme fiable de saga/outbox avec reprise idempotente.
- Une opération partiellement échouée doit exposer un état explicite (`pending`, `failed`, `requires_review`) ; ne jamais simuler un succès.
- Les annulations et retours doivent créer des opérations compensatoires auditées ; ne pas effacer l’historique des mouvements.

## 6. Modèle de liaison Engineering ↔ Stock

La table de liaison (nom à décider) doit contenir au minimum :
- identifiant de liaison ;
- identifiant utilisateur Engineering stable ;
- identifiant utilisateur Supabase Auth ;
- `company_id` ;
- statut actif/révoqué ;
- créateur et validateur de la liaison ;
- dates de création, validation, révocation ;
- éventuellement les scopes autorisés, sans dépasser les permissions accordées dans Stock Pro.

La résolution doit échouer si plusieurs liaisons actives correspondent au même contexte. Les changements de rôle dans l’un ou l’autre système doivent être réévalués à chaque session et chaque opération sensible.

## 7. Erreurs API normalisées

| HTTP | Code | Signification |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Données invalides |
| 401 | `UNAUTHENTICATED` | Session ou code invalide/expiré |
| 403 | `FORBIDDEN` | Permission ou scope absent |
| 404 | `RESOURCE_NOT_FOUND` | Ressource absente ou non visible dans l’entreprise |
| 409 | `INSUFFICIENT_STOCK` | Quantité disponible insuffisante |
| 409 | `IDEMPOTENCY_CONFLICT` | Clé déjà utilisée avec un payload différent |
| 409 | `RESOURCE_CONFLICT` | Conflit de version/concurrence |
| 422 | `BUSINESS_RULE_VIOLATION` | Règle métier Stock non satisfaite |
| 429 | `RATE_LIMITED` | Limite de requêtes atteinte |
| 500 | `INTERNAL_ERROR` | Erreur interne sans détail sensible |

Format d’erreur :

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "La quantité disponible est insuffisante.",
    "request_id": "trace-id"
  }
}
```

## 8. Correspondance des données

| Engineering | Gestion Stock Pro | Règle |
|---|---|---|
| Machine UUID / tag | `org_equipment.id` | Mapping vérifié et stable, jamais par simple libellé |
| WO UUID + numéro WO | `spare_part_requests.work_order_reference` ou référence externe | Conserver UUID + numéro lisible |
| PM UUID | référence externe PM | Ne pas détourner un champ WO |
| Pièce consommée | `products.id` / `spare_part_details` | Résoudre la référence canonique |
| Entrepôt | `warehouses.id` | Vérifier affectation et scope |
| Demande / réservation / sortie | tables et workflows Stock existants | Stock Pro crée les enregistrements officiels |

Les noms de colonnes exacts et contraintes doivent être confirmés dans les migrations et schémas réels avant développement. Ce tableau est une orientation de mapping, pas une instruction d’écriture SQL.

## 9. Hébergement et persistance : blocage actuel

Le backend Engineering utilise Express + `sql.js` et le chemin Vercel par défaut observé est `/tmp/engineering-data.db`. Ce stockage est éphémère et non partagé entre instances. Il ne convient pas comme persistance de production pour les opérations de maintenance ou de stock.

Avant de rendre les flux opérationnels :
- choisir un hébergement backend persistant compatible Node, ou approuver une migration documentée vers un stockage durable ;
- définir les migrations et la stratégie de sauvegarde/restauration ;
- tester plusieurs instances, redémarrages et reprise après incident ;
- ne pas considérer un build Vercel Preview réussi comme une preuve de persistance.

## 10. Plan de livraison et critères d’acceptation

### Lot A — fondations
- choisir l’hébergement persistant ;
- approuver le modèle de liaison et le processus de révocation ;
- décider du broker SSO et de la gestion des secrets ;
- figer les UUID et le mapping machine/WO/PM.

### Lot B — lecture seule
- implémenter `/me`, lecture équipement et consultation des pièces compatibles ;
- tester les utilisateurs sans liaison, liaison révoquée, entreprise différente, scope absent et RLS ;
- vérifier qu’aucune quantité ou réservation n’est modifiée.

### Lot C — demandes et réservations
- implémenter demande et réservation via les fonctions métier existantes ;
- tests d’idempotence, disponibilité concurrente, annulation et audit.

### Lot D — délivrance
- implémenter sortie de stock avec mouvement officiel et référence WO/PM ;
- tests de transaction, quantité négative impossible, double clic/retry et reprise.

### Go-live
Aucun lot ne passe en production sans revue sécurité, tests multi-entreprise/RLS, tests d’autorisation, tests de persistance et validation fonctionnelle des équipes. Développer et déployer d’abord sur la branche `feature/gestion-stock-integration` et ses Preview isolées.
