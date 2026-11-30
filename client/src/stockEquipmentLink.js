const parameter = "stock-equipment";

export function stockEquipmentId(value) {
  const id = String(value ?? "");
  return /^[1-9][0-9]{0,18}$/.test(id) && BigInt(id) <= 9223372036854775807n ? id : "";
}

export function readStockEquipmentLink(url) {
  try {
    return stockEquipmentId(new URL(url).searchParams.get(parameter));
  } catch {
    return "";
  }
}

export function stockEquipmentUrl(origin, id) {
  const url = new URL("/", origin);
  url.searchParams.set(parameter, stockEquipmentId(id));
  return url.href;
}

export function removeStockEquipmentLink(url) {
  const next = new URL(url);
  next.searchParams.delete(parameter);
  return next.href;
}
