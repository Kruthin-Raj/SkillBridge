process.env.NODE_ENV = 'test';
process.env.MAIL_DRIVER = 'console';

import test from 'node:test';
import assert from 'node:assert/strict';

const { db } = await import('../src/db/index.js');
const { memoryDb } = await import('../src/db/memory.js');
const { env } = await import('../src/config/env.js');
const otp = await import('../src/services/otpService.js');
const requests = await import('../src/services/collegeRequestsService.js');
Object.assign(db, memoryDb);

/** Issues a code and reads it from the console mailer. */
async function issue(email) {
  const lines = [];
  const original = console.log;
  console.log = (...args) => lines.push(args.join(' '));
  try {
    await otp.issueOtp(email);
  } finally {
    console.log = original;
  }
  return lines.join('\n').match(/\b\d{6}\b/)[0];
}
const wrong = (code) => String((Number(code) + 1) % 1000000).padStart(6, '0');

test('a code sent by one copy of the server works on another, once', async () => {
  const code = await issue('one@codes.edu');
  const otherCopy = await import('../src/services/otpService.js?copy=2');
  assert.equal(JSON.stringify(await db.findOne('otp_codes', { email: 'one@codes.edu' })).includes(code), false);
  assert.equal(await otherCopy.verifyOtp('one@codes.edu', code), true);
  await assert.rejects(otp.verifyOtp('one@codes.edu', code), /No code was requested/);
});

test('wrong, replaced, expired and foreign codes are refused', async () => {
  const first = await issue('two@codes.edu');
  await assert.rejects(otp.verifyOtp('two@codes.edu', wrong(first)), /not correct/);
  let second = await issue('two@codes.edu');
  while (second === first) second = await issue('two@codes.edu');
  await assert.rejects(otp.verifyOtp('two@codes.edu', first), /not correct/);
  await assert.rejects(otp.verifyOtp('other@codes.edu', second), /No code was requested/);
  await db.update('otp_codes', { email: 'two@codes.edu' }, { expires_at: new Date(Date.now() - 1000).toISOString() });
  await assert.rejects(otp.verifyOtp('two@codes.edu', second), /expired/);
});

test('guesses run out, also when they arrive together', async () => {
  const code = await issue('three@codes.edu');
  const results = await Promise.allSettled(Array.from({ length: 40 }, () => otp.verifyOtp('three@codes.edu', wrong(code))));
  const checked = results.filter((r) => /not correct/.test(r.reason?.message)).length;
  assert.ok(checked >= 1 && checked <= env.otp.maxAttempts, `${checked} guesses were checked`);
  for (let i = 0; i < env.otp.maxAttempts; i += 1) await otp.verifyOtp('three@codes.edu', wrong(code)).catch(() => {});
  await assert.rejects(otp.verifyOtp('three@codes.edu', code), /Too many wrong attempts/);
  assert.equal(await otp.verifyOtp('three@codes.edu', await issue('three@codes.edu')), true);
});

test('sign-up still needs the right code', async () => {
  const { registerWithOtp, resetPassword } = await import('../src/modules/auth/auth.service.js');
  await db.insert('colleges', { domain: 'codes.edu', name: 'Codes College' });
  const code = await issue('four@codes.edu');
  await assert.rejects(registerWithOtp('four@codes.edu', 'secret-1', wrong(code), 'R1'), /not correct/);
  assert.equal(await db.findOne('users', { email: 'four@codes.edu' }), null);
  assert.ok((await registerWithOtp('four@codes.edu', 'secret-1', code, 'R1')).token);
  await assert.rejects(resetPassword('four@codes.edu', '000000', 'secret-2'), /No code was requested/);
});

test('college requests are kept in the database', async () => {
  const input = { college_name: 'New College', college_domain: '@New.edu', example_email: 'A@new.edu', notes: '' };
  const { request } = await requests.createCollegeRequest(input);
  assert.equal(request.college_domain, 'new.edu');
  assert.equal((await requests.createCollegeRequest(input)).alreadyPending, true);

  const otherCopy = await import('../src/services/collegeRequestsService.js?copy=2');
  assert.equal((await otherCopy.getAllCollegeRequests()).length, 1);
  assert.equal((await otherCopy.approveCollegeRequest(request.id)).request.status, 'approved');
  assert.ok(await db.findOne('colleges', { domain: 'new.edu' }));
  assert.equal((await requests.createCollegeRequest(input)).alreadyApproved, true);

  const second = (await requests.createCollegeRequest({ ...input, college_domain: 'second.edu' })).request;
  assert.equal((await requests.rejectCollegeRequest(second.id, 'No website')).request.admin_reply, 'No website');
  await requests.deleteCollegeRequest(second.id);
  await assert.rejects(requests.approveCollegeRequest(second.id), /not found/);
  assert.equal((await requests.getAllCollegeRequests()).length, 1);
});

test('a code is only sent when it can be used', async () => {
  const { requestOtp } = await import('../src/modules/auth/auth.service.js');
  await db.insert('colleges', { domain: 'purpose.edu', name: 'Purpose College' });
  await db.insert('users', { email: 'here@purpose.edu', full_name: 'Here' });

  await assert.rejects(requestOtp(' Here@Purpose.edu ', 'register'), (err) => err.status === 409 && err.details.account_exists);
  await assert.rejects(requestOtp('new@purpose.edu', 'reset'), (err) => err.status === 404);
  assert.equal(await db.findOne('otp_codes', { email: 'here@purpose.edu' }), null);
  assert.equal(await db.findOne('otp_codes', { email: 'new@purpose.edu' }), null);

  await requestOtp('here@purpose.edu', 'reset');
  await requestOtp('new@purpose.edu', 'register');
  assert.ok(await db.findOne('otp_codes', { email: 'here@purpose.edu' }));
  assert.ok(await db.findOne('otp_codes', { email: 'new@purpose.edu' }));
});
