import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import { sha256 } from '../../common/hash';
import { RefreshToken } from '../../database/entities/refresh-token.entity';
import { AuthProvider, User } from '../../database/entities/user.entity';
import { AuthSession, GoogleProfile, RequestMetadata } from './auth.types';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

/** Two tabs that wake up together send the same refresh token. That is not theft. */
const ROTATION_GRACE_MS = 10_000;

interface RefreshPayload {
  sub: string;
  tokenId: string;
  familyId: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto, metadata: RequestMetadata): Promise<AuthSession> {
    const users = this.dataSource.getRepository(User);
    if (await users.existsBy({ email: dto.email })) {
      throw new ConflictException('Email is already registered');
    }

    const user = await users.save(
      users.create({
        email: dto.email,
        name: dto.name,
        passwordHash: await bcrypt.hash(dto.password, 12),
        provider: AuthProvider.LOCAL,
      }),
    );
    return this.startSession(this.dataSource.manager, user, metadata);
  }

  async login(dto: LoginDto, metadata: RequestMetadata): Promise<AuthSession> {
    const user = await this.dataSource.getRepository(User).findOne({
      where: { email: dto.email, isActive: true },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        provider: true,
        passwordHash: true,
      },
    });

    if (!user?.passwordHash || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.startSession(this.dataSource.manager, user, metadata);
  }

  async loginWithGoogle(profile: GoogleProfile, metadata: RequestMetadata): Promise<AuthSession> {
    if (!profile.emailVerified) {
      throw new UnauthorizedException('Google has not verified this email address');
    }

    return this.dataSource.transaction(async (manager) => {
      const users = manager.getRepository(User);
      const email = profile.email.trim().toLowerCase();
      // The Google id comes first: people can change the email address of their account.
      const user =
        (await users.findOneBy({
          provider: AuthProvider.GOOGLE,
          providerId: profile.providerId,
        })) ??
        (await users.findOneBy({ email })) ??
        users.create({ email, name: profile.name.slice(0, 160) });

      if (user.isActive === false) {
        throw new UnauthorizedException('This account is disabled');
      }
      if (user.id && !user.emailVerifiedAt) {
        // Anyone can register with somebody else's address. Now that Google has shown who owns it,
        // the password and sessions of whoever registered first must stop working.
        user.passwordHash = null;
        await manager.update(
          RefreshToken,
          { userId: user.id, revokedAt: IsNull() },
          { revokedAt: new Date() },
        );
      }

      user.provider = AuthProvider.GOOGLE;
      user.providerId = profile.providerId;
      user.avatarUrl = profile.avatarUrl ?? user.avatarUrl ?? null;
      user.emailVerifiedAt ??= new Date();
      return this.startSession(manager, await users.save(user), metadata);
    });
  }

  /** Every refresh token works once: using it returns the next one of the same family. */
  async refresh(refreshToken: string, metadata: RequestMetadata): Promise<AuthSession> {
    const payload = await this.verifyRefreshToken(refreshToken);

    const session = await this.dataSource.transaction(async (manager) => {
      // Requests for one user take turns, so none of them acts on a token another one just changed.
      const user = await manager.findOne(User, {
        where: { id: payload.sub, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      const token = await manager.findOneBy(RefreshToken, {
        id: payload.tokenId,
        userId: payload.sub,
      });
      if (!user || token?.tokenHash !== sha256(refreshToken) || token.expiresAt <= new Date()) {
        return null;
      }

      if (token.revokedAt && !(await this.wasJustRotated(manager, token))) {
        // An old token came back, so somebody kept a copy. Sign the whole family out.
        await this.revokeFamily(manager, token.familyId);
        return null;
      }

      const next = await this.startSession(manager, user, metadata, token.familyId);
      if (!token.revokedAt) {
        await manager.update(
          RefreshToken,
          { id: token.id },
          { revokedAt: new Date(), replacedByTokenId: next.refreshTokenId },
        );
      }
      return next;
    });

    // Thrown only here: inside the transaction it would undo the sign-out above.
    if (!session) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    return session;
  }

  async logout(refreshToken: string): Promise<void> {
    const payload = await this.verifyRefreshToken(refreshToken).catch(() => null);
    if (payload) {
      await this.revokeFamily(this.dataSource.manager, payload.familyId);
    }
  }

  private async startSession(
    manager: EntityManager,
    user: User,
    metadata: RequestMetadata,
    familyId: string = randomUUID(),
  ) {
    const refreshTokenId = randomUUID();
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, name: user.name },
      { expiresIn: this.config.get<string>('JWT_ACCESS_TTL', '15m') },
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, tokenId: refreshTokenId, familyId },
      {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: this.config.get<string>('JWT_REFRESH_TTL', '7d'),
      },
    );
    const { exp } = this.jwt.decode<{ exp: number }>(refreshToken);
    const refreshTokenExpiresAt = new Date(exp * 1000);

    await manager.insert(RefreshToken, {
      id: refreshTokenId,
      userId: user.id,
      familyId,
      tokenHash: sha256(refreshToken),
      expiresAt: refreshTokenExpiresAt,
      userAgent: metadata.userAgent?.slice(0, 255) ?? null,
      ipAddress: metadata.ipAddress,
    });

    return {
      accessToken,
      refreshToken,
      refreshTokenId,
      refreshTokenExpiresAt,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl ?? null,
        provider: user.provider,
      },
    };
  }

  private async wasJustRotated(manager: EntityManager, token: RefreshToken) {
    const age = Date.now() - Number(token.revokedAt);
    return (
      token.replacedByTokenId !== null &&
      age < ROTATION_GRACE_MS &&
      // After a sign-out nothing in the family is active, and the old token must not revive it.
      manager.existsBy(RefreshToken, { familyId: token.familyId, revokedAt: IsNull() })
    );
  }

  private async revokeFamily(manager: EntityManager, familyId: string) {
    await manager.update(
      RefreshToken,
      { familyId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  private async verifyRefreshToken(refreshToken: string): Promise<RefreshPayload> {
    try {
      return await this.jwt.verifyAsync<RefreshPayload>(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }
}
