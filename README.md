# API Mock Platform

AI-powered API mocking, contract testing, request inspection, and analytics.

## Architecture

```text
Browser React App
  |  REST + Socket.IO
  v
NestJS API ---------------- OpenAI API
  |  TypeORM                 |
  |  Bull Queue              |
  v                          v
Postgres <-------------- Redis
```

## Quick Start

```bash
docker compose up --build
```

Open:
- Frontend: http://localhost:8080
- Backend docs: http://localhost:3000/docs
- Health: http://localhost:3000/health

## Local Development

```bash
cp be/.env.example be/.env
cp fe/.env.example fe/.env
docker compose -f be/docker-compose.yml up -d
cd be && npm install && npm run start:dev
cd fe && npm install && npm run dev
```

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No | Backend port, default `3000`. |
| `FRONTEND_URL` | Yes | Public frontend URL for redirects and CORS. |
| `CORS_ORIGINS` | No | Comma-separated allowed origins. |
| `DATABASE_HOST` | Yes | Postgres host. |
| `DATABASE_PORT` | Yes | Postgres port. |
| `DATABASE_USER` | Yes | Postgres user. |
| `DATABASE_PASSWORD` | Yes | Postgres password. |
| `DATABASE_NAME` | Yes | Postgres database. |
| `DATABASE_MIGRATIONS_RUN` | No | Run TypeORM migrations on startup. |
| `REDIS_HOST` | Yes | Redis host for Bull and cache. |
| `REDIS_PORT` | Yes | Redis port. |
| `JWT_ACCESS_SECRET` | Production | Access-token signing secret, minimum 32 characters in production. |
| `JWT_REFRESH_SECRET` | Production | Refresh-token signing secret, minimum 32 characters in production. |
| `JWT_ACCESS_TTL` | No | Access token lifetime, default `15m`. |
| `JWT_REFRESH_TTL` | No | Refresh token lifetime, default `7d`. |
| `GOOGLE_CLIENT_ID` | No | Google OAuth client ID. |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth client secret. |
| `OPENAI_API_KEY` | AI features | OpenAI API key. |
| `OPENAI_MODEL` | No | Defaults to `gpt-4o-mini`. |
| `RATE_LIMIT_GLOBAL_LIMIT` | No | Global IP limit, default 100/min. |
| `RATE_LIMIT_MOCK_LIMIT` | No | Mock project limit, default 1000/min. |
| `RATE_LIMIT_AI_LIMIT` | No | AI user limit, default 10/min. |
| `VITE_API_URL` | Yes | Frontend API base URL. |

## Production Features

- Helmet security headers and strict CORS.
- Global, mock, and AI rate limits.
- Sanitized request inputs and validated spec upload pipe.
- Winston console/file logging with stack traces.
- Slow query logging over 500ms.
- TypeORM migrations and demo seed script.
- React error boundary, toast notifications, lazy routes, virtualized logs, keyboard shortcuts, dark mode, and resizable spec panels.

## Demo

Screenshot/GIF placeholder:

```text
docs/demo.gif
```

## Useful Commands

```bash
cd be && npm run migration:run
cd be && npm run seed:demo
cd be && npm test
cd fe && npm run build
```
