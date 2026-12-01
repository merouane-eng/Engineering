import React, { useEffect, useId, useRef, useState } from "react";
import { Bell, Building2, Palette } from "lucide-react";
import { DEFAULT_STOCK_BRANDING } from "./stockProSettings.js";
import { STOCK_PRO_TEST_ORIGIN } from "./stockProAvailability.js";
import { playStockNotificationSound, requestStockNotificationPermission, showStockBrowserNotification, stockNotificationPermission } from "./stockProNotifications.js";
import "./stockProSettings.css";

const currencies = [
  ["DZD", "Dinar algérien (DZD)"],
  ["EUR", "Euro (EUR)"],
  ["USD", "Dollar américain (USD)"]
];
const companyFields = [
  ["name", "Nom commercial", {required: true, maxLength: 120}],
  ["legalName", "Raison sociale", {maxLength: 160}],
  ["taxNumber", "NIF", {maxLength: 64}],
  ["phone", "Téléphone", {type: "tel", maxLength: 48}],
  ["email", "E-mail", {type: "email", maxLength: 254}],
  ["city", "Ville", {maxLength: 100}],
  ["country", "Pays", {maxLength: 100}]
];
const brandColors = [
  ["primary", "Couleur principale"],
  ["secondary", "Couleur secondaire"],
  ["accent", "Couleur d’accent"]
];
const logoTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
const maxLogoSize = 2 * 1024 * 1024;
const maxLogoDimension = 512;

async function prepareLogo(file) {
  if (!logoTypes.has(file.type)) throw new Error("Choisissez une image PNG, JPEG ou WebP.");
  if (file.size > maxLogoSize) throw new Error("Le logo doit faire au maximum 2 Mo.");
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error();
    const ratio = Math.min(1, maxLogoDimension / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/webp", .88);
  } catch {
    throw new Error("Le fichier du logo ne peut pas être lu.");
  } finally {
    URL.revokeObjectURL(source);
  }
}

function SettingCard({icon: Icon, title, description, children}) {
  return <section className="stock-pro-card stock-settings-card" aria-label={title}>
    <header className="stock-settings-heading">
      <span className="stock-settings-icon"><Icon size={20} aria-hidden="true" /></span>
      <div><h4>{title}</h4><p>{description}</p></div>
    </header>
    {children}
  </section>;
}

function Result({result}) {
  return result.message && <p className={result.error ? "formError" : "stock-settings-result"}
    role={result.error ? "alert" : "status"}>{result.message}</p>;
}

function NotificationSettings({value, onSave}) {
  const [permission, setPermission] = useState(stockNotificationPermission);
  const [requesting, setRequesting] = useState(false);
  const [result, setResult] = useState({});
  const permissionLabels = {
    granted: "Autorisées par le navigateur",
    denied: "Bloquées par le navigateur",
    default: "Autorisation à demander",
    unsupported: "Indisponibles dans ce navigateur"
  };

  useEffect(() => {
    const refresh = () => setPermission(stockNotificationPermission());
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  async function save(changes) {
    try {
      await onSave(changes);
      setResult({message: "Préférences de notification enregistrées."});
    } catch (error) {
      setResult({message: error.message, error: true});
    }
  }

  async function allowNotifications() {
    setRequesting(true);
    try {
      const current = await requestStockNotificationPermission();
      setPermission(current);
      if (current === "granted") save({desktop: true});
      else setResult({message: current === "denied" ? "Le navigateur a refusé l’autorisation." : "Autorisation en attente."});
    } catch {
      setPermission(stockNotificationPermission());
      setResult({message: "Impossible de demander l’autorisation.", error: true});
    } finally {
      setRequesting(false);
    }
  }

  async function testSound() {
    try {
      if (!(await playStockNotificationSound())) throw new Error();
      setResult({message: "Son de test lancé."});
    } catch {
      setResult({message: "Impossible de jouer le son dans ce navigateur.", error: true});
    }
  }

  async function testNotification() {
    try {
      const displayed = await showStockBrowserNotification("Gestion Stock Pro", "Notification de test Engineering");
      if (!displayed) throw new Error();
      setResult({message: "Notification de test envoyée."});
    } catch {
      setPermission(stockNotificationPermission());
      setResult({message: "La notification de test n’a pas pu être affichée.", error: true});
    }
  }

  return <SettingCard icon={Bell} title="Préférences des notifications"
    description="Choisis comment recevoir les alertes de stock et de demandes de pièces.">
    <div className="stock-settings-toggles">
      <label><input type="checkbox" checked={value.dashboard} onChange={event => save({dashboard: event.target.checked})} /> Alertes du centre de contrôle</label>
      <label><input type="checkbox" checked={value.sound} onChange={event => save({sound: event.target.checked})} /> Son des notifications</label>
      <label><input type="checkbox" checked={value.desktop && permission === "granted"} disabled={permission !== "granted"}
        onChange={event => save({desktop: event.target.checked})} /> Notifications système</label>
    </div>
    <dl className="stock-settings-details">
      <div><dt>Notifications système</dt><dd>{permissionLabels[permission]}</dd></div>
      <div><dt>Notifications en arrière-plan</dt><dd>Indisponibles sur TEST</dd></div>
    </dl>
    <div className="stock-settings-actions">
      <button className="secondary stock-button" type="button" onClick={testSound}>Tester le son</button>
      {permission === "default" && <button className="secondary stock-button" type="button" disabled={requesting}
        onClick={allowNotifications}>Autoriser les notifications du navigateur</button>}
      {permission === "granted" && <button className="secondary stock-button" type="button" onClick={testNotification}>Tester la notification</button>}
    </div>
    <Result result={result} />
  </SettingCard>;
}

function BrandingSettings({value, companyName, onSave}) {
  const colorId = useId();
  const [draft, setDraft] = useState(value);
  const [result, setResult] = useState({});
  const [reading, setReading] = useState(false);
  const request = useRef(0);

  function update(key, value) {
    setDraft(current => ({...current, [key]: value}));
  }

  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const id = ++request.current;
    setResult({});
    setReading(true);
    try {
      const image = await prepareLogo(file);
      if (request.current === id) update("logo", image);
    } catch (error) {
      if (request.current === id) setResult({message: error.message, error: true});
    } finally {
      if (request.current === id) setReading(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    try {
      setDraft(await onSave(draft));
      setResult({message: "Identité visuelle enregistrée."});
    } catch (error) {
      setResult({message: error.message, error: true});
    }
  }

  return <SettingCard icon={Palette} title="Identité visuelle"
    description="Personnalise le nom, le logo et les couleurs de Gestion Stock Pro.">
    <form className="stock-settings-form" onSubmit={save}>
      <div className="stock-settings-brand">
        <div className="stock-settings-brand-preview" style={{"--preview-primary": draft.primary, "--preview-secondary": draft.secondary,
          "--preview-accent": draft.accent}}>
          <img src={draft.logo || "/engineering-logo.svg"} alt="Aperçu du logo" />
          <strong data-i18n-skip>{draft.displayName.trim() || companyName}</strong>
        </div>
        <div className="stock-settings-fields">
          <label>Nom affiché<input value={draft.displayName} maxLength={120} onChange={event => update("displayName", event.target.value)} /></label>
          <div className="stock-settings-logo-input">
            <label>Logo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={upload} /></label>
            <span>PNG, JPEG ou WebP · 2 Mo maximum</span>
            {draft.logo && <button type="button" className="secondary stock-button" disabled={reading} onClick={() => update("logo", "")}>
              Retirer le logo
            </button>}
          </div>
        </div>
      </div>
      <div className="stock-settings-colors">
        {brandColors.map(([key, title]) => <div className="stock-settings-field" key={key}>
          <label htmlFor={colorId + "-" + key}>{title}</label>
          <span><input id={colorId + "-" + key} type="color" value={draft[key].toLowerCase()}
            onChange={event => update(key, event.target.value)} /><code aria-hidden="true">{draft[key].toUpperCase()}</code></span>
        </div>)}
      </div>
      <label>Domaine actif (TEST)<input value={new URL(STOCK_PRO_TEST_ORIGIN).hostname} readOnly /></label>
      <div className="stock-settings-actions">
        <button className="primary stock-button" type="submit" disabled={reading}>Enregistrer l’identité visuelle</button>
        <button className="secondary stock-button" type="button" disabled={reading}
          onClick={() => setDraft({...DEFAULT_STOCK_BRANDING})}>Rétablir l’identité Engineering</button>
      </div>
      <Result result={result} />
    </form>
  </SettingCard>;
}

function CompanySettings({value, onSave}) {
  const currencyId = useId();
  const [draft, setDraft] = useState(value);
  const [result, setResult] = useState({});
  const update = (key, field) => setDraft(current => ({...current, [key]: field}));
  async function save(event) {
    event.preventDefault();
    try {
      setDraft(await onSave(draft));
      setResult({message: "Coordonnées et devise enregistrées."});
    } catch (error) {
      setResult({message: error.message, error: true});
    }
  }

  return <SettingCard icon={Building2} title="Paramètres de l’entreprise"
    description="Les coordonnées figurent sur les dossiers imprimés. La devise s’applique aux montants du stock d’essai.">
    <form className="stock-settings-form" onSubmit={save}>
      <div className="stock-settings-fields">
        {companyFields.map(([key, label, attributes]) => <label key={key}>{label}
          <input {...attributes} value={draft[key]} onChange={event => update(key, event.target.value)} />
        </label>)}
        <div className="stock-settings-field"><label htmlFor={currencyId}>Devise</label>
          <select id={currencyId} value={draft.currency} onChange={event => update("currency", event.target.value)}>
            {currencies.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select></div>
        <label className="stock-settings-wide">Adresse<textarea rows={2} maxLength={280} value={draft.address}
          onChange={event => update("address", event.target.value)} /></label>
      </div>
      <div className="stock-settings-actions">
        <button className="primary stock-button" type="submit">Enregistrer les coordonnées</button>
      </div>
      <Result result={result} />
    </form>
  </SettingCard>;
}

export default function StockProSettings({settings, onSave, shared}) {
  return <div className="stock-settings">
    <p className="stock-settings-scope">{shared ? "L’identité et les coordonnées sont partagées dans le magasin TEST. Les alertes restent propres à ton navigateur." : "Réglages enregistrés dans ce navigateur pour ton compte sur TEST."}</p>
    <NotificationSettings value={settings.notifications} onSave={value => onSave("notifications", value)} />
    <BrandingSettings value={settings.branding} companyName={settings.company.name} onSave={value => onSave("branding", value)} />
    <CompanySettings value={settings.company} onSave={value => onSave("company", value)} />
  </div>;
}
