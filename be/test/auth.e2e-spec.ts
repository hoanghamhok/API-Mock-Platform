import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { AuthService } from '../src/modules/auth/auth.service';
import { PASSWORD, refreshCookie, startTestApp, TestApp } from './support/test-app';

let t: TestApp;
before(async () => {
  t = await startTestApp(11, {
    GOOGLE_CLIENT_ID: 'test-client',
    GOOGLE_CLIENT_SECRET: 'test-secret',
  });
});
after(() => t.stop());

const refresh = (cookie: string) => t.call('POST', '/auth/refresh', { headers: { cookie } });
const browser = { ipAddress: null, userAgent: null };

test('the refresh token is only in an httpOnly cookie for /auth', async () => {
  const response = await t.call('POST', '/auth/register', {
    body: { email: ' Linh@Example.com ', name: 'Linh', password: PASSWORD },
  });

  assert.equal(response.status, 201);
  assert.deepEqual(Object.keys(response.body).sort(), ['accessToken', 'user']);
  assert.equal(response.body.user.email, 'linh@example.com');
  assert.match(response.headers.getSetCookie()[0], /Path=\/auth;.*HttpOnly/);
});

test('login accepts the right password only', async () => {
  const user = await t.createUser();
  const login = (password: string) =>
    t.call('POST', '/auth/login', { body: { email: user.email.toUpperCase(), password } });

  assert.equal((await login(PASSWORD)).status, 200);
  assert.equal((await login('Wr0ngPassword!')).status, 401);
});

test('login works with a very long user agent', async () => {
  const user = await t.createUser();
  const response = await t.call('POST', '/auth/login', {
    body: { email: user.email, password: PASSWORD },
    headers: { 'user-agent': 'a'.repeat(2_000) },
  });

  assert.equal(response.status, 200);
});

test('two tabs can refresh with the same token at the same time', async () => {
  const user = await t.createUser();
  const responses = await Promise.all([refresh(user.cookie), refresh(user.cookie)]);

  assert.deepEqual(
    responses.map(({ status }) => status),
    [200, 200],
  );
  for (const response of responses) {
    assert.equal((await refresh(refreshCookie(response))).status, 200);
  }
});

test('a token that comes back later signs out the whole session', async () => {
  const user = await t.createUser();
  const next = await refresh(user.cookie);
  await t.database.query(
    `UPDATE refresh_tokens SET "revokedAt" = "revokedAt" - interval '1 minute' WHERE "revokedAt" IS NOT NULL`,
  );

  assert.equal((await refresh(user.cookie)).status, 401);
  assert.equal((await refresh(refreshCookie(next))).status, 401);
});

test('after signing out no token of the session works', async () => {
  const user = await t.createUser();
  const next = await refresh(user.cookie);
  const cookie = refreshCookie(next);
  const response = await t.call('POST', '/auth/logout', { headers: { cookie } });

  assert.equal(response.status, 200);
  assert.match(response.headers.getSetCookie()[0], /refresh_token=;/);
  assert.equal((await refresh(cookie)).status, 401);
  assert.equal((await refresh(user.cookie)).status, 401);
});

test('signing out with a broken cookie still clears it', async () => {
  const response = await t.call('POST', '/auth/logout', {
    headers: { cookie: 'refresh_token=nonsense' },
  });

  assert.equal(response.status, 200);
  assert.match(response.headers.getSetCookie()[0], /refresh_token=;/);
});

test('Google sign-in only accepts a callback in the browser that started it', async () => {
  const start = await t.call('GET', '/auth/google');
  const google = new URL(start.headers.get('location') ?? '');
  const state = google.searchParams.get('state');

  assert.equal(google.hostname, 'accounts.google.com');
  assert.ok(state);
  assert.match(start.headers.getSetCookie()[0], new RegExp(`oauth_state=${state};.*HttpOnly`));

  const callback = await t.call('GET', `/auth/google/callback?code=stolen&state=${state}`);
  assert.equal(callback.status, 302);
  assert.equal(callback.headers.get('location'), 'http://localhost:5173/auth/login?error=google');
});

test('signing in with Google ends the password of whoever registered the address first', async () => {
  const intruder = await t.createUser();
  const session = await t.app.get(AuthService).loginWithGoogle(
    {
      providerId: 'google-1',
      email: intruder.email,
      emailVerified: true,
      name: 'Real owner',
      avatarUrl: null,
    },
    browser,
  );

  assert.equal(session.user.email, intruder.email);
  assert.equal((await refresh(intruder.cookie)).status, 401);
  const login = await t.call('POST', '/auth/login', {
    body: { email: intruder.email, password: PASSWORD },
  });
  assert.equal(login.status, 401);
});

test('a Google account is recognised after its email address changes', async () => {
  const signIn = (email: string) =>
    t.app
      .get(AuthService)
      .loginWithGoogle(
        { providerId: 'google-2', email, emailVerified: true, name: 'Minh', avatarUrl: null },
        browser,
      );

  const first = await signIn('minh@old.example.com');
  const second = await signIn('minh@new.example.com');
  assert.equal(second.user.id, first.user.id);
});

test('an address Google has not verified is refused', async () => {
  await assert.rejects(
    t.app.get(AuthService).loginWithGoogle(
      {
        providerId: 'google-3',
        email: 'someone@example.com',
        emailVerified: false,
        name: 'Someone',
        avatarUrl: null,
      },
      browser,
    ),
    /not verified/,
  );
});

// Last, because the address stays blocked for a minute.
test('password guessing is slowed down', async (context) => {
  const limit = process.env.RATE_LIMIT_AUTH_LIMIT;
  process.env.RATE_LIMIT_AUTH_LIMIT = '3';
  context.after(() => (process.env.RATE_LIMIT_AUTH_LIMIT = limit));

  let last = 0;
  for (let attempt = 0; attempt < 10 && last !== 429; attempt += 1) {
    const response = await t.call('POST', '/auth/login', {
      body: { email: 'nobody@example.com', password: PASSWORD },
    });
    last = response.status;
  }
  assert.equal(last, 429);
});
