const permissionStatuses = new Set(["default", "denied", "granted"]);

export function stockNotificationPermission() {
  const notification = globalThis.window?.Notification;
  return typeof notification === "function" && permissionStatuses.has(notification.permission)
    ? notification.permission
    : "unsupported";
}

export async function requestStockNotificationPermission() {
  const status = stockNotificationPermission();
  if (status !== "default") return status;

  const notification = globalThis.window.Notification;
  if (typeof notification.requestPermission !== "function") return "unsupported";
  try {
    const result = await notification.requestPermission();
    return permissionStatuses.has(result) ? result : stockNotificationPermission();
  } catch {
    return stockNotificationPermission();
  }
}

async function closeAudio(context) {
  try {
    if (context && context.state !== "closed") await context.close();
  } catch {
    // Le navigateur a déjà relâché le contexte audio.
  }
}

export async function playStockNotificationSound() {
  const Audio = globalThis.window?.AudioContext || globalThis.window?.webkitAudioContext;
  if (typeof Audio !== "function") return false;

  let context;
  let timer;
  try {
    context = new Audio();
    if (context.state !== "running") {
      const resumed = context.resume();
      await Promise.race([resumed, new Promise(resolve => { timer = setTimeout(resolve, 800); })]);
    }
    if (context.state !== "running") {
      void closeAudio(context);
      return false;
    }

    const start = context.currentTime;
    const end = start + 0.28;
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(660, start);
    oscillator.frequency.setValueAtTime(880, start + 0.085);
    oscillator.frequency.setValueAtTime(1100, start + 0.17);
    volume.gain.setValueAtTime(0.001, start);
    volume.gain.exponentialRampToValueAtTime(0.08, start + 0.025);
    volume.gain.exponentialRampToValueAtTime(0.001, end);
    oscillator.connect(volume);
    volume.connect(context.destination);
    oscillator.onended = () => closeAudio(context);
    oscillator.start(start);
    oscillator.stop(end);
    return true;
  } catch {
    void closeAudio(context);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function showStockBrowserNotification(title, body) {
  if (stockNotificationPermission() !== "granted") return false;

  const options = { body, icon: "/icons/icon-192x192.svg" };
  try {
    const worker = await globalThis.navigator?.serviceWorker?.getRegistration?.();
    if (worker?.active && typeof worker.showNotification === "function") {
      await worker.showNotification(title, options);
      return true;
    }
  } catch {
    // Certains navigateurs ne peuvent notifier qu’en passant par la fenêtre.
  }

  try {
    new globalThis.window.Notification(title, options);
    return true;
  } catch {
    return false;
  }
}
