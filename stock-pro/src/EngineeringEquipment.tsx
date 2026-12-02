import {useEffect, useMemo, useState} from "react";
import {ArrowLeft, Search, Wrench} from "lucide-react";
import {stockEquipmentId} from "../../client/src/stockEquipmentLink.js";

type Machine = {
  id: string;
  tag: string;
  designation: string;
  site?: string;
  unite?: string;
  departement?: string;
  marque?: string;
  modele?: string;
  numero_serie?: string;
};
type Compatibility = {id: string; name?: string; reference?: string; oemReference?: string; qty?: number; critical: boolean};
type Dossier = {machine: Machine; parts: {id: string; nom: string; reference: string}[]};

async function engineeringEquipment<T>(path: string, signal: AbortSignal): Promise<T> {
  const token = localStorage.getItem("engineering_token");
  if (!token) throw new Error("Connecte-toi à Engineering pour ouvrir ce dossier.");
  const response = await fetch(path, {signal, cache: "no-store", headers: {Authorization: "Bearer " + token}});
  if (!response.ok) {
    const errors: Record<number, string> = {
      401: "Ta session Engineering a expiré. Reconnecte-toi pour continuer.",
      403: "Ton compte n’a pas accès aux équipements du magasin.",
      404: "Cet équipement est introuvable ou hors de ton périmètre."
    };
    throw new Error(errors[response.status] ?? "Le parc Engineering est temporairement indisponible.");
  }
  return response.json();
}

const searchCode = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").trim().toUpperCase();

export default function EngineeringEquipment() {
  const [machines, setMachines] = useState<Machine[]>([]);
  const [selected, setSelected] = useState(() => stockEquipmentId(new URLSearchParams(location.search).get("equipment")));
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<{id: string; dossier?: Dossier; error?: string; compatibility?: Compatibility[]} | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    engineeringEquipment<Machine[]>("/api/stock/equipment", controller.signal)
      .then(rows => { if (!controller.signal.aborted) setMachines(rows); })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    async function load() {
      try {
        const dossier = await engineeringEquipment<Dossier>("/api/stock/equipment/" + selected, controller.signal);
        if (controller.signal.aborted) return;
        setDetail({id: selected, dossier});
        const compatibility = await engineeringEquipment<Compatibility[]>("/api/stock-test/workspace/compatibility/" + selected, controller.signal);
        if (!controller.signal.aborted) setDetail({id: selected, dossier, compatibility});
      } catch (error) {
        if (!controller.signal.aborted) setDetail(current => current?.id === selected && current.dossier
          ? {...current, error: "Les compatibilités Stock Pro sont indisponibles."}
          : {id: selected, error: error instanceof Error ? error.message : "Équipement indisponible."});
      }
    }
    void load();
    return () => controller.abort();
  }, [selected]);

  function select(id: string) {
    setDetail(null);
    setSelected(id);
    const url = new URL(window.location.href);
    url.searchParams.set("equipment", id);
    window.history.replaceState(window.history.state, "", url);
  }

  const visible = useMemo(() => machines.filter(row => searchCode(
    [row.tag, row.designation, row.site, row.unite].filter(Boolean).join(" ")
  ).includes(searchCode(search))), [machines, search]);
  const result = detail?.id === selected ? detail : null;
  const dossier = result?.dossier;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><img className="brand-mark" src={import.meta.env.BASE_URL + "brand-mark.svg"} alt="" />
        <div><b>Gestion Stock Pro</b><small>Engineering TEST</small></div>
      </div>
      <nav className="sidebar-navigation" aria-label="Stock Pro">
        <div className="nav-item active" aria-current="page"><Wrench size={18} /><span>Équipements</span></div>
      </nav>
    </aside>
    <main className="main-area">
      <header className="topbar"><a className="secondary-btn" href="/?module=stock"><ArrowLeft size={16} /> Retour à Stock et Magasin</a></header>
      <div className="page-content">
        <div className="page-heading"><div><h1>Équipements</h1><p>Parc Engineering et pièces déjà référencées</p></div></div>
        {loading && <p role="status">Chargement du parc Engineering…</p>}
        {error && <p role="alert">{error}</p>}
        {!loading && !error && <div className="equipment-layout">
          <aside className="panel equipment-list">
            <div className="table-search"><Search size={16} /><input type="search" aria-label="Rechercher un équipement"
              placeholder="Tag, nom ou site" value={search} onChange={event => setSearch(event.target.value)} /></div>
            {!visible.length && <p>Aucun équipement correspondant.</p>}
            {visible.map(machine => <div className="equipment-list-row" key={machine.id}>
              <button className="secondary-btn" type="button" aria-pressed={machine.id === selected} onClick={() => select(machine.id)}>
                {machine.tag} · {machine.designation}
              </button>
            </div>)}
          </aside>
          <section className="equipment-detail" aria-label="Dossier équipement">
            {!selected && <p>Choisis un équipement pour ouvrir son dossier.</p>}
            {selected && !result && <p role="status">Chargement du dossier…</p>}
            {result?.error && <p role="alert">{result.error}</p>}
            {result && dossier && <>
              <section className="panel equipment-hero">
                <div className="equipment-hero-copy"><span className="equipment-detail-eyebrow">{dossier.machine.tag}</span>
                  <h2>{dossier.machine.designation}</h2>
                  <p>{[dossier.machine.site, dossier.machine.unite, dossier.machine.departement].filter(Boolean).join(" · ")}</p>
                  <p>{[dossier.machine.marque, dossier.machine.modele, dossier.machine.numero_serie].filter(Boolean).join(" · ")}</p>
                </div>
              </section>
              <section className="panel">
                <div className="panel-head"><h3>Compatibilités Gestion Stock Pro</h3></div>
                {!result.compatibility && !result.error && <p role="status">Chargement des compatibilités…</p>}
                {result.compatibility && (result.compatibility.length ? <div className="table-wrap"><table>
                  <thead><tr><th scope="col">Référence</th><th scope="col">Pièce</th><th scope="col">Quantité</th></tr></thead>
                  <tbody>{result.compatibility.map(part => <tr key={part.id}>
                    <td>{part.reference || part.oemReference || "—"}</td><td>{part.name || "—"}{part.critical && " · Critique"}</td>
                    <td>{part.qty ?? "—"}</td>
                  </tr>)}</tbody>
                </table></div> : <p>Aucune compatibilité Stock Pro rattachée à cet équipement.</p>)}
              </section>
              <section className="panel"><div className="panel-head"><h3>Pièces liées dans Engineering</h3></div>
                {dossier.parts.length ? <div className="table-wrap"><table>
                  <thead><tr><th scope="col">Référence</th><th scope="col">Désignation</th></tr></thead>
                  <tbody>{dossier.parts.map(row => <tr key={row.id}><td>{row.reference || "—"}</td><td>{row.nom}</td></tr>)}</tbody>
                </table></div> : <p>Aucune pièce liée dans le référentiel Engineering.</p>}
              </section>
            </>}
          </section>
        </div>}
      </div>
    </main>
  </div>;
}
