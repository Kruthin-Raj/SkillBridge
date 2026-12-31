import { api } from './api';

/** Notifications on this phone or computer, also while SkillBridge is closed. */

const flag = (userId) => `skillbridge.push.${userId}`;
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** ready | blocked | iphone (has to be added to the Home Screen first) | unsupported */
export function pushSupport() {
  const able = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!able) return isApple() ? 'iphone' : 'unsupported';
  return Notification.permission === 'denied' ? 'blocked' : 'ready';
}

export const isPushOn = (userId) => pushSupport() === 'ready' && Notification.permission === 'granted' && localStorage.getItem(flag(userId)) === 'on';

const toBytes = (key) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const sameKey = (buffer, bytes) => {
  const old = new Uint8Array(buffer ?? 0);
  return old.length === bytes.length && old.every((b, i) => b === bytes[i]);
};

/** Some networks block the notification service, and the browser then never answers. */
const WAIT_MS = 20000;
const inTime = (work) => Promise.race([work, new Promise((_, stop) => setTimeout(() => stop(new Error('timeout')), WAIT_MS))]);

async function connect(welcome) {
  const { key } = await api.push.key();
  if (!key) throw new Error('Phone notifications are not set up on the server yet.');
  const bytes = toBytes(key);
  await navigator.serviceWorker.register('/sw.js');
  const { pushManager } = await navigator.serviceWorker.ready;
  let device = await pushManager.getSubscription();
  if (device && !sameKey(device.options.applicationServerKey, bytes)) {
    await device.unsubscribe();
    device = null;
  }
  try {
    device ??= await inTime(pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes }));
  } catch {
    throw new Error('Your browser could not reach its notification service. Try another network, or use Chrome, Edge or Firefox.');
  }
  const { endpoint, keys } = device.toJSON();
  await api.push.save({ endpoint, keys, welcome });
}

/** Call this straight from a tap: browsers ignore the question otherwise. */
export async function turnPushOn(userId) {
  const answer = await Notification.requestPermission();
  if (answer !== 'granted') throw new Error('Your browser did not allow notifications.');
  await connect(true);
  localStorage.setItem(flag(userId), 'on');
}

/** Ends the connection in the browser. The server forgets it when the next message is refused. */
export async function disconnectPush() {
  if (!('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const device = await registration?.pushManager?.getSubscription();
  await device?.unsubscribe();
}

export async function turnPushOff(userId) {
  localStorage.removeItem(flag(userId));
  await disconnectPush();
}

/** Browsers change the address now and then, so it is sent again on every visit. */
export async function keepPushOn(userId) {
  if (isPushOn(userId)) await connect(false);
}
