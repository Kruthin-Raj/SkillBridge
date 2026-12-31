process.env.NODE_ENV = 'test';
delete process.env.PREMIUM_ENABLED;
process.env.CASHFREE_APP_ID = 'test_app';
process.env.CASHFREE_SECRET_KEY = 'test_secret';

import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';

// The same library a browser's rules are written down in, used here to open the messages
const ece = createRequire(createRequire(import.meta.url).resolve('web-push'))('http_ece');
const { db } = await import('../src/db/index.js');
const { memoryDb } = await import('../src/db/memory.js');
Object.assign(db, memoryDb);
const { createApp } = await import('../src/app.js');
const { signToken } = await import('../src/middleware/requireAuth.js');
const { isPushService, matchesWords } = await import('../src/services/pushService.js');

const devices = new Map();
const inbox = [];
const answers = new Map();
const real = globalThis.fetch;
globalThis.fetch = async (url, options = {}) => {
  if (new URL(url).hostname !== 'fcm.googleapis.com') return real(url, options);
  const { ecdh, auth, name } = devices.get(url);
  const text = ece.decrypt(Buffer.from(options.body), { version: 'aes128gcm', privateKey: ecdh, authSecret: auth.toString('base64url') }).toString();
  inbox.push({ to: name, headers: options.headers, ...JSON.parse(text) });
  return new Response(null, { status: answers.get(url) ?? 201 });
};

let server;
let base;
let college;
let far;
before(async () => {
  college = await db.insert('colleges', { domain: 'push.edu', name: 'Push College' });
  far = await db.insert('colleges', { domain: 'far.edu', name: 'Far College' });
  server = createApp().listen(0);
  await new Promise((done) => server.once('listening', done));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());
beforeEach(async () => {
  inbox.length = 0;
  for (const d of await db.findMany('push_devices', {}, { limit: 1000 })) await db.remove('push_devices', { id: d.id });
});

let count = 0;
const person = async (at = college) => {
  count += 1;
  const user = await db.insert('users', { email: `u${count}@${at.domain}`, full_name: `Student ${count}`, college_id: at.id });
  return { ...user, token: signToken(user) };
};
const call = async (who, method, path, body) => {
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(who && { Authorization: `Bearer ${who.token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, ...(await response.json()) };
};
const phone = (name) => {
  const ecdh = createECDH('prime256v1');
  const p256dh = ecdh.generateKeys().toString('base64url');
  const auth = randomBytes(16);
  const endpoint = `https://fcm.googleapis.com/fcm/send/${randomBytes(8).toString('hex')}`;
  devices.set(endpoint, { ecdh, auth, name });
  return { endpoint, keys: { p256dh, auth: auth.toString('base64url') } };
};
const connect = async (who, device = phone(who.full_name)) => {
  assert.equal((await call(who, 'POST', '/push/devices', device)).status, 200);
  return device;
};
const quick = (who, more) => call(who, 'POST', '/listings/quick', { title: 'Xerox', description: 'Library', budget: 20, minutes: 10, ...more });

test('the server makes one key pair and shows only the public half', async () => {
  const me = await person();
  const [a, b] = await Promise.all([call(me, 'GET', '/push/key'), call(me, 'GET', '/push/key')]);
  assert.equal(a.key, b.key);
  assert.equal(Buffer.from(a.key, 'base64url').length, 65);
  const [saved] = await db.findMany('server_keys', {});
  assert.ok(!JSON.stringify(a).includes(saved.value.privateKey));
  assert.equal((await call(null, 'GET', '/push/key')).status, 401);
});

test('a new device gets one greeting, and visits after that stay quiet', async () => {
  const me = await person();
  const device = phone('me');
  await connect(me, { ...device, welcome: true });
  await connect(me, device);
  assert.deepEqual(inbox.map((m) => m.title), ['Notifications are on']);
  assert.equal((await db.findMany('push_devices', { user_id: me.id })).length, 1);
});

test('a quick task reaches classmates only, and expires with the task', async () => {
  const [owner, mate, stranger] = [await person(), await person(), await person(far)];
  for (const who of [owner, mate, stranger]) await connect(who);
  const { listing } = await quick(owner);
  assert.deepEqual(inbox.map((m) => m.to), [mate.full_name]);
  assert.equal(inbox[0].title, '₹20: Xerox');
  assert.equal(inbox[0].url, `/listings/${listing.id}`);
  assert.ok(Number(inbox[0].headers.TTL) <= 600);
});

test('picking, chat and giving back tell the other student', async () => {
  const [owner, mate] = [await person(), await person()];
  const { listing } = await quick(owner);
  await connect(owner);
  await connect(mate);
  await call(mate, 'POST', `/listings/${listing.id}/pick`);
  await call(mate, 'POST', `/messages/${listing.id}`, { content: 'On my way' });
  await call(owner, 'POST', `/messages/${listing.id}`, { content: '[IMG]data:image/png;base64,AAAA[/IMG]' });
  await call(mate, 'POST', `/listings/${listing.id}/drop`);
  assert.deepEqual(
    inbox.map((m) => [m.to, m.title, m.body]),
    [
      [owner.full_name, `${mate.full_name} picked your task`, 'Xerox. Say hello in the chat.'],
      [owner.full_name, mate.full_name, 'On my way'],
      [mate.full_name, owner.full_name, 'Sent a picture'],
      [owner.full_name, `${mate.full_name} gave back your task`, 'Xerox. Others can pick it now.'],
    ]
  );
});

test('a real picture fits in the chat, but a very long text does not', async () => {
  const [owner, mate] = [await person(), await person()];
  const { listing } = await quick(owner);
  await call(mate, 'POST', `/listings/${listing.id}/pick`);
  const send = async (content) => (await call(owner, 'POST', `/messages/${listing.id}`, { content })).status;
  const picture = `[IMG]data:image/jpeg;base64,${'A'.repeat(160000)}[/IMG]`;
  assert.equal(await send(picture), 201);
  assert.equal(await send(`${picture}\nHere it is`), 201);
  assert.equal(await send('x'.repeat(1001)), 400);
  assert.equal(await send(`${picture}\n${'x'.repeat(1001)}`), 400);
  assert.equal(await send(`[IMG]${'x'.repeat(2000)}[/IMG]`), 400);
});

test('an anonymous bid does not give the name away', async () => {
  const [owner, mate] = [await person(), await person()];
  await connect(owner);
  const { listing } = await call(owner, 'POST', '/listings', { mode: 'freelance', title: 'Poster', description: 'For the college fest', budget: 200, tags: [], deadline: new Date(Date.now() + 86400000).toISOString() });
  await call(mate, 'POST', '/bids', { listing_id: listing.id, amount: 150, message: 'I can do this', is_anonymous: true });
  assert.equal(inbox.length, 1);
  assert.ok(!JSON.stringify(inbox[0]).includes(mate.full_name));
});

test('switched-off kinds and blocked students get nothing', async () => {
  const [owner, quiet, blocked] = [await person(), await person(), await person()];
  await connect(quiet);
  await connect(blocked);
  await call(quiet, 'PATCH', '/users/me/details', { muted_types: ['quick_task'] });
  await db.update('users', { id: blocked.id }, { is_blocked: true });
  await quick(owner);
  assert.equal(inbox.length, 0);
});

test('a device belongs to whoever signed in last', async () => {
  const [first, second, owner] = [await person(), await person(), await person()];
  const shared = await connect(first);
  await connect(second, shared);
  await quick(owner);
  assert.equal(inbox.length, 1);
  assert.equal((await db.findMany('push_devices', { user_id: first.id })).length, 0);
});

test('a removed browser is forgotten, and failures never stop the post', async () => {
  const [owner, mate] = [await person(), await person()];
  const device = await connect(mate);
  answers.set(device.endpoint, 500);
  assert.equal((await quick(owner)).status, 201);
  assert.equal((await db.findMany('push_devices', {})).length, 1);
  answers.set(device.endpoint, 410);
  assert.equal((await quick(owner)).status, 201);
  assert.equal((await db.findMany('push_devices', {})).length, 0);
});

test('a student has at most five devices, the newest ones', async () => {
  const me = await person();
  for (let i = 0; i < 7; i += 1) await connect(me);
  assert.equal((await db.findMany('push_devices', { user_id: me.id })).length, 5);
});

test('the server never contacts an address that is not a notification service', async () => {
  const me = await person();
  const { keys } = phone('x');
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com:8080/x', 'https://evil.com/fcm.googleapis.com', 'file:///etc/passwd']) {
    assert.equal(isPushService(endpoint), false, endpoint);
    assert.equal((await call(me, 'POST', '/push/devices', { endpoint, keys })).status, 400);
  }
  for (const good of ['https://updates.push.services.mozilla.com/wpush/v2/a', 'https://web.push.apple.com/a', 'https://wns2-par02p.notify.windows.com/w/?token=a']) assert.ok(isPushService(good), good);
});

test('a campus change moves the devices too', async () => {
  const { moveToCampus } = await import('../src/utils/campus.js');
  const campus = await db.insert('colleges', { domain: 'push.edu/north', name: 'Push College' });
  const [me, owner] = [await person(), await person()];
  await connect(me);
  await moveToCampus(me, campus.id);
  await quick(owner);
  assert.equal(inbox.length, 0);
});

test('words are found at the start of a word', () => {
  const post = { title: 'Poster design', description: 'For C++ club', tags: ['Canva'] };
  for (const w of ['post', 'DESIGN', 'canva', 'c++']) assert.ok(matchesWords(post, [w]), w);
  for (const w of ['sign', 'logo', '.*']) assert.ok(!matchesWords(post, [w]), w);
  assert.ok(!matchesWords(post, undefined));
});

test('Premium stays off when only the Cashfree keys are set', async () => {
  const me = await person();
  assert.deepEqual(await call(null, 'GET', '/payments/config'), { status: 200, enabled: false, mode: 'sandbox', products: {} });
  assert.equal((await call(me, 'POST', '/payments/orders', { product: 'pass', phone: '9876543210' })).status, 503);
  assert.equal((await call(me, 'GET', '/payments/mine')).enabled, false);
  assert.equal((await call(null, 'POST', '/payments/webhook', { data: {} })).status, 401);
});
