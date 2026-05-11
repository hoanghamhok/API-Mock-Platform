import { AuthProvider, User } from '../../database/entities/user.entity';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse extends TokenPair {
  user: Pick<User, 'id' | 'email' | 'name' | 'avatarUrl' | 'provider'>;
}

export interface GoogleProfile {
  provider: AuthProvider.GOOGLE;
  providerId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  emailVerified: boolean;
}

export interface RequestMetadata {
  ipAddress: string | null;
  userAgent: string | null;
}
