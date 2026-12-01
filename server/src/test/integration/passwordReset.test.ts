import assert from 'node:assert/strict';
import test from 'node:test';
import { api, setupTestHousehold, withTestServer } from '../helpers.js';

const RESET_SECRET = 'test-reset-secret';

async function requestToken(port: number, name: string, secret = RESET_SECRET) {
  return api<{ token: string; expiresAt: string }>(port, '/api/auth/reset-request', {
    method: 'POST',
    headers: { 'X-Reset-Secret': secret },
    body: { name },
  });
}

async function validateToken(port: number, token: string) {
  return api<{ valid: boolean; userName: string | null }>(
    port,
    `/api/auth/reset-validate/${encodeURIComponent(token)}`,
  );
}

async function resetPassword(port: number, token: string, password: string) {
  return api<{ ok: boolean }>(port, '/api/auth/reset-password', {
    method: 'POST',
    body: { token, password },
  });
}

async function login(port: number, name: string, password: string) {
  return api<{ user: { name: string; role: string } }>(port, '/api/auth/login', {
    method: 'POST',
    body: { name, password },
  });
}

test('reset endpoints are disabled by default', async () => {
  await withTestServer(async ({ port }) => {
    const request = await requestToken(port, 'Sam', 'whatever');
    assert.equal(request.status, 403);

    const reset = await resetPassword(port, 'any-token', 'newpassword1');
    assert.equal(reset.status, 403);
    const validate = await validateToken(port, 'any-token');
    assert.equal(validate.status, 403);
  });
});

test('full token reset flow signs the account in with the new password', async () => {
  await withTestServer(
    async ({ port }) => {
      const setup = await setupTestHousehold(port, 'Morgan');
      const oldPassword = 'password1';
      const newPassword = 'newpassword1';

      const created = await requestToken(port, 'Morgan');
      assert.equal(created.status, 200);
      assert.ok(created.body.token);
      const token = created.body.token;

      const before = await validateToken(port, token);
      assert.equal(before.status, 200);
      assert.equal(before.body.valid, true);
      assert.equal(before.body.userName, 'Morgan');

      const reset = await resetPassword(port, token, newPassword);
      assert.equal(reset.status, 200);
      assert.equal(reset.body.ok, true);

      const fresh = await login(port, 'Morgan', newPassword);
      assert.equal(fresh.status, 200);
      assert.equal(fresh.body.user.name, 'Morgan');

      const stale = await login(port, 'Morgan', oldPassword);
      assert.equal(stale.status, 401);

      const after = await validateToken(port, token);
      assert.equal(after.status, 200);
      assert.equal(after.body.valid, false);

      const reused = await resetPassword(port, token, newPassword);
      assert.equal(reused.status, 400);
    },
    { passwordResetEnabled: true, passwordResetSecret: RESET_SECRET },
  );
});

test('reset-password enforces password length and leaves the old password intact', async () => {
  await withTestServer(
    async ({ port }) => {
      await setupTestHousehold(port, 'Morgan');

      const created = await requestToken(port, 'Morgan');
      const token = created.body.token;

      const tooShort = await resetPassword(port, token, 'short');
      assert.equal(tooShort.status, 400);

      const stillValid = await validateToken(port, token);
      assert.equal(stillValid.body.valid, true);

      const ok = await resetPassword(port, token, 'newpassword1');
      assert.equal(ok.status, 200);
    },
    { passwordResetEnabled: true, passwordResetSecret: RESET_SECRET },
  );
});

test('reset-validate reports unknown tokens as invalid', async () => {
  await withTestServer(
    async ({ port }) => {
      const unknown = await validateToken(port, 'does-not-exist');
      assert.equal(unknown.status, 200);
      assert.equal(unknown.body.valid, false);
      assert.equal(unknown.body.userName, null);
    },
    { passwordResetEnabled: true, passwordResetSecret: RESET_SECRET },
  );
});

test('requesting a new token invalidates the previous one (one at a time)', async () => {
  await withTestServer(
    async ({ port }) => {
      await setupTestHousehold(port, 'Morgan');

      const first = await requestToken(port, 'Morgan');
      const firstToken = first.body.token;
      assert.equal((await validateToken(port, firstToken)).body.valid, true);

      const second = await requestToken(port, 'Morgan');
      const secondToken = second.body.token;
      assert.notEqual(secondToken, firstToken);

      assert.equal((await validateToken(port, firstToken)).body.valid, false);
      assert.equal((await validateToken(port, secondToken)).body.valid, true);

      await resetPassword(port, secondToken, 'newpassword1');
      const reused = await resetPassword(port, secondToken, 'newpassword1');
      assert.equal(reused.status, 400);

      const fresh = await login(port, 'Morgan', 'newpassword1');
      assert.equal(fresh.status, 200);
    },
    { passwordResetEnabled: true, passwordResetSecret: RESET_SECRET },
  );
});

test('reset-request requires the server secret', async () => {
  await withTestServer(
    async ({ port }) => {
      const setup = await setupTestHousehold(port, 'Morgan');

      const noSecret = await api(port, '/api/auth/reset-request', {
        method: 'POST',
        body: { name: 'Morgan' },
      });
      assert.equal(noSecret.status, 401);

      const wrongSecret = await requestToken(port, 'Morgan', 'wrong-secret');
      assert.equal(wrongSecret.status, 401);

      const session = await api<{ mode: string }>(port, '/api/session', { cookie: setup.cookie });
      assert.equal(session.body.mode, 'user');
    },
    { passwordResetEnabled: true, passwordResetSecret: RESET_SECRET },
  );
});

test('reset-request rejects unknown people', async () => {
  await withTestServer(
    async ({ port }) => {
      await setupTestHousehold(port, 'Morgan');

      const missing = await requestToken(port, 'Nobody');
      assert.equal(missing.status, 404);
    },
    { passwordResetEnabled: true, passwordResetSecret: RESET_SECRET },
  );
});
