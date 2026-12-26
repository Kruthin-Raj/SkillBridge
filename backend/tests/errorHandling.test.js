import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mapDbError, sanitizeDbErrorMessage, DOWNTIME_MESSAGE } from '../src/utils/dbError.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

const SENSITIVE_TERMS = [
  'exchanges_listing_id_proposer_id_key',
  'bids_listing_id_bidder_id_key',
  'users_email_key',
  'listing_id',
  'proposer_id',
  'bidder_id',
  'applicant_id',
  'reviewer_id',
  'college_id',
  'password_hash',
  'public.',
];

test('mapDbError maps duplicate constraint violations to 409 without leaking DB identifiers', () => {
  const cases = [
    {
      error: {
        code: '23505',
        message: 'duplicate key value violates unique constraint "exchanges_listing_id_proposer_id_key"',
      },
      expectedStatus: 409,
      expectedSnippet: 'already proposed a swap',
    },
    {
      error: {
        code: '23505',
        message: 'duplicate key value violates unique constraint "bids_listing_id_bidder_id_key"',
      },
      expectedStatus: 409,
      expectedSnippet: 'already placed a bid',
    },
    {
      error: {
        code: '23505',
        message: 'duplicate key value violates unique constraint "team_applications_listing_id_applicant_id_key"',
      },
      expectedStatus: 409,
      expectedSnippet: 'already applied',
    },
    {
      error: {
        code: '23505',
        message: 'duplicate key value violates unique constraint "reviews_listing_id_reviewer_id_key"',
      },
      expectedStatus: 409,
      expectedSnippet: 'already submitted a review',
    },
    {
      error: {
        code: '23505',
        message: 'duplicate key value violates unique constraint "users_email_key"',
      },
      expectedStatus: 409,
      expectedSnippet: 'account with this email already exists',
    },
  ];

  for (const c of cases) {
    const res = mapDbError(c.error);
    assert.equal(res.status, c.expectedStatus);
    assert.ok(res.message.toLowerCase().includes(c.expectedSnippet));
    for (const term of SENSITIVE_TERMS) {
      assert.equal(res.message.includes(term), false, `Leaked sensitive term "${term}" in: ${res.message}`);
    }
  }
});

test('mapDbError maps FK, not-null, check, invalid UUID, and downtime errors safely', () => {
  assert.deepEqual(
    mapDbError({ code: '23503', message: 'insert on table "exchanges" violates foreign key constraint "exchanges_listing_id_fkey"' }),
    { status: 400, message: 'The referenced item could not be found or is no longer available.' }
  );
  assert.deepEqual(
    mapDbError({ code: '23502', message: 'null value in column "title" of relation "listings" violates not-null constraint' }),
    { status: 400, message: 'Some required information is missing. Please check your input and try again.' }
  );
  assert.deepEqual(
    mapDbError({ code: '23514', message: 'new row violates check constraint "exchanges_not_self"' }),
    { status: 400, message: 'You cannot propose a swap on your own listing.' }
  );
  assert.deepEqual(
    mapDbError({ code: '22P02', message: 'invalid input syntax for type uuid: "not-a-uuid"' }),
    { status: 400, message: 'Invalid input or identifier format. Please check your request and try again.' }
  );
  assert.deepEqual(
    mapDbError({ message: '<html><body>502 Bad Gateway</body></html>' }),
    { status: 503, message: DOWNTIME_MESSAGE }
  );
  assert.equal(
    sanitizeDbErrorMessage({ message: 'column "secret_col" of relation "users" does not exist' }).includes('secret_col'),
    false
  );
});

test('errorHandler scrubs sensitive DB text even on unexpected errors', () => {
  let capturedStatus = null;
  let capturedBody = null;
  const res = {
    status(code) {
      capturedStatus = code;
      return this;
    },
    json(body) {
      capturedBody = body;
      return this;
    },
  };

  errorHandler(
    new Error('duplicate key value violates unique constraint "exchanges_listing_id_proposer_id_key"'),
    {},
    res,
    () => {}
  );

  assert.equal(capturedStatus, 500);
  assert.equal(capturedBody.error, 'Internal server error');
  if (capturedBody.details) {
    assert.equal(capturedBody.details.includes('exchanges_listing_id_proposer_id_key'), false);
    assert.equal(capturedBody.details.includes('proposer_id'), false);
  }
});

test('POST /api/exchanges prevents duplicate swap proposals cleanly with 409', async () => {
  const { createApp } = await import('../src/app.js');
  const { db, TABLES } = await import('../src/db/index.js');
  const { memoryDb } = await import('../src/db/memory.js');
  const { signToken } = await import('../src/middleware/requireAuth.js');

  const originalDb = { ...db };
  Object.assign(db, memoryDb);
  assert.equal(db.kind, 'memory');

  const college = await db.insert(TABLES.colleges, { domain: 'apollouniversity.edu.in', name: 'Apollo University' });
  const owner = await db.insert(TABLES.users, {
    email: 'owner@apollouniversity.edu.in',
    college_id: college.id,
    full_name: 'Owner Student',
    is_blocked: false,
  });
  const proposer = await db.insert(TABLES.users, {
    email: 'proposer@apollouniversity.edu.in',
    college_id: college.id,
    full_name: 'Proposer Student',
    is_blocked: false,
  });
  const listing = await db.insert(TABLES.listings, {
    owner_id: owner.id,
    mode: 'exchange',
    title: 'Teach React for Python',
    college_id: college.id,
    description: 'Looking to swap React tutoring for Python basics',
    skill_offered: 'React',
    skill_wanted: 'Python',
    status: 'open',
    worker_status: 'todo',
  });

  const token = signToken(proposer);
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const first = await fetch(`${baseUrl}/api/exchanges`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ listing_id: listing.id, message: 'Let us swap skills!' }),
    });
    assert.equal(first.status, 201);

    const second = await fetch(`${baseUrl}/api/exchanges`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ listing_id: listing.id, message: 'Proposing again!' }),
    });
    assert.equal(second.status, 409);
    const body = await second.json();
    assert.equal(body.error, 'You have already proposed a swap for this listing.');
    assert.equal(body.error.includes('exchanges_listing_id_proposer_id_key'), false);

    // Also verify GET /api/listings/:id returns my_exchange for the proposer
    const detail = await fetch(`${baseUrl}/api/listings/${listing.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(detail.status, 200);
    const detailBody = await detail.json();
    assert.equal(detailBody.listing.my_exchange?.status, 'pending');

    // Proposer cannot accept their own proposal
    const selfAccept = await fetch(`${baseUrl}/api/exchanges/${detailBody.listing.my_exchange.id}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(selfAccept.status, 403);

    // Proposer can edit their pending swap proposal, and owner sees is_edited: true
    const editRes = await fetch(`${baseUrl}/api/exchanges/${detailBody.listing.my_exchange.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ message: 'Updated swap proposal message!' }),
    });
    assert.equal(editRes.status, 200);
    const editBody = await editRes.json();
    assert.equal(editBody.exchange.message, 'Updated swap proposal message!');
    assert.equal(editBody.exchange.is_edited, true);

    const ownerToken = signToken(owner);
    const ownerListRes = await fetch(`${baseUrl}/api/exchanges`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(ownerListRes.status, 200);
    const ownerListBody = await ownerListRes.json();
    const received = ownerListBody.exchanges.find((e) => e.id === detailBody.listing.my_exchange.id);
    assert.equal(received.message, 'Updated swap proposal message!');
    assert.equal(received.is_edited, true);
  } finally {
    Object.assign(db, originalDb);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('GET /api/dashboard returns workspace conversations with sanitized image previews', async () => {
  const { createApp } = await import('../src/app.js');
  const { db, TABLES } = await import('../src/db/index.js');
  const { memoryDb } = await import('../src/db/memory.js');
  const { signToken } = await import('../src/middleware/requireAuth.js');

  const originalDb = { ...db };
  Object.assign(db, memoryDb);

  const owner = await db.insert(TABLES.users, {
    email: 'dash-owner@apollouniversity.edu.in',
    full_name: 'Dash Owner',
    is_blocked: false,
  });
  const teammate = await db.insert(TABLES.users, {
    email: 'dash-member@apollouniversity.edu.in',
    full_name: 'Dash Member',
    is_blocked: false,
  });

  // Open team listing with accepted member (should appear in conversations)
  const teamListing = await db.insert(TABLES.listings, {
    owner_id: owner.id,
    mode: 'team',
    title: 'Hackathon Squad',
    description: 'Building an AI campus helper',
    people_required: 3,
    status: 'open',
    worker_status: 'todo',
  });
  await db.insert('team_applications', {
    listing_id: teamListing.id,
    applicant_id: teammate.id,
    message: 'Count me in',
    status: 'accepted',
  });
  await db.insert(TABLES.messages, {
    listing_id: teamListing.id,
    sender_id: teammate.id,
    content: '[IMG]data:image/png;base64,AAA[/IMG]\nUploaded wireframe',
  });

  // Open listing with no accepted participants or messages (should NOT clutter Messages)
  await db.insert(TABLES.listings, {
    owner_id: owner.id,
    mode: 'freelance',
    title: 'Unassigned Task',
    description: 'Still waiting for bids',
    budget: 500,
    deadline: new Date(Date.now() + 86400000).toISOString(),
    status: 'open',
    worker_status: 'todo',
  });

  const memberToken = signToken(teammate);
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const res = await fetch(`${baseUrl}/api/dashboard`, {
      headers: { Authorization: `Bearer ${memberToken}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(Array.isArray(body.conversations), true);
    const teamConv = body.conversations.find((c) => c.listing_id === teamListing.id);
    assert.ok(teamConv, 'Accepted team member should see open team workspace conversation');
    assert.equal(teamConv.last_message.content, 'Uploaded wireframe');
    assert.equal(teamConv.last_message.has_image, true);
    assert.equal(teamConv.last_message.sender_name, 'You');
    assert.equal(body.conversations.some((c) => c.listing_title === 'Unassigned Task'), false);
  } finally {
    Object.assign(db, originalDb);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Reviews API handles image fallback, rating recalculation, and reviewer/listing enrichment', async () => {
  const { createApp } = await import('../src/app.js');
  const { db, TABLES } = await import('../src/db/index.js');
  const { memoryDb } = await import('../src/db/memory.js');
  const { signToken } = await import('../src/middleware/requireAuth.js');
  const { ApiError } = await import('../src/utils/ApiError.js');

  const originalDb = { ...db };
  Object.assign(db, memoryDb);

  // Simulate missing reviews.image_url column in Supabase on first insert with image_url
  const baseInsert = memoryDb.insert.bind(memoryDb);
  db.insert = async (table, row) => {
    if (table === TABLES.reviews && Object.prototype.hasOwnProperty.call(row, 'image_url')) {
      const err = new ApiError(500, 'Unable to save some fields right now. Please try again later.');
      err.dbCode = 'PGRST204';
      err.rawMessage = "Could not find the 'image_url' column of 'reviews' in the schema cache";
      throw err;
    }
    return baseInsert(table, row);
  };

  const college = await db.insert(TABLES.colleges, { domain: 'apollouniversity.edu.in', name: 'Apollo University' });
  const owner = await db.insert(TABLES.users, {
    email: 'rev-owner@apollouniversity.edu.in',
    college_id: college.id,
    full_name: 'Review Owner',
    is_blocked: false,
    rating_average: 0,
    rating_count: 0,
  });
  const worker = await db.insert(TABLES.users, {
    email: 'rev-worker@apollouniversity.edu.in',
    college_id: college.id,
    full_name: 'Review Worker',
    is_blocked: false,
    rating_average: 0,
    rating_count: 0,
  });
  const listing = await db.insert(TABLES.listings, {
    owner_id: owner.id,
    mode: 'freelance',
    title: 'Build Campus Poster',
    college_id: college.id,
    description: 'Design an event poster',
    budget: 300,
    deadline: new Date(Date.now() + 86400000).toISOString(),
    status: 'completed',
    worker_status: 'review',
  });
  await db.insert(TABLES.bids, {
    listing_id: listing.id,
    bidder_id: worker.id,
    amount: 300,
    message: 'Happy to help',
    status: 'accepted',
  });

  const ownerToken = signToken(owner);
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const createRes = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({
        listing_id: listing.id,
        reviewee_id: worker.id,
        rating: 5,
        comment: 'Great poster!',
        image_url: 'data:image/png;base64,BBB',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.review.comment, 'Great poster!');
    assert.equal(created.review.image_url, 'data:image/png;base64,BBB');
    assert.equal(created.reviewee.rating_average, 5);
    assert.equal(created.reviewee.rating_count, 1);

    // Check by reviewee (Received), by reviewer (Given), and by listing
    const [receivedRes, givenRes, listingRevRes] = await Promise.all([
      fetch(`${baseUrl}/api/reviews?user_id=${worker.id}`, { headers: { Authorization: `Bearer ${ownerToken}` } }),
      fetch(`${baseUrl}/api/reviews?reviewer_id=${owner.id}`, { headers: { Authorization: `Bearer ${ownerToken}` } }),
      fetch(`${baseUrl}/api/reviews?listing_id=${listing.id}`, { headers: { Authorization: `Bearer ${ownerToken}` } }),
    ]);

    assert.equal(receivedRes.status, 200);
    assert.equal(givenRes.status, 200);
    assert.equal(listingRevRes.status, 200);

    const receivedBody = await receivedRes.json();
    const givenBody = await givenRes.json();
    const listingRevBody = await listingRevRes.json();

    assert.equal(receivedBody.reviews.length, 1);
    assert.equal(receivedBody.reviews[0].reviewer?.full_name, 'Review Owner');
    assert.equal(receivedBody.reviews[0].listing?.title, 'Build Campus Poster');
    assert.equal(givenBody.reviews.length, 1);
    assert.equal(givenBody.reviews[0].reviewee?.full_name, 'Review Worker');
    assert.equal(listingRevBody.reviews.length, 1);
  } finally {
    Object.assign(db, originalDb);
    await new Promise((resolve) => server.close(resolve));
  }
});
