process.env.NODE_ENV = 'test';
process.env.ADMIN_EMAIL = 'owner@prem.edu';
process.env.PREMIUM_ENABLED = 'true';
process.env.CASHFREE_APP_ID = 'test_app';
process.env.CASHFREE_SECRET_KEY = 'test_secret';
process.env.CASHFREE_MODE = 'sandbox';

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { fakeCashfree } from './fakeCashfree.js';

const { db } = await import('../src/db/index.js');
const { memoryDb } = await import('../src/db/memory.js');
Object.assign(db, memoryDb);
const { createApp } = await import('../src/app.js');
const { signToken } = await import('../src/middleware/requireAuth.js');
const bank = fakeCashfree();

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
let server;
let base;
let college;
before(async () => {
  college = await db.insert('colleges', { domain: 'prem.edu', name: 'Premium College' });
  server = createApp().listen(0);
  await new Promise((done) => server.once('listening', done));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

let count = 0;
const person = async (email) => {
  count += 1;
  const user = await db.insert('users', { email: email ?? `p${count}@prem.edu`, full_name: `Student ${count}`, college_id: college.id });
  return { ...user, token: signToken(user) };
};
const call = async (who, method, path, body, headers = {}) => {
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(who && { Authorization: `Bearer ${who.token}` }), ...headers },
    body: body && (typeof body === 'string' ? body : JSON.stringify(body)),
  });
  return { status: response.status, ...(await response.json()) };
};
const task = async (owner, title = 'Poster for the fest', more = {}) =>
  db.insert('listings', { owner_id: owner.id, college_id: college.id, mode: 'freelance', title, description: 'A1 size', tags: [], budget: 300, status: 'open', ...more });
const order = (who, product, listing, more = {}) => call(who, 'POST', '/payments/orders', { product, phone: '9876543210', ...(listing && { listing_id: listing.id }), ...more });
const orderIdOf = (id) => `sb_${id.replace(/-/g, '')}`;
const buy = async (who, product, listing) => {
  const made = await order(who, product, listing);
  assert.equal(made.status, 201, made.error?.message ?? made.message);
  bank.pay(orderIdOf(made.purchase.id));
  return (await call(who, 'GET', `/payments/orders/${made.purchase.id}`)).purchase;
};
const near = (date, expected) => assert.ok(Math.abs(new Date(date) - expected) < 10_000, `${date} is not near ${new Date(expected).toISOString()}`);

test('visitors see the prices, and an order carries only what Cashfree needs', async () => {
  const config = await call(null, 'GET', '/payments/config');
  assert.equal(config.enabled, true);
  assert.deepEqual([config.products.boost.price, config.products.urgent.price, config.products.pass.price], [19, 5, 49]);
  const me = await person();
  const made = await order(me, 'pass');
  const sent = bank.orders.get(orderIdOf(made.purchase.id));
  assert.equal(sent.order_amount, 49);
  assert.equal(sent.order_splits, undefined);
  assert.ok(!JSON.stringify(sent).includes(me.email));
  assert.ok(!JSON.stringify(await db.findMany('purchases', {})).includes('9876543210'));
});

test('a price from the browser is ignored', async () => {
  const me = await person();
  const made = await order(me, 'pass', null, { amount: 1, price: 1 });
  assert.equal(bank.orders.get(orderIdOf(made.purchase.id)).order_amount, 49);
});

test('a boost starts only after Cashfree says it is paid, and puts the post first', async () => {
  const owner = await person();
  const old = await task(owner, 'Older post');
  await task(owner, 'Newer post');
  const made = await order(owner, 'boost', old);
  assert.equal((await call(owner, 'GET', `/payments/orders/${made.purchase.id}`)).purchase.status, 'created');
  assert.ok(!(await db.findOne('listings', { id: old.id })).boosted_until);
  bank.pay(orderIdOf(made.purchase.id));
  assert.equal((await call(owner, 'GET', `/payments/orders/${made.purchase.id}`)).purchase.status, 'paid');
  near((await db.findOne('listings', { id: old.id })).boosted_until, Date.now() + 24 * HOUR);
  const { listings } = await call(await person(), 'GET', '/listings');
  assert.equal(listings[0].id, old.id);
  assert.equal(listings.filter((l) => l.id === old.id).length, 1);
});

test('an old boost no longer changes the order', async () => {
  const owner = await person();
  const past = await task(owner, 'Was boosted', { boosted_until: new Date(Date.now() - HOUR).toISOString(), created_at: new Date(Date.now() - 9 * DAY).toISOString() });
  const { listings } = await call(owner, 'GET', '/listings');
  assert.notEqual(listings[0].id, past.id);
});

test('many answers at the same moment give one boost', async () => {
  const owner = await person();
  const post = await task(owner);
  const { purchase } = await order(owner, 'boost', post);
  bank.pay(orderIdOf(purchase.id));
  await Promise.all(Array.from({ length: 8 }, () => call(owner, 'GET', `/payments/orders/${purchase.id}`)));
  near((await db.findOne('listings', { id: post.id })).boosted_until, Date.now() + 24 * HOUR);
});

test('only the owner can promote a post, and only while it is open', async () => {
  const owner = await person();
  const post = await task(owner);
  assert.equal((await order(await person(), 'boost', post)).status, 403);
  assert.equal((await order(owner, 'urgent', post)).status, 409);
  assert.equal((await order(owner, 'boost', await task(owner, 'Done', { status: 'completed' }))).status, 409);
  assert.equal((await order(owner, 'boost')).status, 400);
  assert.equal((await order(owner, 'boost', post, { phone: '12345' })).status, 400);
  assert.equal((await order(null, 'pass')).status, 401);
});

test('money goes back when the post closed before the payment arrived', async () => {
  const owner = await person();
  const post = await task(owner);
  const { purchase } = await order(owner, 'boost', post);
  await db.update('listings', { id: post.id }, { status: 'closed' });
  bank.pay(orderIdOf(purchase.id));
  assert.equal((await call(owner, 'GET', `/payments/orders/${purchase.id}`)).purchase.status, 'refunded');
  assert.equal(bank.refunds.size, 1);
  assert.ok(!(await db.findOne('listings', { id: post.id })).boosted_until);
});

test('urgent puts a quick task on top until its time is up', async () => {
  const owner = await person();
  const make = (title, minutes) => call(owner, 'POST', '/listings/quick', { title, budget: 20, minutes });
  await make('Soon', 10);
  const { listing } = await make('Later', 120);
  assert.equal((await order(owner, 'boost', listing)).status, 409);
  await buy(owner, 'urgent', listing);
  assert.equal((await db.findOne('listings', { id: listing.id })).boosted_until, listing.deadline);
  const board = await call(await person(), 'GET', '/listings/quick');
  assert.equal(board.listings[0].title, 'Later');
  assert.equal((await order(owner, 'urgent', listing)).status, 409);
});

test('the pass lasts 30 days, can be renewed in its last week and then adds to the end', async () => {
  const me = await person();
  await buy(me, 'pass');
  near((await db.findOne('users', { id: me.id })).premium_until, Date.now() + 30 * DAY);
  assert.equal((await order(me, 'pass')).status, 409);
  const first = (await db.findMany('purchases', { user_id: me.id }))[0];
  await db.update('purchases', { id: first.id }, { paid_at: new Date(Date.now() - 25 * DAY).toISOString() });
  await db.update('users', { id: me.id }, { premium_until: new Date(Date.now() + 5 * DAY).toISOString() });
  await buy(me, 'pass');
  near((await db.findOne('users', { id: me.id })).premium_until, Date.now() + 35 * DAY);
});

test('the pass has five free promotions and no more', async () => {
  const me = await person();
  const spend = (listing) => call(me, 'POST', '/payments/credit', { product: 'boost', listing_id: listing.id });
  assert.equal((await spend(await task(me))).status, 403);
  await buy(me, 'pass');
  for (let i = 0; i < 5; i += 1) assert.equal((await spend(await task(me, `Post ${i}`))).status, 201);
  assert.equal((await spend(await task(me, 'One too many'))).status, 403);
  const mine = await call(me, 'GET', '/payments/mine');
  assert.equal(mine.credits, 0);
  assert.equal(mine.purchases.length, 6);
});

test('colours, words and higher limits belong to the pass', async () => {
  const me = await person();
  const classmate = await person();
  assert.equal((await call(me, 'PATCH', '/users/me/details', { cover: 'violet' })).status, 403);
  assert.equal((await call(me, 'PATCH', '/users/me/details', { headline: 'Designer' })).status, 200);
  const quick = (i) => call(me, 'POST', '/listings/quick', { title: `Pen ${i}`, budget: 10, minutes: 60 });
  for (let i = 0; i < 3; i += 1) assert.equal((await quick(i)).status, 201);
  assert.equal((await quick(3)).status, 409);
  await buy(me, 'pass');
  assert.equal((await quick(3)).status, 201);
  assert.equal((await call(me, 'PATCH', '/users/me/details', { cover: 'violet', alert_words: ['logo'] })).status, 200);
  assert.equal((await call(classmate, 'GET', `/users/${me.id}`)).user.cover, 'violet');
  const post = await call(classmate, 'POST', '/listings', { mode: 'freelance', title: 'Logo for our club', description: 'Two colours, any style you like', budget: 200, tags: [], deadline: new Date(Date.now() + DAY).toISOString() });
  assert.equal(post.status, 201);
  const { notifications } = await call(me, 'GET', '/notifications');
  assert.ok(notifications.some((n) => n.type === 'post_alert' && n.listing_id === post.listing.id));
  await db.update('users', { id: me.id }, { premium_until: new Date(Date.now() - 1000).toISOString() });
  assert.equal((await call(classmate, 'GET', `/users/${me.id}`)).user.cover, '');
  assert.ok(!(await call(me, 'GET', '/notifications')).notifications.some((n) => n.type === 'post_alert'));
});

test('profile visits count people, not clicks, and never say who', async () => {
  const me = await person();
  await buy(me, 'pass');
  const [a, b] = [await person(), await person()];
  for (const who of [a, a, a, b, me]) await call(who, 'GET', `/users/${me.id}`);
  const mine = await call(me, 'GET', '/payments/mine');
  assert.equal(mine.views, 2);
  assert.ok(!JSON.stringify(mine).includes(a.id));
});

test('nobody can look at or use somebody else’s purchase', async () => {
  const { purchase } = await order(await person(), 'pass');
  const other = await person();
  assert.equal((await call(other, 'GET', `/payments/orders/${purchase.id}`)).status, 404);
  assert.equal((await call(other, 'GET', '/payments/admin/all')).status, 403);
  assert.equal((await call(other, 'POST', `/payments/admin/${purchase.id}/decide`, { decision: 'refund' })).status, 403);
});

test('a webhook needs Cashfree’s signature, and even then their API decides', async () => {
  const me = await person();
  const { purchase } = await order(me, 'pass');
  const body = JSON.stringify({ data: { order: { order_id: orderIdOf(purchase.id) } } });
  const time = String(Date.now());
  const signature = createHmac('sha256', 'test_secret').update(time + body).digest('base64');
  const send = (sig) => call(null, 'POST', '/payments/webhook', body, { 'x-webhook-timestamp': time, 'x-webhook-signature': sig });
  assert.equal((await send('bm9wZQ==')).status, 401);
  assert.equal((await send(signature)).status, 200);
  assert.ok(!(await db.findOne('users', { id: me.id })).premium_until);
  bank.pay(orderIdOf(purchase.id));
  assert.equal((await send(signature)).status, 200);
  near((await db.findOne('users', { id: me.id })).premium_until, Date.now() + 30 * DAY);
});

test('staff can refund a pass, which ends it', async () => {
  const admin = await person('owner@prem.edu');
  const me = await person();
  const bought = await buy(me, 'pass');
  const list = await call(admin, 'GET', '/payments/admin/all');
  assert.ok(list.purchases.some((p) => p.id === bought.id && p.buyer.name === me.full_name));
  const done = await call(admin, 'POST', `/payments/admin/${bought.id}/decide`, { decision: 'refund' });
  assert.equal(done.purchase.status, 'refunded');
  assert.equal((await db.findOne('users', { id: me.id })).premium_until, null);
  assert.equal((await call(admin, 'POST', `/payments/admin/${bought.id}/decide`, { decision: 'refund' })).status, 409);
});

test('when Cashfree is down nothing is charged or given', async () => {
  const me = await person();
  bank.down.add('POST /orders');
  assert.equal((await order(me, 'pass')).status, 503);
  bank.down.clear();
  assert.ok(!(await db.findOne('users', { id: me.id })).premium_until);
});
