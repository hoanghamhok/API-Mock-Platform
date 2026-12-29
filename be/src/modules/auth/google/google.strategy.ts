import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Profile, Strategy } from 'passport-google-oauth20';
import { GoogleProfile } from '../auth.types';
import { OAuthStateCookie } from './oauth-state-cookie';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(config: ConfigService) {
    super({
      clientID: config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
      callbackURL: config.get<string>(
        'GOOGLE_CALLBACK_URL',
        'http://localhost:3000/auth/google/callback',
      ),
      scope: ['email', 'profile'],
      // The type lists a second signature of store() that passport only uses when we ask for it.
      store: new OAuthStateCookie(
        config.getOrThrow<string>('FRONTEND_URL').startsWith('https://'),
      ) as never,
    });
  }

  validate(_accessToken: string, _refreshToken: string, profile: Profile): GoogleProfile {
    const email = profile.emails?.[0];
    if (!email) {
      throw new Error('Google account does not expose an email address');
    }

    return {
      providerId: profile.id,
      email: email.value,
      emailVerified: email.verified === true,
      name: profile.displayName || email.value,
      avatarUrl: profile.photos?.[0]?.value ?? null,
    };
  }
}
