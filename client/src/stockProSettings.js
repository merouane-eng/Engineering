export const DEFAULT_STOCK_COUNTRY = "Algérie";

export const DEFAULT_STOCK_BRANDING = Object.freeze({
  displayName: "",
  logo: "",
  primary: "#315FAE",
  secondary: "#1E3A5F",
  accent: "#38A6A0"
});

const DEFAULT_NOTIFICATIONS = { dashboard: true, sound: true, desktop: false };
const CURRENCIES = new Set(["DZD", "EUR", "USD"]);
const COLOR = /^#[\da-f]{6}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOGO_PREFIX = /^data:image\/(png|jpeg|webp);base64,/;
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const STOCK_SETTINGS_KEY = "engineering.stock-pro.settings.v1:";

const asRecord = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const bounded = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";
const userKey = userId => {
  const id = String(userId ?? "").trim();
  return id ? STOCK_SETTINGS_KEY + id : "";
};

function defaults(legacy = {}) {
  const previous = asRecord(legacy);
  const legacyName = bounded(previous.company, 120);
  const meaningfulName = legacyName && legacyName.toLowerCase() !== "atelier de démonstration";
  return {
    company: {
      name: meaningfulName ? legacyName : "Engineering",
      legalName: "",
      taxNumber: "",
      phone: "",
      email: "",
      address: "",
      city: "",
      country: DEFAULT_STOCK_COUNTRY,
      currency: CURRENCIES.has(previous.currency) ? previous.currency : "DZD"
    },
    branding: { ...DEFAULT_STOCK_BRANDING },
    notifications: {
      ...DEFAULT_NOTIFICATIONS,
      dashboard: previous.notifications !== "Non"
    }
  };
}

function validLogo(value) {
  if (value === "") return value;
  const failure = "Choisissez un logo PNG, JPG ou WebP valide.";
  const prefix = typeof value === "string" ? LOGO_PREFIX.exec(value) : null;
  if (!prefix) throw new Error(failure);
  const payload = value.slice(prefix[0].length);
  const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
  const bytes = payload.length / 4 * 3 - padding;
  if (bytes > MAX_LOGO_BYTES) throw new Error("Le logo ne doit pas dépasser 2 Mo.");
  if (payload.length % 4 || !/^[A-Za-z\d+/]+={0,2}$/.test(payload)) throw new Error(failure);
  const header = atob(payload.slice(0, 16));
  const matches = {
    png: header.startsWith("\x89PNG\r\n\x1a\n"),
    jpeg: header.startsWith("\xff\xd8\xff"),
    webp: header.startsWith("RIFF") && header.slice(8, 12) === "WEBP"
  };
  if (!matches[prefix[1]]) throw new Error(failure);
  return value;
}

function sanitize(settings, baseline, strict) {
  const value = asRecord(settings);
  const company = asRecord(value.company);
  const branding = asRecord(value.branding);
  const notifications = asRecord(value.notifications);
  const name = bounded(company.name, 120);
  const email = bounded(company.email, 254);
  const validEmail = !email || EMAIL.test(email);
  const validCurrency = CURRENCIES.has(company.currency);
  if (strict && !name) throw new Error("Renseignez le nom commercial.");
  if (strict && !validEmail) throw new Error("Saisissez une adresse e-mail valide.");
  if (strict && company.currency != null && !validCurrency) throw new Error("Choisissez une devise parmi DZD, EUR et USD.");

  let logo = baseline.branding.logo;
  if (branding.logo != null) {
    try {
      logo = validLogo(branding.logo);
    } catch (error) {
      if (strict) throw error;
    }
  }

  function color(field) {
    const selection = branding[field];
    if (typeof selection === "string" && COLOR.test(selection)) return selection.toUpperCase();
    if (strict && selection != null) throw new Error("Saisissez les couleurs au format #RRGGBB.");
    return baseline.branding[field];
  }

  const preference = field => typeof notifications[field] === "boolean"
    ? notifications[field] : baseline.notifications[field];
  return {
    company: {
      name: name || baseline.company.name,
      legalName: bounded(company.legalName, 160),
      taxNumber: bounded(company.taxNumber, 64),
      phone: bounded(company.phone, 48),
      email: validEmail ? email : "",
      address: bounded(company.address, 280),
      city: bounded(company.city, 100),
      country: bounded(company.country, 100) || baseline.company.country,
      currency: validCurrency ? company.currency : baseline.company.currency
    },
    branding: {
      displayName: bounded(branding.displayName, 120),
      logo,
      primary: color("primary"),
      secondary: color("secondary"),
      accent: color("accent")
    },
    notifications: {
      dashboard: preference("dashboard"),
      sound: preference("sound"),
      desktop: preference("desktop")
    }
  };
}

export function readStockSettings(userId, legacy) {
  const baseline = defaults(legacy);
  const key = userKey(userId);
  if (!key) return baseline;
  try {
    return sanitize(JSON.parse(globalThis.localStorage.getItem(key)), baseline, false);
  } catch {
    return baseline;
  }
}

export function validateStockSettings(settings) {
  return sanitize(settings, defaults(), true);
}

export function saveStockSettings(userId, settings) {
  const key = userKey(userId);
  if (!key) throw new Error("Connectez-vous pour enregistrer vos paramètres de stock.");
  const saved = validateStockSettings(settings);
  try {
    globalThis.localStorage.setItem(key, JSON.stringify(saved));
  } catch (error) {
    const message = error?.name === "QuotaExceededError"
      ? "Le navigateur manque d’espace pour enregistrer ces paramètres. Réduisez la taille du logo."
      : "Le navigateur n’a pas pu enregistrer les paramètres de stock.";
    throw new Error(message, {cause: error});
  }
  return saved;
}
