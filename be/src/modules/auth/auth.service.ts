import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { IsNull, Repository } from 'typeorm';
import { RefreshToken } from '../../database/entities/refresh-token.entity';
import { AuthProvider, User } from '../../database/entities/user.entity';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { AuthResponse, GoogleProfile, RequestMetadata, TokenPair } from './auth.types';

interface RefreshPayload {
  sub: string;
  tokenId: string;
  familyId: string;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(RefreshToken)
    private readonly refreshTokens: Repository<RefreshToken>,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto, metadata: RequestMetadata): Promise<AuthResponse> {
    const email = dto.email.toLowerCase().trim();
    const existing = await this.users.findOne({ where: { email } });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const user = await this.users.save(
      this.users.create({
        email,
        name: dto.name.trim(),
        passwordHash: await bcrypt.hash(dto.password, 12),
        provider: AuthProvider.LOCAL,
        providerId: null,
        avatarUrl: null,
        emailVerifiedAt: null,
      }),
    );

    return this.buildAuthResponse(user, await this.issueTokenPair(user, metadata));
  }

  async login(dto: LoginDto, metadata: RequestMetadata): Promise<AuthResponse> {
    const user = await this.users.findOne({
      where: { email: dto.email.toLowerCase().trim(), isActive: true },
    });
    if (!user?.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.buildAuthResponse(user, await this.issueTokenPair(user, metadata));
  }

  async loginWithGoogle(profile: unknown, metadata: RequestMetadata): Promise<AuthResponse> {
    const googleProfile = profile as GoogleProfile;
    if (!googleProfile?.email || !googleProfile.providerId) {
      throw new UnauthorizedException('Invalid Google profile');
    }

    const email = googleProfile.email.toLowerCase().trim();
    let user = await this.users.findOne({ where: { email } });

    if (!user) {
      user = await this.users.save(
        this.users.create({
          email,
          name: googleProfile.name,
          passwordHash: null,
          provider: AuthProvider.GOOGLE,
          providerId: googleProfile.providerId,
          avatarUrl: googleProfile.avatarUrl,
          emailVerifiedAt: googleProfile.emailVerified ? new Date() : null,
        }),
      );
    } else {
      user.provider = AuthProvider.GOOGLE;
      user.providerId = googleProfile.providerId;
      user.avatarUrl = googleProfile.avatarUrl ?? user.avatarUrl;
      user.emailVerifiedAt = user.emailVerifiedAt ?? (googleProfile.emailVerified ? new Date() : null);
      user = await this.users.save(user);
    }

    return this.buildAuthResponse(user, await this.issueTokenPair(user, metadata));
  }

  async refresh(refreshToken: string, metadata: RequestMetadata): Promise<AuthResponse> {
    const payload = await this.verifyRefreshToken(refreshToken);
    const storedToken = await this.refreshTokens.findOne({
      where: { id: payload.tokenId },
      relations: { user: true },
    });

    if (!storedToken || storedToken.expiresAt <= new Date()) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const tokenMatches = await bcrypt.compare(refreshToken, storedToken.tokenHash);
    if (!tokenMatches || storedToken.revokedAt) {
      await this.revokeFamily(payload.familyId);
      throw new UnauthorizedException('Refresh token reuse detected');
    }

    storedToken.revokedAt = new Date();
    const tokenPair = await this.issueTokenPair(storedToken.user, metadata, payload.familyId);
    const nextPayload = await this.verifyRefreshToken(tokenPair.refreshToken);
    storedToken.replacedByTokenId = nextPayload.tokenId;
    await this.refreshTokens.save(storedToken);

    return this.buildAuthResponse(storedToken.user, tokenPair);
  }

  async logout(refreshToken: string): Promise<void> {
    const payload = await this.verifyRefreshToken(refreshToken);
    await this.refreshTokens.update(
      { id: payload.tokenId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  private async issueTokenPair(
    user: User,
    metadata: RequestMetadata,
    familyId: string = randomUUID(),
  ): Promise<TokenPair> {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, name: user.name },
      {
        secret: this.config.get<string>('JWT_ACCESS_SECRET', 'change_this_access_secret'),
        expiresIn: this.config.get<string>('JWT_ACCESS_TTL', '15m'),
      },
    );

    const refreshEntity = this.refreshTokens.create({
      userId: user.id,
      familyId,
      tokenHash: '',
      expiresAt: new Date(Date.now() + this.parseDurationMs(this.config.get<string>('JWT_REFRESH_TTL', '7d'))),
      revokedAt: null,
      replacedByTokenId: null,
      userAgent: metadata.userAgent,
      ipAddress: metadata.ipAddress,
    });
    const savedRefreshEntity = await this.refreshTokens.save(refreshEntity);

    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, tokenId: savedRefreshEntity.id, familyId },
      {
        secret: this.config.get<string>('JWT_REFRESH_SECRET', 'change_this_refresh_secret'),
        expiresIn: this.config.get<string>('JWT_REFRESH_TTL', '7d'),
      },
    );

    savedRefreshEntity.tokenHash = await bcrypt.hash(refreshToken, 12);
    await this.refreshTokens.save(savedRefreshEntity);

    return { accessToken, refreshToken };
  }

  private async verifyRefreshToken(refreshToken: string): Promise<RefreshPayload> {
    try {
      return await this.jwt.verifyAsync<RefreshPayload>(refreshToken, {
        secret: this.config.get<string>('JWT_REFRESH_SECRET', 'change_this_refresh_secret'),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.refreshTokens.update(
      { familyId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  private buildAuthResponse(user: User, tokens: TokenPair): AuthResponse {
    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        provider: user.provider,
      },
    };
  }

  private parseDurationMs(duration: string): number {
    const match = /^(\d+)([smhd])$/.exec(duration);
    if (!match) {
      return 7 * 24 * 60 * 60 * 1000;
    }

    const value = Number(match[1]);
    const multipliers = {
      s: 1000,
      m: 60 * 1000,
      h: 60 * 60 * 1000,
      d: 24 * 60 * 60 * 1000,
    };

    return value * multipliers[match[2] as keyof typeof multipliers];
  }
}
