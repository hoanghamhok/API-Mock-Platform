import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { CookieOptions, Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-request.interface';
import { AuthService } from './auth.service';
import { AuthResponse, AuthSession, GoogleProfile } from './auth.types';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { GoogleCallbackFilter } from './google/google-callback.filter';
import { GoogleAuthGuard } from './guards/google-auth.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

const REFRESH_COOKIE = 'refresh_token';

/** Slows down password guessing. Counted per address and per route. */
const LimitAttempts = () =>
  Throttle({
    default: { limit: () => Number(process.env.RATE_LIMIT_AUTH_LIMIT ?? 10), ttl: 60_000 },
  });

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Get('providers')
  @SkipThrottle()
  @ApiOkResponse({ description: 'Sign-in methods this server supports' })
  providers() {
    return { google: Boolean(this.config.get<string>('GOOGLE_CLIENT_ID')) };
  }

  @Post('register')
  @LimitAttempts()
  @ApiOkResponse({ description: 'User registered and authenticated' })
  async register(
    @Body() dto: RegisterDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.respond(response, await this.authService.register(dto, this.getMetadata(request)));
  }

  @Post('login')
  @HttpCode(200)
  @LimitAttempts()
  @ApiOkResponse({ description: 'User authenticated' })
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.respond(response, await this.authService.login(dto, this.getMetadata(request)));
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiOkResponse({ description: 'Access token renewed and refresh cookie rotated' })
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const refreshToken = request.cookies?.[REFRESH_COOKIE];
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }
    return this.respond(
      response,
      await this.authService.refresh(refreshToken, this.getMetadata(request)),
    );
  }

  @Post('logout')
  @HttpCode(200)
  @ApiOkResponse({ description: 'Session ended' })
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    response.clearCookie(REFRESH_COOKIE, this.cookieOptions());
    const refreshToken = request.cookies?.[REFRESH_COOKIE];
    if (refreshToken) {
      await this.authService.logout(refreshToken);
    }
    return { success: true };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Current authenticated user' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return user;
  }

  @Get('google')
  @UseGuards(GoogleAuthGuard)
  googleLogin() {
    // The guard redirects to Google before this runs.
  }

  @Get('google/callback')
  @UseFilters(GoogleCallbackFilter)
  @UseGuards(GoogleAuthGuard)
  async googleCallback(@Req() request: Request, @Res() response: Response) {
    const session = await this.authService.loginWithGoogle(
      request.user as GoogleProfile,
      this.getMetadata(request),
    );
    this.respond(response, session);

    // No token in the address: URLs end up in browser history and server logs. The page uses the
    // cookie to ask for an access token.
    response.redirect(`${this.config.getOrThrow<string>('FRONTEND_URL')}/auth/callback`);
  }

  /** Moves the refresh token into its cookie and returns what the client may see. */
  private respond(response: Response, session: AuthSession): AuthResponse {
    response.cookie(REFRESH_COOKIE, session.refreshToken, {
      ...this.cookieOptions(),
      expires: session.refreshTokenExpiresAt,
    });
    return { accessToken: session.accessToken, user: session.user };
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      // Browsers drop a secure cookie that arrives over plain http, as in the local Docker setup.
      secure: this.config.getOrThrow<string>('FRONTEND_URL').startsWith('https://'),
      sameSite: 'lax',
      // Only these routes need it. With "/" it would also travel with every mock call.
      path: '/auth',
    };
  }

  private getMetadata(request: Request) {
    return {
      ipAddress: request.ip ?? null,
      userAgent: request.get('user-agent') ?? null,
    };
  }
}
