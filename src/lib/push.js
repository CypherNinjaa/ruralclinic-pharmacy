import {
  getVapidPublicKey,
  subscribePush,
  unsubscribePush,
} from "./api.js";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export async function getPushStatus() {
  if (!isPushSupported()) {
    return { supported: false, permission: "unsupported", subscribed: false };
  }
  const permission = Notification.permission;
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  return {
    supported: true,
    permission,
    subscribed: Boolean(existing),
    endpoint: existing?.endpoint || null,
  };
}

export async function enableDevicePush() {
  if (!isPushSupported()) {
    throw new Error("Web Push notifications are not supported in this browser.");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Notification permission was blocked. Allow notifications in browser site settings."
        : "Notification permission was dismissed.",
    );
  }

  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;

  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    const keyRes = await getVapidPublicKey();
    const publicKey = keyRes?.data?.publicKey;
    if (!publicKey) {
      throw new Error("Server VAPID public key is missing.");
    }
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  await subscribePush(subscription.toJSON(), navigator.userAgent.slice(0, 100));
  return subscription;
}

export async function disableDevicePush() {
  if (!isPushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration("/sw.js");
  const existing = await reg?.pushManager.getSubscription();
  if (existing) {
    await unsubscribePush(existing.endpoint).catch(() => {});
    await existing.unsubscribe();
  }
}
