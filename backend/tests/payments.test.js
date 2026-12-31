process.env.NODE_ENV = 'test';
process.env.ADMIN_EMAIL = 'owner@pay.edu';
process.env.CASHFREE_APP_ID = 'test-app';
process.env.CASHFREE_SECRET_KEY = 'test-secret';
process.env.PAYMENT_FEE_PERCENT = '3';
process.env.CORS_ORIGIN = 'https://site.example';

import { createHmac } from 'node:crypto';
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fakeCashfree } from './fakeCashfree.js';

const bank = fakeCashfree();
const { db } = await import('../src/db/index.js');
const { memoryDb } = await import('../src/db/memory.js');
Object.assign(db, memoryDb);
const { createApp } = await import('../src/app.js');
const { signToken } = await import('../src/middleware/requireAuth.js');

let server;
let base;
let college;
before(async () => {
  college = await db.insert('colleges', { domain: 'pay.edu', name: 'Pay College' });
  server = createApp().listen(0);
  await new Promise((done) => server.once('listening', done));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

let count = 0;
const person = async (email) => {
  count += 1;
  const user = await db.insert('users', { email: email ?? `s${count}@pay.edu`, full_name: `Student ${count}`, college_id: college.id });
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
const PAYOUT = {
  name: 'Asha Rao', phone: '9876543210', upi: 'asha.rao@okbank', pan: 'abcpe1234f',
  id_type: 'voter_id', id_number: 'XGN3002623', consent: true,
};
/** A task with an accepted bid of ₹500, and a worker who can be paid. */
async function task({ payout = true, days = 3 } = {}) {
  const [owner, worker] = [await person(), await person()];
  const listing = await db.insert('listings', {
    owner_id: owner.id, college_id: college.id, mode: 'freelance', title: 'Design a poster', budget: 900, status: 'in_progress',
    deadline: new Date(Date.now() + days * 864e5).toISOString(),
  });
  const bid = await db.insert('bids', { listing_id: listing.id, bidder_id: worker.id, amount: 500, status: 'accepted' });
  await db.update('listings', { id: listing.id }, { accepted_bid_id: bid.id });
  if (payout) {
    assert.equal((await call(worker, 'PUT', '/payments/payout-account', PAYOUT)).status, 200);
    bank.approveVendors();
  }
  const look = async (who = owner) => (await call(who, 'GET', `/payments/listings/${listing.id}`)).payment;
  const order = () => call(owner, 'POST', `/payments/listings/${listing.id}/order`, { phone: '9876543210' });
  const row = () => db.findOne('payments', { listing_id: listing.id });
  const paid = async () => {
    await order();
    const { order_id: id } = await row();
    bank.pay(id);
    return look();
  };
  return { owner, worker, listing, bid, look, order, row, paid };
}
const near = (date, days) => assert.ok(Math.abs(date - Date.now() - days * 864e5) < 60_000, `${date} is not ${days} days away`);

test('payout details go to Cashfree and are not kept', async () => {
  const worker = await person();
  const saved = await call(worker, 'PUT', '/payments/payout-account', PAYOUT);
  assert.deepEqual(saved.account, { status: 'checking', destination: 'as•••@okbank' });
  const sent = bank.vendors.get(`sb_${worker.id.replace(/-/g, '')}`);
  assert.equal(sent.kyc_details.pan, 'ABCPE1234F');
  assert.equal(sent.kyc_details.voter_id, 'XGN3002623');
  const row = JSON.stringify(await db.findOne('payout_accounts', { user_id: worker.id }));
  for (const secret of ['ABCPE1234F', 'XGN3002623', '9876543210', 'asha.rao']) assert.equal(row.includes(secret), false);

  const bad = [{ pan: 'ABCDE1234F' }, { consent: false }, { upi: undefined }, { account_number: '123456789', ifsc: 'HDFC0001234' }, { phone: '12345' }];
  for (const change of bad) assert.equal((await call(worker, 'PUT', '/payments/payout-account', { ...PAYOUT, ...change })).status, 400);
  const other = await person();
  const refused = await call(other, 'PUT', '/payments/payout-account', { ...PAYOUT, pan: 'AAAPA0000A' });
  assert.equal(refused.status, 400);
  assert.equal(await db.findOne('payout_accounts', { user_id: other.id }), null);
});

test('the order fixes the worker share, from the bid and not the browser', async () => {
  const t = await task();
  const made = await call(t.owner, 'POST', `/payments/listings/${t.listing.id}/order`, { phone: '9876543210', amount: 1, total: 1 });
  assert.equal(made.status, 201);
  const row = await t.row();
  const order = bank.orders.get(row.order_id);
  assert.equal(order.order_amount, 515);
  assert.deepEqual(order.order_splits, [{ vendor_id: row.vendor_id, amount: 500 }]);
  assert.match(order.order_meta.return_url, /^https:\/\/site\.example\/payment\/return/);
  assert.equal(JSON.stringify(row).includes('9876543210'), false);
  // Pressing Pay again opens the same order
  assert.equal((await t.order()).session_id, made.session_id);
});

test('nobody else can pay, look or act', async () => {
  const t = await task();
  const stranger = await person();
  const { id } = (await t.paid());
  const path = `/payments/listings/${t.listing.id}`;
  assert.equal((await call(stranger, 'GET', path)).status, 403);
  assert.equal((await call(null, 'GET', path)).status, 401);
  assert.equal((await call(t.worker, 'POST', `${path}/order`, { phone: '9876543210' })).status, 403);
  for (const action of ['release', 'refund', 'dispute']) {
    assert.equal((await call(stranger, 'POST', `/payments/${id}/${action}`, { reason: 'long enough reason' })).status, 404);
  }
  assert.equal((await call(t.worker, 'POST', `/payments/${id}/release`)).status, 403);
  assert.equal((await call(t.owner, 'POST', `/payments/${id}/refund`)).status, 403);
  assert.equal((await call(t.owner, 'GET', '/payments/admin/all')).status, 403);
  assert.equal((await call(t.owner, 'POST', `/payments/admin/${id}/decide`, { decision: 'refund' })).status, 403);
  assert.equal((await t.look()).status, 'held');
});

test('paying waits for a worker who is set up', async () => {
  const t = await task({ payout: false });
  assert.equal((await t.order()).status, 409);
  await call(t.worker, 'PUT', '/payments/payout-account', PAYOUT);
  assert.equal((await t.order()).status, 409, 'Cashfree has not approved them yet');
  bank.approveVendors();
  assert.equal((await t.order()).status, 201);
});

test('money is held, then released once, and the task closes', async () => {
  const t = await task();
  await t.order();
  assert.equal((await t.look()).status, 'created', 'not paid until Cashfree says so');
  const held = await t.paid();
  assert.equal(held.status, 'held');
  assert.equal(held.hold_confirmed, true);
  const { order_id: orderId } = await t.row();
  near(bank.payoutDate(orderId), 8);

  // The post cannot change under the money, and nobody can claim a second payment
  assert.equal((await call(t.owner, 'PATCH', `/listings/${t.listing.id}/status`, { status: 'completed' })).status, 409);
  assert.equal((await call(t.owner, 'DELETE', `/listings/${t.listing.id}`)).status, 409);
  assert.equal((await call(t.worker, 'PATCH', `/listings/${t.listing.id}/settlement`, { status: 'confirmed' })).status, 409);
  assert.equal((await t.order()).status, 409);

  const results = await Promise.all([1, 2, 3].map(() => call(t.owner, 'POST', `/payments/${held.id}/release`)));
  assert.ok(results.some((r) => r.status === 200));
  assert.equal((await t.look()).status, 'released');
  near(bank.payoutDate(orderId), 0);
  assert.equal((await db.findOne('listings', { id: t.listing.id })).status, 'completed');
  assert.equal((await call(t.worker, 'POST', `/payments/${held.id}/refund`)).status, 409);
  const news = (await call(t.worker, 'GET', '/notifications')).notifications.map((n) => n.message);
  assert.ok(news.some((m) => m.includes('₹500 was released to you')), news.join(' | '));
});

test('a release that Cashfree does not confirm leaves the money held', async () => {
  const t = await task();
  const { id } = await t.paid();
  bank.down.add('settlement-eligibility');
  assert.equal((await call(t.owner, 'POST', `/payments/${id}/release`)).status, 503);
  assert.equal((await t.look()).status, 'held');
  assert.equal((await db.findOne('listings', { id: t.listing.id })).status, 'in_progress');
  bank.down.clear();
  assert.equal((await call(t.owner, 'POST', `/payments/${id}/release`)).payment.status, 'released');
});

test('a hold that could not be set is reported and tried again', async () => {
  const t = await task();
  bank.down.add('settlement-eligibility');
  assert.equal((await t.paid()).hold_confirmed, false);
  bank.down.clear();
  assert.equal((await t.look()).hold_confirmed, true);
});

test('the worker can give the money back, in full', async () => {
  const t = await task();
  const { id } = await t.paid();
  bank.refundStatus = 'PENDING';
  assert.equal((await call(t.worker, 'POST', `/payments/${id}/refund`)).payment.status, 'refunding');
  assert.equal((await t.order()).status, 409, 'no second payment while a refund is on its way');
  const { order_id: orderId, vendor_id: vendor } = await t.row();
  const refund = [...bank.refunds.values()].find((r) => r.order_id === orderId);
  assert.equal(refund.refund_amount, 515);
  assert.deepEqual(refund.refund_splits, [{ vendor_id: vendor, amount: 500 }]);
  refund.refund_status = 'SUCCESS';
  assert.equal((await t.look()).status, 'refunded');
  assert.equal([...bank.refunds.values()].filter((r) => r.order_id === orderId).length, 1);
  bank.refundStatus = 'SUCCESS';
  assert.equal((await t.order()).status, 201, 'the task can be paid again');
});

test('a refund without an answer is finished later, once', async () => {
  const t = await task();
  const { id } = await t.paid();
  bank.down.add('/refunds');
  assert.equal((await call(t.worker, 'POST', `/payments/${id}/refund`)).payment.status, 'refunding');
  bank.down.clear();
  assert.equal((await t.look()).status, 'refunded');
});

test('a cancelled refund goes to staff', async () => {
  const t = await task();
  const { id } = await t.paid();
  bank.refundStatus = 'CANCELLED';
  assert.equal((await call(t.worker, 'POST', `/payments/${id}/refund`)).payment.status, 'disputed');
  bank.refundStatus = 'SUCCESS';
  const owner = await person('owner@pay.edu');
  const done = await call(owner, 'POST', `/payments/admin/${id}/decide`, { decision: 'refund' });
  assert.equal(done.payment.status, 'refunded', 'a new refund ID is used');
});

test('a report stops the automatic release until staff decide', async () => {
  const t = await task();
  const { id } = await t.paid();
  const staff = (await db.findOne('users', { email: 'owner@pay.edu' })) ?? (await person('owner@pay.edu'));
  const owner = { ...staff, token: signToken(staff) };
  assert.equal((await call(owner, 'POST', `/payments/admin/${id}/decide`, { decision: 'refund' })).status, 409, 'nothing was reported');
  assert.equal((await call(t.owner, 'POST', `/payments/${id}/dispute`, { reason: 'short' })).status, 400);
  assert.equal((await call(t.owner, 'POST', `/payments/${id}/dispute`, { reason: 'Nothing was delivered' })).payment.status, 'disputed');
  near(bank.payoutDate((await t.row()).order_id), 30);
  const { payments } = await call(owner, 'GET', '/payments/admin/all');
  assert.equal(payments[0].status, 'disputed');
  assert.equal((await call(owner, 'POST', `/payments/admin/${id}/decide`, { decision: 'release' })).payment.status, 'released');
});

test('after the last day the payment counts as released', async () => {
  const t = await task();
  const { id } = await t.paid();
  await db.update('payments', { id }, { hold_until: new Date(Date.now() - 1000).toISOString() });
  assert.equal((await t.look()).status, 'released');
});

test('a second or late payment goes straight back', async () => {
  const t = await task();
  await t.paid();
  const first = await t.row();
  const copy = { ...first, id: undefined, order_id: 'sb_second', status: 'created', paid_at: null };
  delete copy.id;
  const second = await db.insert('payments', copy);
  bank.orders.set('sb_second', { order_id: 'sb_second', order_status: 'PAID', order_amount: 515, order_currency: 'INR' });
  assert.equal((await t.look()).status, 'held');
  assert.equal((await db.findOne('payments', { id: second.id })).status, 'refunded');

  const late = await task();
  await late.order();
  await db.remove('listings', { id: late.listing.id });
  const row = await late.row();
  bank.pay(row.order_id);
  await webhook({ type: 'PAYMENT_SUCCESS_WEBHOOK', data: { order: { order_id: row.order_id } } });
  assert.equal((await db.findOne('payments', { id: row.id })).status, 'refunded');
});

test('a payment of the wrong amount is not accepted', async () => {
  const t = await task();
  await t.order();
  const row = await t.row();
  Object.assign(bank.pay(row.order_id), { order_amount: 1 });
  assert.equal((await t.look()).status, 'created');
});

async function webhook(event, { secret = 'test-secret', tamper = '' } = {}) {
  const body = JSON.stringify(event, null, 1);
  const timestamp = String(Date.now());
  const signature = createHmac('sha256', secret).update(timestamp + body).digest('base64');
  const response = await fetch(`${base}/payments/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-webhook-timestamp': timestamp, 'x-webhook-signature': signature },
    body: body + tamper,
  });
  return response.status;
}

test('webhooks need the right signature, and are never believed on their own', async () => {
  const t = await task();
  await t.order();
  const { id, order_id: orderId } = await t.row();
  const event = { type: 'PAYMENT_SUCCESS_WEBHOOK', data: { order: { order_id: orderId }, payment: { payment_status: 'SUCCESS' } } };
  const status = async () => (await db.findOne('payments', { id })).status;
  assert.equal(await webhook(event, { secret: 'guess' }), 401);
  assert.equal(await webhook(event, { tamper: ' ' }), 401);
  assert.equal(await webhook(event), 200);
  assert.equal(await status(), 'created', 'Cashfree says the order is not paid');
  bank.pay(orderId);
  assert.equal(await webhook(event), 200);
  assert.equal(await webhook(event), 200);
  assert.equal(await status(), 'held');
  assert.equal(await webhook({ type: 'TEST', data: {} }), 200, 'the Test button in the dashboard works');
});

test('payments stay off when the tables are missing', async () => {
  const { paymentsEnabled } = await import('../src/services/paymentsService.js?copy=2');
  const original = db.hasTable;
  db.hasTable = async () => false;
  assert.equal(await paymentsEnabled(), false);
  db.hasTable = original;
  assert.equal(await paymentsEnabled(), true);
});
