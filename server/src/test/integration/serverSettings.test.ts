import assert from 'node:assert/strict';
import test from 'node:test';
import type { ServerSettingsView } from '../../routes/settingsRoutes.js';
import { api, setupTestHousehold, withTestServer } from '../helpers.js';

async function getSettings(port: number, cookie: string) {
  return api<ServerSettingsView>(port, '/api/settings/server', { cookie });
}

async function putSettings(port: number, cookie: string, settings: Record<string, string>) {
  return api<ServerSettingsView>(port, '/api/settings/server', {
    method: 'PUT',
    cookie,
    body: { settings },
  });
}

test('server settings require admin', async () => {
  await withTestServer(async ({ port }) => {
    const setup = await setupTestHousehold(port);
    const member = await api<{ user: { id: string } }>(port, '/api/users', {
      method: 'POST',
      cookie: setup.cookie,
      body: { name: 'Member', password: 'password1', role: 'member' },
    });
    assert.equal(member.status, 201);
    const login = await api<{ user: { name: string } }>(port, '/api/auth/login', {
      method: 'POST',
      body: { name: 'Member', password: 'password1' },
    });
    assert.equal(login.status, 200);

    const deniedGet = await getSettings(port, login.cookie);
    assert.equal(deniedGet.status, 403);
    const deniedPut = await putSettings(port, login.cookie, { SMTP_HOST: 'x' });
    assert.equal(deniedPut.status, 403);
  });
});

test('admin can read and write server settings; secrets are write-only', async () => {
  await withTestServer(async ({ port }) => {
    const setup = await setupTestHousehold(port);
    const cookie = setup.cookie;

    const initial = await getSettings(port, cookie);
    assert.equal(initial.status, 200);
    assert.equal(initial.body.settings.SMTP_HOST, '');
    assert.ok(!initial.body.secretsSet.includes('SMTP_PASS'));

    const saved = await putSettings(port, cookie, {
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '2525',
      SMTP_PASS: 's3cret-value',
      EASYOCR_ENABLED: '1',
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.settings.SMTP_HOST, 'smtp.example.com');
    assert.equal(saved.body.settings.SMTP_PORT, '2525');
    assert.equal(saved.body.settings.EASYOCR_ENABLED, '1');
    // Secrets never come back through the API.
    assert.equal(saved.body.settings.SMTP_PASS, '');
    assert.ok(saved.body.secretsSet.includes('SMTP_PASS'));

    // Blank secret on a later PUT keeps the stored value.
    const kept = await putSettings(port, cookie, { SMTP_PASS: '' });
    assert.equal(kept.status, 200);
    assert.ok(kept.body.secretsSet.includes('SMTP_PASS'));

    // Blank non-secret clears the override (env/default applies again).
    const cleared = await putSettings(port, cookie, { SMTP_HOST: '' });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.body.settings.SMTP_HOST, '');
  });
});

test('saved settings take effect without restart (public origin)', async () => {
  await withTestServer(async ({ port }) => {
    const setup = await setupTestHousehold(port);
    const cookie = setup.cookie;

    const before = await api<{ url: string }>(port, '/api/household/kiosk', {
      method: 'POST',
      cookie,
      body: '{}',
    });
    assert.equal(before.status, 200);
    assert.ok(!before.body.url.includes('nutrition.example.ts.net'));

    const saved = await putSettings(port, cookie, {
      TAILSCALE_SERVER_URL: 'nutrition.example.ts.net',
      NUTRITION_PORT: '3010',
    });
    assert.equal(saved.status, 200);

    const after = await api<{ url: string }>(port, '/api/household/kiosk', {
      method: 'POST',
      cookie,
      body: '{}',
    });
    assert.equal(after.status, 200);
    assert.ok(after.body.url.startsWith('https://nutrition.example.ts.net/family?kiosk='));
  });
});

test('invalid setting keys and values are rejected', async () => {
  await withTestServer(async ({ port }) => {
    const setup = await setupTestHousehold(port);
    const cookie = setup.cookie;

    const unknown = await putSettings(port, cookie, { NOT_A_SETTING: 'x' });
    assert.equal(unknown.status, 400);

    const badPort = await putSettings(port, cookie, { SMTP_PORT: 'abc' });
    assert.equal(badPort.status, 400);

    const badPortRange = await putSettings(port, cookie, { NUTRITION_PORT: '99999' });
    assert.equal(badPortRange.status, 400);

    const badCount = await putSettings(port, cookie, { DATA_BACKUP_KEEP_COUNT: '0' });
    assert.equal(badCount.status, 400);
  });
});
