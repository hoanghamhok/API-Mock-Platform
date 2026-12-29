import { randomBytes } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { config } from 'dotenv';
import Redis from 'ioredis';
import { Client } from 'pg';
import { io, Socket } from 'socket.io-client';
import { DataSource } from 'typeorm';

export interface ApiResponse {
  status: number;
  body: any;
  headers: Headers;
}

export interface TestUser {
  email: string;
  token: string;
  cookie: string;
}

interface CallOptions {
  token?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

export const PASSWORD = 'Str0ngPassword!';

/**
 * Starts the real application on a new, empty database. `stop()` removes both.
 * Test files run at the same time, so each one gives its own Redis database number.
 */
export async function startTestApp(redisDb: number, env: Record<string, string> = {}) {
  config({ path: ['.env.local', '.env'], quiet: true });
  const database = `api_mock_e2e_${randomBytes(6).toString('hex')}`;
  Object.assign(process.env, {
    NODE_ENV: 'test',
    FRONTEND_URL: 'http://localhost:5173',
    CORS_ORIGINS: '',
    DATABASE_NAME: database,
    DATABASE_SYNC: 'false',
    DATABASE_MIGRATIONS_RUN: 'true',
    REDIS_DB: String(redisDb),
    GOOGLE_CLIENT_ID: '',
    OPENAI_API_KEY: '',
    RATE_LIMIT_GLOBAL_LIMIT: '10000',
    RATE_LIMIT_AUTH_LIMIT: '10000',
    RATE_LIMIT_AI_LIMIT: '10000',
    ...env,
  });

  const server = {
    host: process.env.DATABASE_HOST ?? 'localhost',
    port: Number(process.env.DATABASE_PORT ?? 5432),
    user: process.env.DATABASE_USER ?? 'postgres',
    password: process.env.DATABASE_PASSWORD ?? 'postgres',
  };
  await runOnServer(server, `CREATE DATABASE "${database}"`);
  const redis = new Redis({
    host: process.env.REDIS_HOST ?? 'localhost',
    port: Number(process.env.REDIS_PORT ?? 6379),
    db: redisDb,
  });
  await redis.flushdb();

  // Imported late, because decorators read the environment.
  const { AppModule } = await import('../../src/app.module');
  const { configureApp } = await import('../../src/app.setup');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();

  const sockets: Socket[] = [];

  const call = async (
    method: string,
    path: string,
    { token, body, headers }: CallOptions = {},
  ): Promise<ApiResponse> => {
    const isJson = body !== undefined && !(body instanceof FormData);
    const response = await fetch(url + path, {
      method,
      redirect: 'manual',
      headers: {
        ...(isJson ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: isJson ? JSON.stringify(body) : (body as FormData | undefined),
    });
    const text = await response.text();
    return { status: response.status, body: parse(text), headers: response.headers };
  };

  let counter = 0;
  const unique = (label: string) => `${label}-${(counter += 1)}`;

  return {
    app,
    url,
    call,
    unique,
    database: app.get(DataSource),

    async stop() {
      sockets.forEach((socket) => socket.disconnect());
      await app.close();
      await redis.flushdb();
      redis.disconnect();
      await runOnServer(server, `DROP DATABASE "${database}" WITH (FORCE)`);
    },

    async createUser(name = unique('user')): Promise<TestUser> {
      const email = `${name}@example.com`;
      const response = await call('POST', '/auth/register', {
        body: { email, name, password: PASSWORD },
      });
      return { email, token: response.body.accessToken, cookie: refreshCookie(response) };
    },

    /** A workspace with one project, optionally with a spec. */
    async createProject(owner: TestUser, document?: unknown) {
      const workspace = await call('POST', '/workspaces', {
        token: owner.token,
        body: { name: unique('Team') },
      });
      const project = await call('POST', `/workspaces/${workspace.body.slug}/projects`, {
        token: owner.token,
        body: { name: 'Pets' },
      });
      if (document) {
        const saved = await call('PUT', `/projects/${project.body.id}/spec`, {
          token: owner.token,
          body: { format: 'json', document },
        });
        if (saved.status !== 200) {
          throw new Error(`Spec was refused: ${JSON.stringify(saved.body)}`);
        }
      }
      return { workspace: workspace.body, project: project.body };
    },

    /** Lets a new user join the workspace through an invite, like in real life. */
    async createMember(owner: TestUser, workspaceSlug: string, role: string) {
      const user = await this.createUser();
      const invite = await call('POST', `/workspaces/${workspaceSlug}/invites`, {
        token: owner.token,
        body: { email: user.email, role },
      });
      await call('POST', '/workspaces/invites/accept', {
        token: user.token,
        body: { token: invite.body.token },
      });
      return user;
    },

    connect(namespace: string, token?: string) {
      const socket = io(url + namespace, {
        auth: { token },
        transports: ['websocket'],
        reconnection: false,
        forceNew: true,
      });
      sockets.push(socket);
      return socket;
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof startTestApp>>;

/** The `refresh_token=...` pair, ready to be sent back. */
export function refreshCookie(response: ApiResponse) {
  const cookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith('refresh_token='));
  return cookie?.split(';')[0] ?? '';
}

export async function waitFor<T>(read: () => Promise<T | undefined | false>): Promise<T> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const value = await read();
    if (value) {
      return value;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Nothing happened within 10 seconds');
}

async function runOnServer(server: object, sql: string) {
  const client = new Client({ ...server, database: 'postgres' });
  await client.connect();
  await client.query(sql);
  await client.end();
}

function parse(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
