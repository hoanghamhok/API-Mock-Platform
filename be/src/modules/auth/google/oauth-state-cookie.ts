import { randomBytes } from 'crypto';
import { CookieOptions, Request } from 'express';
import { StateStoreStoreCallback, StateStoreVerifyCallback } from 'passport-oauth2';

const STATE_COOKIE = 'oauth_state';

/**
 * Remembers in a cookie which browser started the Google sign-in. Without it, someone could send
 * a victim their own callback link and have the victim work inside the wrong account.
 */
export class OAuthStateCookie {
  private readonly options: CookieOptions;

  constructor(secure: boolean) {
    this.options = { httpOnly: true, sameSite: 'lax', secure, path: '/auth/google' };
  }

  store(request: Request, callback: StateStoreStoreCallback) {
    const state = randomBytes(16).toString('hex');
    request.res?.cookie(STATE_COOKIE, state, { ...this.options, maxAge: 10 * 60 * 1000 });
    callback(null, state);
  }

  verify(request: Request, state: string, callback: StateStoreVerifyCallback) {
    const expected = request.cookies?.[STATE_COOKIE];
    request.res?.clearCookie(STATE_COOKIE, this.options);
    callback(null, Boolean(expected) && expected === state, state);
  }
}
