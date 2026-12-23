import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellRing, Volume2, VolumeX, CheckCheck, AlertTriangle, ClipboardCheck, Clock3, Wrench, X, Smartphone, Package, Trash2 } from "lucide-react";
import { playNotificationSound, unlockAudio } from "./sounds.js";
import { BELL_INTERVAL_MS, shouldRefreshOnReturn } from "./refreshPolicy.js";
import "./notifications.css";

const SOUND_KEY = "engineering_notif_son";
const READ_KEY = "engineering_notif_lues";
const SEEN_KEY = "engineering_notif_vues";
const RANK = { alert: 0, action: 1, warning: 2, info: 3 };
const readLocal = key => { try { return new Set(JSON.parse(localStorage.getItem(key) || "[]")); } catch { return new Set(); } };
const writeLocal = (key, set) => { try { localStorage.setItem(key, JSON.stringify([...set].slice(-600))); } catch { /* plein */ } };
const b64ToBytes = value => { const pad = "=".repeat((4 - value.length % 4) % 4); const raw = atob((value + pad).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...raw].map(c => c.charCodeAt(0))); };
const lang = () => { try { return localStorage.getItem("engineering_language") === "en" ? "en-GB" : "fr-FR"; } catch { return "fr-FR"; } };
const when = value => { const s = String(value || "").replace(" ", "T"); const d = new Date(s.length === 10 ? s + "T08:00:00" : s); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(lang(), { day: "numeric", month: "short", hour: s.length > 10 ? "2-digit" : undefined, minute: s.length > 10 ? "2-digit" : undefined }); };
const ICONS = { alert: AlertTriangle, action: ClipboardCheck, warning: Clock3, info: Wrench };

export default function NotificationBell({ api, onNavigate }) {
  const [data, setData] = useState({ items: [], push: { disponible: false, cle: "" }, serveurEtat: false });
  const [open, setOpen] = useState(false);
  const [sound, setSound] = useState(() => localStorage.getItem(SOUND_KEY) !== "off");
  const [localRead, setLocalRead] = useState(() => readLocal(READ_KEY));
  const [pushState, setPushState] = useState("idle");
  const [pushMessage, setPushMessage] = useState("");
  const [ring, setRing] = useState(false);
  const first = useRef(true);
  const lastLoad = useRef(0);
  const box = useRef(null);

  const isRead = useCallback(item => item.lu || localRead.has(item.cle), [localRead]);
  const load = useCallback(async () => {
    lastLoad.current = Date.now();
    try {
      const next = await api("/api/notifications");
      setData(next);
      const seen = readLocal(SEEN_KEY);
      const fresh = (next.items || []).filter(item => !item.lu && !seen.has(item.cle));
      if (fresh.length) {
        fresh.forEach(item => seen.add(item.cle)); writeLocal(SEEN_KEY, seen);
        if (!first.current) {
          const top = fresh.sort((a, b) => RANK[a.niveau] - RANK[b.niveau])[0];
          if (localStorage.getItem(SOUND_KEY) !== "off") playNotificationSound(fresh.some(i => i.type === "stock") ? "stock" : top.niveau);
          setRing(true); setTimeout(() => setRing(false), 1600);
        }
      }
      first.current = false;
    } catch { /* hors ligne : on garde la liste précédente */ }
  }, [api]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("notif")) { setOpen(true); url.searchParams.delete("notif"); window.history.replaceState(null, "", url.pathname + url.search + url.hash); }
    load();
    // Application cachée : aucune vérification. Au retour, mise à jour si la liste a plus d'une minute.
    const visible = () => document.visibilityState === "visible";
    const timer = setInterval(() => { if (visible()) load(); }, BELL_INTERVAL_MS);
    const onReturn = () => { if (visible() && shouldRefreshOnReturn(lastLoad.current)) load(); };
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    const onMessage = event => { if (event.data?.type === "engineering-notification") { setOpen(true); load(); } };
    navigator.serviceWorker?.addEventListener?.("message", onMessage);
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => { clearInterval(timer); window.removeEventListener("focus", onReturn); document.removeEventListener("visibilitychange", onReturn); navigator.serviceWorker?.removeEventListener?.("message", onMessage); };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const close = event => { if (box.current && !box.current.contains(event.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) { setPushState("unsupported"); return; }
      const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
      const sub = await reg?.pushManager?.getSubscription().catch(() => null);
      if (sub) setPushState("on");
    })();
  }, []);

  const items = data.items || [];
  const unread = items.filter(item => !isRead(item));
  const markRead = async keys => {
    if (!keys.length) return;
    const next = new Set(localRead); keys.forEach(k => next.add(k)); setLocalRead(next); writeLocal(READ_KEY, next);
    api("/api/notifications/lu", { method: "POST", body: JSON.stringify({ cles: keys }) }).catch(() => {});
  };
  // Suppression définitive des notifications déjà lues (elles ne reviennent plus pour cet utilisateur).
  const readItems = items.filter(isRead);
  const removeRead = async () => {
    if (!readItems.length) return;
    if (!window.confirm("Supprimer définitivement les " + readItems.length + " notification(s) déjà lue(s) ?")) return;
    const keys = readItems.map(i => i.cle);
    setData(d => ({ ...d, items: (d.items || []).filter(i => !keys.includes(i.cle)) }));
    api("/api/notifications/supprimer", { method: "POST", body: JSON.stringify({ cles: keys }) }).catch(() => load());
  };
  const openItem = item => { markRead([item.cle]); setOpen(false); onNavigate?.(item.link?.module, item.link?.preset); };
  const toggleSound = () => { const next = !sound; setSound(next); localStorage.setItem(SOUND_KEY, next ? "on" : "off"); if (next) playNotificationSound("info"); };
  const enablePush = async () => {
    setPushMessage("");
    try {
      if (!data.push?.cle) throw new Error("Notifications push non configurées sur le serveur.");
      if (Notification.permission === "denied") throw new Error("Les notifications sont bloquées pour ce site dans les réglages du navigateur.");
      setPushState("busy");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Autorisation refusée.");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(data.push.cle) });
      await api("/api/notifications/push", { method: "POST", body: JSON.stringify({ subscription: sub.toJSON() }) });
      setPushState("on");
    } catch (error) { setPushState("idle"); setPushMessage(error.message); }
  };
  const disablePush = async () => {
    const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
    const sub = await reg?.pushManager?.getSubscription().catch(() => null);
    if (sub) { await api("/api/notifications/push", { method: "DELETE", body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
    setPushState("idle");
  };
  const ios = /iphone|ipad/i.test(navigator.userAgent) && !window.matchMedia?.("(display-mode: standalone)").matches;
  const alertCount = unread.filter(i => i.niveau === "alert").length;

  return <div className="notifWrap" ref={box}>
    <button type="button" className={"topNotif" + (ring ? " ring" : "") + (alertCount ? " hasAlert" : "")} aria-label="Notifications" title="Notifications" onClick={() => { unlockAudio(); setOpen(v => !v); }}>
      {unread.length ? <BellRing /> : <Bell />}
      {unread.length > 0 && <b>{unread.length > 99 ? "99+" : unread.length}</b>}
    </button>
    {open && <section className="notifPanel" role="dialog" aria-label="Notifications">
      <header>
        <div><strong>Notifications</strong><small><span>{unread.length}</span> <span>non lue(s)</span></small></div>
        <button type="button" title={sound ? "Couper le son" : "Activer le son"} aria-label={sound ? "Couper le son" : "Activer le son"} onClick={toggleSound}>{sound ? <Volume2 /> : <VolumeX />}</button>
        <button type="button" title="Tout marquer comme lu" aria-label="Tout marquer comme lu" onClick={() => markRead(unread.map(i => i.cle))}><CheckCheck /></button>
        {data.serveurEtat && readItems.length > 0 && <button type="button" className="notifDelete" title="Supprimer les notifications lues" aria-label="Supprimer les notifications lues" onClick={removeRead}><Trash2 /></button>}
        <button type="button" aria-label="Fermer" onClick={() => setOpen(false)}><X /></button>
      </header>
      {pushState !== "unsupported" && <div className="notifPush">
        <Smartphone />
        {pushState === "on" ? <><span>Notifications push activées sur cet appareil.</span><button type="button" onClick={disablePush}>Désactiver</button></>
          : ios ? <span>Sur iPhone : ajoutez d'abord l'application à l'écran d'accueil pour recevoir les notifications push.</span>
          : <><span>Recevoir les alertes même application fermée.</span><button type="button" disabled={pushState === "busy" || !data.push?.disponible} onClick={enablePush}>Activer</button></>}
      </div>}
      {pushMessage && <div className="notifError">{pushMessage}</div>}
      <div className="notifList">
        {items.map(item => { const Icon = item.type === "stock" ? Package : ICONS[item.niveau] || Bell; return <button type="button" key={item.cle} className={"notifItem " + item.niveau + (item.type === "stock" ? " stock" : "") + (isRead(item) ? " read" : "")} onClick={() => openItem(item)}>
          <span className="notifIcon"><Icon /></span>
          <span className="notifText"><strong>{item.titre}</strong><span>{item.message}</span>{item.limite ? <small><span>Limite</span> {when(item.limite)}</small> : item.date ? <small>{when(item.date)}</small> : null}</span>
          {!isRead(item) && <i className="notifDot" />}
        </button>; })}
        {!items.length && <div className="notifEmpty"><Bell /><span>Aucune notification.</span></div>}
      </div>
    </section>}
  </div>;
}
