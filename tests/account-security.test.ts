import assert from 'node:assert/strict';
import { createRequire, Module } from 'node:module';
import { test } from 'node:test';
import { redirect } from 'next/navigation';

const load = createRequire(import.meta.url);
function substitute(name: string, exports: object) {
  const path = load.resolve(name);
  load.cache[path] = Object.assign(new Module(path), { exports, loaded: true });
}

// Exercise the installed SDK, substituting Next request context and network only.
test('recovery consumes a reset OTP, never creates accounts, and conceals provider details', async t => {
  substitute('server-only', {});
  substitute('next/headers', { headers: async () => new Headers(), cookies: async () => ({}) });
  substitute('next/cache', { revalidatePath() {} });
  substitute('../lib/storage', {});
  let authorized = false;
  substitute('../lib/db', { requireArtist: async () => {
    if (!authorized) redirect('/admin/login');
    return {};
  } });
  process.env.NEON_AUTH_BASE_URL = 'https://example.invalid/auth';
  process.env.NEON_AUTH_COOKIE_SECRET = crypto.randomUUID();
  let status = 200;
  let response: object = { success: true };
  const calls: string[] = [];
  let body: Record<string, unknown> = {};
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    calls.push(new URL(url).pathname);
    body = JSON.parse(String(options.body));
    return Response.json(status === 200 ? response : { message: 'private detail' }, { status });
  });
  const recovery = load('../app/admin/recover/actions') as typeof import('../app/admin/recover/actions');
  const { changePassword } = load('../app/admin/profile/change-password') as typeof import('../app/admin/profile/change-password');
  const { signIn, signOut } = load('../app/admin/actions') as typeof import('../app/admin/actions');
  const form = new FormData();
  const password = ' ' + crypto.randomUUID() + ' ';
  const current = crypto.randomUUID();
  const otp = crypto.randomUUID().slice(0, 6);
  form.set('email', 'studio@example.invalid');
  const sent = await recovery.requestCode({}, form);
  assert.ok(sent.success && body.type === 'forget-password');
  assert.equal(calls.pop(), '/auth/email-otp/send-verification-otp');
  form.set('email', 'unknown@example.invalid');
  for (status of [200, 400, 429, 503]) {
    assert.deepEqual(await recovery.requestCode({}, form), sent);
    assert.equal(calls.pop(), '/auth/email-otp/send-verification-otp');
  }
  form.set('email', 'studio@example.invalid');
  form.set('otp', otp);
  form.set('currentPassword', current);
  await assert.rejects(changePassword({}, form), { digest: 'NEXT_REDIRECT;replace;/admin/login;307;' });
  authorized = true;
  for (const value of ['short', 'x'.repeat(129), password]) {
    form.set('newPassword', value);
    form.set('confirmation', value === password ? current : value);
    for (const action of [changePassword, recovery.resetPassword]) {
      assert.ok((await action({}, form)).error);
    }
  }
  assert.equal(calls.length, 0);
  form.set('confirmation', password);
  for (status of [400, 401, 429, 503]) {
    for (const action of [changePassword, recovery.resetPassword]) {
      const result = await action({}, form);
      assert.ok(result.error && !result.success);
      for (const secret of [password, current, otp, 'private detail']) assert.ok(!JSON.stringify(result).includes(secret));
      assert.equal(calls.pop(), action === changePassword ? '/auth/change-password' : '/auth/email-otp/reset-password');
    }
  }
  status = 200;
  await assert.rejects(recovery.resetPassword({}, form), { digest: 'NEXT_REDIRECT;replace;/admin/login?reset=1;307;' });
  assert.ok(body.password === password && body.otp === otp);
  assert.deepEqual(calls.splice(0), ['/auth/email-otp/reset-password']);
  // Reuse, expiration and invalid codes are rejected by the provider.
  status = 400;
  assert.match((await recovery.resetPassword({}, form)).error!, /expired/);
  calls.length = 0;
  status = 200;
  response = { user: {}, token: null };
  form.set('userId', 'another-account');
  const changed = await changePassword({}, form);
  assert.deepEqual(Object.keys(changed), ['success']);
  assert.deepEqual(Object.keys(body).sort(), ['currentPassword', 'newPassword', 'revokeOtherSessions']);
  assert.ok(body.newPassword === password && body.currentPassword === current && body.revokeOtherSessions === true);
  assert.deepEqual(calls.splice(0), ['/auth/change-password']);
  form.set('password', password);
  status = 401;
  assert.ok((await signIn({}, form)).error);
  status = 200;
  await assert.rejects(signIn({}, form), { digest: 'NEXT_REDIRECT;replace;/admin;307;' });
  response = { success: true };
  await assert.rejects(signOut(), { digest: 'NEXT_REDIRECT;replace;/admin/login;307;' });
  assert.deepEqual(calls.splice(0), ['/auth/sign-in/email', '/auth/sign-in/email', '/auth/sign-out']);

  const { POST } = load('../app/admin/sign-out/route') as typeof import('../app/admin/sign-out/route');
  const logout = (headers: Record<string, string>) => POST(new Request('https://example.invalid/admin/sign-out', {
    method: 'POST', headers,
  }));
  const headers = { 'X-Studio-Sign-Out': '1' };
  assert.equal((await logout({})).status, 403);
  assert.equal((await logout({ ...headers, 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal(calls.length, 0);
  assert.equal((await logout(headers)).status, 204);
  response = { success: false };
  assert.equal((await logout(headers)).status, 503);
  status = 503;
  assert.equal((await logout(headers)).status, 503);
  assert.deepEqual(calls, Array(3).fill('/auth/sign-out'));
});
