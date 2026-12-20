// Pagination du catalogue de pièces : 10 cartes ou 20 lignes par page (moins de rendu et de QR calculés).
export const PER_PAGE={cartes:10,liste:20};
export function pageSlice(items,page,per){
  const pages=Math.max(1,Math.ceil(items.length/per)),cur=Math.min(Math.max(1,page),pages);
  return {pages,page:cur,items:items.slice((cur-1)*per,cur*per),from:items.length?(cur-1)*per+1:0,to:Math.min(cur*per,items.length)};
}
