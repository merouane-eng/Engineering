// Découpage en pages (sans React, testé dans tests/pagination.test.mjs).
export const PAGE_SIZE = 20;

export function pageOf(rows, page = 1, size = PAGE_SIZE) {
  const list = Array.isArray(rows) ? rows : [];
  const total = list.length, pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, Math.trunc(Number(page)) || 1), pages);
  const start = (current - 1) * size;
  return { visible: list.slice(start, start + size), page: current, pages, total, from: total ? start + 1 : 0, to: Math.min(start + size, total) };
}

// Numéros proposés : première, dernière et voisines ; 0 = points de suspension.
export function pageNumbers(page, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const near = [1, page - 1, page, page + 1, pages].filter((n, i, all) => n >= 1 && n <= pages && all.indexOf(n) === i).sort((a, b) => a - b);
  const out = [];
  near.forEach((n, i) => {
    const gap = i ? n - near[i - 1] : 1;
    if (gap === 2) out.push(n - 1); else if (gap > 2) out.push(0);
    out.push(n);
  });
  return out;
}

// Case « Tout sélectionner » d'un tableau paginé : coche ou décoche les lignes de la
// page affichée sans perdre celles déjà choisies sur les autres pages.
export function toggleRows(current, rows, on) {
  const next = new Set(current);
  for (const row of rows) on ? next.add(row.id) : next.delete(row.id);
  return next;
}
