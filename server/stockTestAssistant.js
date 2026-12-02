import {normAccess} from "../client/src/accessPolicy.js";
import {stockBalances, warehouseSummary} from "../client/src/stockProModel.js";

function foundIn(question, value) {
  const term = normAccess(value);
  if (!term || term.length < 3) return false;
  return (" " + question.replace(/[^a-z0-9_-]+/g, " ").trim() + " ").includes(" " + term.replace(/[^a-z0-9_-]+/g, " ").trim() + " ");
}

export function answerStockTestQuestion(state, question, {manager = false, language = "fr"} = {}) {
  const query = normAccess(question);
  const english = language === "en";
  const text = (fr, en) => english ? en : fr;
  const matches = state.items.filter(row => foundIn(query, row.code) || foundIn(query, row.name)).slice(0, 5);
  const requests = state.requests.filter(row => foundIn(query, row.reference)).slice(0, 5);
  if (requests.length) {
    return requests.map(row => `${row.reference} · ${row.status}${row.equipmentLabel ? " · " + row.equipmentLabel : ""}`).join("\n");
  }
  if (matches.length) {
    const balances = manager ? [...stockBalances(state).values()] : [];
    return matches.map(item => {
      const title = [item.code, item.name].filter(Boolean).join(" · ");
      if (!manager) return title;
      const around = balances.filter(row => row.item === item.id);
      const format = new Intl.NumberFormat(english ? "en-GB" : "fr-FR", {maximumFractionDigits: 3});
      return title + (around.length ? "\n" + around.map(row => {
        const warehouse = state.warehouses.find(store => store.id === row.warehouse);
        return `${warehouse?.name || text("Magasin", "Warehouse")} · ${text("disponible", "available")} ${format.format(row.available)} · ${text("réservé", "reserved")} ${format.format(row.reserved)}`;
      }).join("\n") : " · " + text("Aucun solde enregistré.", "No recorded stock balance."));
    }).join("\n\n");
  }
  if (/demande|request|bon de sortie|issue slip/.test(query)) {
    const latest = state.requests.slice(0, 5);
    const prefix = text("Demandes visibles", "Visible requests");
    return `${prefix} (${state.requests.length})` +
      (latest.length ? "\n" + latest.map(row => `${row.reference} · ${row.status}`).join("\n") : ".");
  }
  if (manager && /alerte|seuil|rupture|low stock|stockout/.test(query)) {
    const {alerts} = warehouseSummary(state);
    return alerts.length ? text("Articles au seuil ou en dessous", "Items at or below threshold") + "\n" +
      alerts.slice(0, 10).map(item => `${item.code} · ${item.name}`).join("\n")
      : text("Aucune alerte de stock dans le magasin TEST.", "There are no stock alerts in the TEST warehouse.");
  }
  return text(
    "Saisis une référence de pièce, un numéro de demande, « demandes » ou « alertes stock ». Les réponses s’appuient sur les données autorisées de ton compte.",
    "Enter a part reference, a request number, “requests” or “stock alerts”. Answers use the records available to your account."
  );
}
