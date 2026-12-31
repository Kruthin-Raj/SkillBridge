process.env.NODE_ENV = 'test';
process.env.ADMIN_EMAIL = 'owner@quick.edu';

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';

const { db } = await import('../src/db/index.js');
const { memoryDb } = await import('../src/db/memory.js');
Object.assign(db, memoryDb);
const { createApp } = await import('../src/app.js');
const { signToken } = await import('../src/middleware/requireAuth.js');

let server;
let base;
let college;
let other;
before(async () => {
  college = await db.insert('colleges', { domain: 'quick.edu', name: 'Quick College' });
  other = await db.insert('colleges', { domain: 'far.edu', name: 'Far College' });
  server = createApp().listen(0);
  await new Promise((done) => server.once('listening', done));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

let count = 0;
const person = async (at = college) => {
  count += 1;
  const user = await db.insert('users', { email: `q${count}@${at.domain}`, full_name: `Student ${count}`, college_id: at.id });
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
const XEROX = { title: 'Xerox 10 pages', description: 'Meet at the library', budget: 20, minutes: 10 };
const post = async (owner, more = {}) => {
  const made = await call(owner, 'POST', '/listings/quick', { ...XEROX, ...more });
  assert.equal(made.status, 201);
  return made.listing;
};
const onBoard = async (who, id) => (await call(who, 'GET', '/listings/quick')).listings.find((l) => l.id === id);
const news = async (who) => (await call(who, 'GET', '/notifications')).notifications.map((n) => n.message);

test('a quick task shows on the board, and afterwards who picked it', async () => {
  const [owner, picker, viewer] = [await person(), await person(), await person()];
  const task = await post(owner);
  assert.ok(Math.abs(new Date(task.deadline) - Date.now() - 600000) < 5000);
  assert.equal((await onBoard(viewer, task.id)).status, 'open');

  const picked = await call(picker, 'POST', `/listings/${task.id}/pick`);
  assert.equal(picked.status, 200);
  const seen = await onBoard(viewer, task.id);
  assert.equal(seen.status, 'in_progress');
  assert.equal(seen.picked_by.full_name, picker.full_name);
  assert.equal((await call(viewer, 'GET', '/listings')).listings.some((l) => l.id === task.id), false);
  assert.equal((await call(viewer, 'POST', `/listings/${task.id}/pick`)).status, 409);
});

test('only one of many simultaneous taps wins', async () => {
  const task = await post(await person());
  const people = await Promise.all(Array.from({ length: 8 }, () => person()));
  const results = await Promise.all(people.map((p) => call(p, 'POST', `/listings/${task.id}/pick`)));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, ...Array(7).fill(409)]);
  assert.equal((await db.findMany('bids', { listing_id: task.id })).length, 1);
});

test('only another student of the same college can pick, in time', async () => {
  const [owner, stranger, late] = [await person(), await person(other), await person()];
  const task = await post(owner);
  assert.equal((await call(null, 'POST', `/listings/${task.id}/pick`)).status, 401);
  assert.equal((await call(owner, 'POST', `/listings/${task.id}/pick`)).status, 403);
  assert.equal((await call(stranger, 'POST', `/listings/${task.id}/pick`)).status, 403);
  assert.equal(await onBoard(stranger, task.id), undefined);
  await db.update('listings', { id: task.id }, { deadline: new Date(Date.now() - 1000).toISOString() });
  assert.equal((await call(late, 'POST', `/listings/${task.id}/pick`)).status, 409);
  assert.equal(await onBoard(late, task.id), undefined);
});

test('the picker gives it back, the next student starts with an empty chat', async () => {
  const [owner, first, second] = [await person(), await person(), await person()];
  const task = await post(owner);
  await call(first, 'POST', `/listings/${task.id}/pick`);
  assert.equal((await call(first, 'POST', `/messages/${task.id}`, { content: 'My number is private' })).status, 201);
  assert.equal((await call(second, 'POST', `/listings/${task.id}/drop`)).status, 403);
  assert.equal((await call(first, 'POST', `/listings/${task.id}/drop`)).status, 200);
  assert.equal((await onBoard(second, task.id)).status, 'open');
  assert.equal((await call(first, 'GET', `/messages/${task.id}`)).status, 403);

  await new Promise((done) => setTimeout(done, 5));
  assert.equal((await call(second, 'POST', `/listings/${task.id}/pick`)).status, 200);
  assert.deepEqual((await call(second, 'GET', `/messages/${task.id}`)).messages, []);
  const chat = (await call(second, 'GET', '/dashboard')).conversations.find((c) => c.listing_id === task.id);
  assert.equal(chat.last_message, null);
});

test('a student who gave it back may pick it again, one who was replaced may not', async () => {
  const [owner, picker] = [await person(), await person()];
  const task = await post(owner);
  await call(picker, 'POST', `/listings/${task.id}/pick`);
  await call(picker, 'POST', `/listings/${task.id}/drop`);
  assert.equal((await call(picker, 'POST', `/listings/${task.id}/pick`)).status, 200);
  assert.equal((await call(owner, 'POST', `/listings/${task.id}/drop`)).status, 200);
  assert.equal((await call(picker, 'POST', `/listings/${task.id}/pick`)).status, 403);
  assert.ok((await news(picker)).some((m) => m.includes('Somebody else will do')));
});

test('the agreed price can change, only by the student who pays', async () => {
  const [owner, picker] = [await person(), await person()];
  const task = await post(owner);
  assert.equal((await call(owner, 'PATCH', `/listings/${task.id}/price`, { amount: 25 })).status, 200);
  await call(picker, 'POST', `/listings/${task.id}/pick`);
  assert.equal((await call(picker, 'PATCH', `/listings/${task.id}/price`, { amount: 500 })).status, 403);
  assert.equal((await call(owner, 'PATCH', `/listings/${task.id}/price`, { amount: 0 })).status, 400);
  assert.equal((await call(owner, 'PATCH', `/listings/${task.id}/price`, { amount: 30 })).listing.budget, 30);
  assert.equal((await db.findOne('bids', { listing_id: task.id })).amount, 30);
  assert.equal((await call(picker, 'GET', `/messages/${task.id}`)).messages[0].content, 'I changed the price from ₹25 to ₹30.');
});

test('once it is paid, the price and the pick stay', async () => {
  const [owner, picker] = [await person(), await person()];
  const task = await post(owner);
  await call(picker, 'POST', `/listings/${task.id}/pick`);
  assert.equal((await call(owner, 'PATCH', `/listings/${task.id}/settlement`, { status: 'sent', method: 'upi' })).status, 200);
  assert.equal((await call(owner, 'POST', `/listings/${task.id}/drop`)).status, 409);
  assert.equal((await call(owner, 'PATCH', `/listings/${task.id}/price`, { amount: 5 })).status, 409);
  assert.equal((await call(owner, 'PATCH', `/listings/${task.id}/status`, { status: 'completed' })).status, 200);
});

test('the payment details of one picker never reach the next', async () => {
  const [owner, first, second] = [await person(), await person(), await person()];
  const task = await post(owner);
  await call(first, 'POST', `/listings/${task.id}/pick`);
  await call(first, 'PATCH', `/listings/${task.id}/settlement`, { status: 'pending', upi_id: 'first@upi' });
  await call(first, 'POST', `/listings/${task.id}/drop`);
  await call(second, 'POST', `/listings/${task.id}/pick`);
  assert.equal((await call(owner, 'GET', `/listings/${task.id}/settlement`)).settlement.upi_id, '');
});

test('limits stop one student from flooding the board or taking everything', async () => {
  const [owner, more, picker] = [await person(), await person(), await person()];
  const tasks = [await post(owner), await post(owner), await post(owner)];
  assert.equal((await call(owner, 'POST', '/listings/quick', XEROX)).status, 409);
  for (const t of tasks) assert.equal((await call(picker, 'POST', `/listings/${t.id}/pick`)).status, 200);
  assert.equal((await call(picker, 'POST', `/listings/${(await post(more)).id}/pick`)).status, 409);
});

test('quick tasks take no bids and cannot be reopened or edited by the ordinary routes', async () => {
  const [owner, picker] = [await person(), await person()];
  const task = await post(owner);
  assert.equal((await call(picker, 'POST', '/bids', { listing_id: task.id, amount: 5, message: 'Me please' })).status, 400);
  assert.equal((await call(owner, 'PATCH', `/listings/${task.id}`, { budget: 5 })).status, 400);
  assert.equal((await call(owner, 'PATCH', `/listings/${task.id}/status`, { status: 'completed' })).status, 409);
  await call(picker, 'POST', `/listings/${task.id}/pick`);
  assert.equal((await call(owner, 'PATCH', `/listings/${task.id}/status`, { status: 'open' })).status, 409);
  const plain = await db.insert('listings', { owner_id: owner.id, college_id: college.id, mode: 'freelance', title: 'Poster', budget: 100, status: 'open', deadline: new Date(Date.now() + 864e5).toISOString() });
  assert.equal((await call(picker, 'POST', `/listings/${plain.id}/pick`)).status, 400);
});

test('classmates hear about a new task, its owner hears about the pick', async () => {
  const [owner, picker, stranger] = [await person(), await person(), await person(other)];
  const task = await post(owner, { title: 'Print hall ticket' });
  assert.ok((await news(picker)).some((m) => m.startsWith('Quick task for ₹20: "Print hall ticket"')));
  assert.ok(!(await news(owner)).some((m) => m.startsWith('Quick task') && m.includes('Print hall ticket')));
  assert.ok(!(await news(stranger)).some((m) => m.includes('Print hall ticket')));
  await call(picker, 'POST', `/listings/${task.id}/pick`);
  assert.ok((await news(owner)).includes(`${picker.full_name} picked your task "Print hall ticket"`));
  assert.ok(!(await news(owner)).some((m) => m.includes('New bid')));
  assert.ok(!(await news(picker)).some((m) => m.includes('Your bid was accepted')));
});

test('without the new column nothing is kept in memory by mistake', async () => {
  const fresh = await import('../src/modules/listings/quick.routes.js?fresh');
  const express = (await import('express')).default;
  const owner = await person();
  const had = db.hasColumn;
  db.hasColumn = async () => false;
  const app = express().use(express.json()).use('/listings', fresh.default);
  app.use((err, req, res, next) => res.status(err.status ?? 500).json({ error: err.message }));
  const own = app.listen(0);
  const response = await fetch(`http://127.0.0.1:${own.address().port}/listings/quick`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.token}` }, body: JSON.stringify(XEROX),
  });
  db.hasColumn = had;
  own.close();
  assert.equal(response.status, 503);
});
