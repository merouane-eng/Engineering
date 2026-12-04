export function stockRelationsTestHost(hostname, configuredHosts = []) {
  const host = String(hostname || "").trim().toLowerCase();
  const allowlist = new Set([
    "localhost",
    "127.0.0.1",
    "engineering-apk-test.vercel.app",
    "engineering-apk-test-essais.vercel.app",
    ...configuredHosts.map(value => String(value).trim().toLowerCase()).filter(Boolean)
  ]);
  return allowlist.has(host) ||
    /^engineering-apk-test-[a-z\d-]+-merouane4\.vercel\.app$/.test(host);
}

export function relationCode(value) {
  return typeof value === "string"
    ? value.normalize("NFKC").trim().toUpperCase().replace(/[\u2010-\u2015\u2212]/g, "-")
    : "";
}

export function matchStockEquipment(tag, candidates) {
  const code = relationCode(tag);
  const matches = code ? candidates.filter(row => relationCode(row.equipment_tag) === code) : [];
  if (matches.length !== 1) return {status: matches.length ? "ambiguous" : "missing"};
  return {status: "matched", equipment: matches[0]};
}

export function joinCompatibleParts(compatibilities, products, engineeringParts) {
  const productsById = new Map(products.map(row => [row.id, row]));
  return compatibilities.map(row => {
    const product = productsById.get(row.product_id);
    const reference = product?.sku?.trim() || row.part_reference?.trim() || "";
    const codes = new Set([product?.sku, row.part_reference].map(relationCode).filter(Boolean));
    const links = engineeringParts.filter(part => codes.has(relationCode(part.reference)));
    return {
      id: row.id,
      reference,
      name: product?.name || row.part_designation || "Pièce sans désignation",
      oemReference: row.oem_reference,
      quantity: row.quantity_per_equipment,
      unit: row.unit_of_measure || product?.unit || "",
      critical: row.is_critical === true,
      inactive: product?.is_active === false,
      engineeringLink: links.length === 1 ? links[0] : null,
      ambiguous: links.length > 1
    };
  });
}

export function resolveStockCompatibility(tag, equipmentRows, compatibilityRows) {
  const match = matchStockEquipment(tag, equipmentRows);
  if (match.status === "ambiguous" || !relationCode(tag)) return match;
  const code = relationCode(tag);
  const tagged = compatibilityRows.filter(row => relationCode(row.equipment_tag) === code);
  if (match.status === "matched") {
    const id = match.equipment.id;
    return {...match, rows: compatibilityRows.filter(row =>
      row.equipment_id === id || (!row.equipment_id && relationCode(row.equipment_tag) === code))};
  }
  const ids = new Set(tagged.map(row => row.equipment_id).filter(Boolean));
  if (ids.size > 1) return {status: "ambiguous"};
  if (!tagged.length) return match;
  return {
    status: "matched",
    equipment: {equipment_tag: tag, name: tagged.find(row => row.equipment_name)?.equipment_name},
    rows: tagged
  };
}


export function eligibleStockProductsForEquipment(equipment, compatibilityRows = [], unitAssignments = []) {
  if (!equipment?.id || !equipment?.equipment_tag) return new Set();
  const tag = relationCode(equipment.equipment_tag);
  const eligible = new Set();
  for (const row of compatibilityRows) {
    if (row?.product_id && (
      row.equipment_id === equipment.id ||
      (!row.equipment_id && relationCode(row.equipment_tag) === tag)
    )) eligible.add(row.product_id);
  }
  for (const row of unitAssignments) {
    if (row?.product_id && row.unit_id && row.unit_id === equipment.unit_id) eligible.add(row.product_id);
  }
  return eligible;
}
