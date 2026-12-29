import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { Request } from 'express';
import helmet from 'helmet';
import { corsOrigins } from './config/cors-origins';

/** Everything between Express and the controllers. The end-to-end tests use the same setup. */
export function configureApp(app: NestExpressApplication) {
  const origins = corsOrigins();

  // How many proxies stand in front of the server. The rate limits need the real client address.
  app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 0));
  app.enableCors((request: Request, callback: (error: Error | null, options: object) => void) => {
    // A mock stands in for a real API, so any web app may call it, also one that sends cookies.
    // Nothing under /mock reads them, so there is no session another site could misuse.
    const isMock = request.path.startsWith('/mock/');
    callback(null, {
      origin: isMock ? true : origins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      // Undefined means "whatever the browser asks for": a mocked API can have its own headers.
      allowedHeaders: isMock ? undefined : ['Content-Type', 'Authorization'],
    });
  });
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cookieParser());
  app.useBodyParser('json', {
    // Express stops at 100 KB, which is less than many OpenAPI documents.
    limit: '2mb',
    type: ['application/json', 'application/*+json'],
    // A mocked API may accept a bare number or string as its body.
    strict: false,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  // Lets the request log buffer reach the database when the container is stopped.
  app.enableShutdownHooks();
}
