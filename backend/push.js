import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { PushSubscriptions, Settings } from "./db.js";
import { norm, str } from "./validators.js";

const require = createRequire(import.meta.url);
const webpush = require("web-push");

const VAPID_SUBJECT =
  process.env.VAPID_SUBJECT || "mailto:pharmacy@ruralclinic.local";

let vapidPublicKey = null;
let pushConfigured = false;

export async function initPush() {
  let publicKey = process.env.VAPID_PUBLIC_KEY;
  let privateKey = process.env.VAPID_PRIVATE_KEY;

  if (!publicKey || !privateKey) {
    const saved = await Settings.get("vapid_keys");
    if (saved?.publicKey && saved?.privateKey) {
      publicKey = saved.publicKey;
      privateKey = saved.privateKey;
    } else {
      const generated = webpush.generateVAPIDKeys();
      publicKey = generated.publicKey;
      privateKey = generated.privateKey;
      await Settings.save("vapid_keys", {
        _id: "vapid_keys",
        publicKey,
        privateKey,
        createdAt: new Date().toISOString(),
      });
    }
  }

  webpush.setVapidDetails(VAPID_SUBJECT, publicKey, privateKey);
  vapidPublicKey = publicKey;
  pushConfigured = true;
  return publicKey;
}

export async function getVapidPublicKey() {
  if (!vapidPublicKey) await initPush();
  return vapidPublicKey;
}

function subscriptionKey(endpoint) {
  return createHash("sha256").update(String(endpoint)).digest("hex").slice(0, 32);
}

export async function saveSubscription({ subscription, user, deviceLabel = "" }) {
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    throw new Error("Invalid Web Push subscription payload.");
  }

  const key = subscriptionKey(subscription.endpoint);
  const ts = new Date().toISOString();
  const doc = {
    _id: key,
    endpoint: subscription.endpoint,
    keys: {
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
    },
    userId: user._id,
    role: user.role,
    patientId: user.patientId || null,
    userName: user.name,
    deviceLabel: str(deviceLabel, 120),
    createdAt: ts,
    updatedAt: ts,
  };
  return PushSubscriptions.save(key, doc);
}

export async function removeSubscription(endpoint) {
  if (!endpoint) return false;
  return PushSubscriptions.remove(subscriptionKey(endpoint));
}

export async function sendPushNotification({
  targetRole = null,
  patientId = null,
  userId = null,
  title,
  body,
  tag = "ruralclinic-alert",
  url = "/",
  data = {},
}) {
  if (!pushConfigured) await initPush();

  const subs = await PushSubscriptions.all();
  const matched = subs.filter((s) => {
    if (userId && s.userId !== userId) return false;
    if (targetRole && s.role !== targetRole) return false;
    if (patientId && norm(s.patientId) !== norm(patientId)) return false;
    return true;
  });

  if (matched.length === 0) {
    return { targeted: 0, sent: 0, failed: 0, removed: 0 };
  }

  const payload = JSON.stringify({
    title,
    body,
    tag,
    url,
    ...data,
    sentAt: new Date().toISOString(),
  });

  let sent = 0;
  let failed = 0;
  let removed = 0;

  await Promise.all(
    matched.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          payload,
          { TTL: 86400 },
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        if (err.statusCode === 404 || err.statusCode === 410) {
          await PushSubscriptions.remove(sub._id);
          removed += 1;
        }
      }
    }),
  );

  return { targeted: matched.length, sent, failed, removed };
}
