import { User } from '../../database/entities/user.entity';

export type PublicUser = Pick<User, 'id' | 'email' | 'name' | 'avatarUrl' | 'provider'>;

/** What the client receives in the response body. */
export interface AuthResponse {
  accessToken: string;
  user: PublicUser;
}

/** The refresh token leaves the server only inside an httpOnly cookie. */
export interface AuthSession extends AuthResponse {
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

export interface GoogleProfile {
  providerId: string;
  email: string;
  emailVerified: boolean;
  name: string;
  avatarUrl: string | null;
}

export interface RequestMetadata {
  ipAddress: string | null;
  userAgent: string | null;
}
