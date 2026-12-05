export const SOPHAL_COMPANY_ID = "496c6d2b-df22-4859-af96-48196b0a39c3";

const ACTION_PERMISSION = Object.freeze({
  view: "can_view",
  create: "can_create",
  edit: "can_edit",
  delete: "can_delete",
  approve: "can_approve",
  issue: "can_issue",
  receive: "can_receive",
  transfer: "can_transfer",
  inventory: "can_inventory"
});

export function authorizeSophalStockAccess({
  identity,
  membership,
  permission,
  warehouseAccess,
  moduleKey,
  action,
  warehouseId
}) {
  const deny = reason => Object.freeze({ allowed: false, reason });
  const permissionField = ACTION_PERMISSION[action];

  if (!permissionField) return deny("UNKNOWN_ACTION");
  if (!identity?.engineeringUserId || !identity?.stockAuthUserId || identity.active !== true) {
    return deny("IDENTITY_NOT_LINKED");
  }
  if (identity.companyId !== SOPHAL_COMPANY_ID) return deny("TENANT_NOT_ALLOWED");
  if (!membership || membership.company_id !== SOPHAL_COMPANY_ID ||
      membership.user_id !== identity.stockAuthUserId || membership.is_active !== true) {
    return deny("MEMBERSHIP_INACTIVE_OR_MISSING");
  }
  if (!permission || permission.company_id !== SOPHAL_COMPANY_ID ||
      permission.user_id !== identity.stockAuthUserId ||
      permission.module_key !== moduleKey || permission[permissionField] !== true) {
    return deny("ACTION_NOT_PERMITTED");
  }
  if (warehouseId) {
    const scope = Array.isArray(warehouseAccess)
      ? warehouseAccess.find(item =>
          item.company_id === SOPHAL_COMPANY_ID &&
          item.user_id === identity.stockAuthUserId &&
          item.warehouse_id === warehouseId
        )
      : null;
    if (!scope) return deny("WAREHOUSE_SCOPE_MISSING");
    if (action === "issue" && scope.can_issue !== true) return deny("WAREHOUSE_ISSUE_NOT_PERMITTED");
    if (action === "view" && scope.can_view !== true) return deny("WAREHOUSE_VIEW_NOT_PERMITTED");
  }
  return Object.freeze({ allowed: true, reason: "AUTHORIZED" });
}
