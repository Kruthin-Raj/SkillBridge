process.env.NODE_ENV = 'test';

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

test('students only reach their own college and campus, and visitors reach nothing', async () => {
  const { createApp } = await import('../src/app.js');
  const { db, TABLES } = await import('../src/db/index.js');
  const { memoryDb } = await import('../src/db/memory.js');
  const { signToken } = await import('../src/middleware/requireAuth.js');
  const { addCampuses, collegesWithCampuses, removeCampus } = await import('../src/utils/campus.js');

  const originalDb = { ...db };
  Object.assign(db, memoryDb);

  const college = await db.insert(TABLES.colleges, { domain: 'shared.edu', name: 'Shared College' });
  const join = async (name) => {
    const user = await db.insert(TABLES.users, {
      email: `${name}@shared.edu`,
      full_name: name,
      is_blocked: false,
      college_id: college.id,
    });
    const listing = await db.insert(TABLES.listings, {
      owner_id: user.id,
      college_id: college.id,
      mode: 'exchange',
      title: `${name} teaches guitar`,
      status: 'open',
    });
    return { ...user, listing, token: signToken(user) };
  };
  const delhi = await join('delhi');
  const vellore = await join('vellore');

  const server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const call = async (path, who, method = 'GET', body) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(who && { Authorization: `Bearer ${who.token}` }) },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };

  try {
    for (const path of ['/listings', `/listings/${delhi.listing.id}`, `/users/${delhi.id}`, '/search?q=guitar']) {
      assert.equal((await call(path)).status, 401, `visitor ${path}`);
    }
    assert.equal((await call('/listings', delhi)).body.listings.length, 2);

    await addCampuses(college.id, ['Delhi', 'Vellore']);
    assert.equal((await call('/listings', delhi)).status, 403, 'a campus must be chosen first');

    const { campuses } = (await call('/auth/me', delhi)).body.college;
    const idOf = (name) => campuses.find((c) => c.name === name).id;
    assert.equal((await call('/users/me/campus', delhi, 'PUT', { campus_id: idOf('Delhi') })).status, 200);
    assert.equal((await call('/users/me/campus', vellore, 'PUT', { campus_id: idOf('Vellore') })).status, 200);
    assert.equal((await call('/users/me/campus', delhi, 'PUT', { campus_id: idOf('Vellore') })).status, 403, 'chosen once');

    assert.deepEqual((await call('/listings', delhi)).body.listings.map((l) => l.id), [delhi.listing.id]);
    for (const path of [`/listings/${vellore.listing.id}`, `/users/${vellore.id}`, `/listings?owner_id=${vellore.id}`]) {
      assert.equal((await call(path, delhi)).status, 403, path);
    }

    // Removing a campus must not lose people or posts
    await removeCampus(idOf('Delhi'));
    assert.equal((await collegesWithCampuses()).find((c) => c.id === college.id).campuses.length, 0);
    assert.equal((await call('/listings', delhi)).body.listings.length, 2);
  } finally {
    Object.assign(db, originalDb);
    await new Promise((resolve) => server.close(resolve));
  }
});
