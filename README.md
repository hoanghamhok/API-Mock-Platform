# API Mock Platform

Give it an OpenAPI document and it answers like the real API would. Frontend work can start before the backend exists, and you can see every call your app makes.

- **Mock server**: one URL per project, sample data built from your schemas, request bodies checked against them.
- **Request inspector**: calls show up live, with headers and bodies.
- **Contract tools**: finds breaking changes between two versions of a spec and writes test cases for each endpoint.
- **Teams**: workspaces with owner, admin, member, and viewer roles.

![The spec editor with its endpoints and mock responses](docs/spec.png)

## Quick start

You need Docker.

```bash
docker compose up --build
```

Then load the demo project from a second terminal:

```bash
docker compose exec backend node dist/database/seeds/demo.seed.js
```

It prints the demo account and the address of a mock you can call right away.

| | |
| --- | --- |
| App | http://localhost:8080 |
| API documentation | http://localhost:3000/docs |
| Health check | http://localhost:3000/health |

## Calling a mock

Every endpoint in your spec is available under `http://localhost:3000/mock/<project id>/...`. No token is needed, and browsers may call it from any origin.

```bash
curl http://localhost:3000/mock/$PROJECT/pets/7
curl -X POST http://localhost:3000/mock/$PROJECT/pets \
  -H 'Content-Type: application/json' -d '{"name":"Milo","age":3}'
```

| You send | You get |
| --- | --- |
| A valid request | The first documented success status, with its example or data made from the schema |
| A body that does not match the schema | `400` and a list of what is wrong |
| `X-Mock-Scenario: 404` | The response documented for 404. Named examples work the same way |
| A path or method the spec does not have | `404` |
| More than 1,000 calls a minute to one project | `429` |

![The request inspector](docs/logs.png)

## How it works

```text
React app ──REST──────────► NestJS API ──► PostgreSQL   specs, routes, request logs
          ◄──Socket.IO────      │     ──► Redis         job queue, log buffer
                                └─────► OpenAI          optional
```

- **Saving a spec** checks every schema, then replaces the mock routes in one transaction. A spec that does not work changes nothing.
- **Request logs** go to a Redis list first and to PostgreSQL in batches, so a mock call never waits for the database to write its log. Members watching the project get each call over a WebSocket immediately. Values of `Authorization`, `Cookie`, and `X-API-Key` headers are never stored.
- **Change detection** compares two versions from the client's side: a new required field breaks requests, a removed field breaks responses.
- **Sessions** use a 15-minute access token and a refresh token in an HTTP-only cookie. The refresh token changes on every use, and using an old one again signs that session out.
- **Without an OpenAI key** everything still works: test cases and sample data are derived from the spec.

## Development

You need Node 22 and Docker for the databases.

```bash
docker compose -f be/docker-compose.yml up -d

cp be/.env.example be/.env
cd be && npm install && npm run start:dev
```

```bash
cp fe/.env.example fe/.env
cd fe && npm install && npm run dev
```

The app runs on http://localhost:5173. `npm run seed:demo` in `be` loads the demo project.

### Tests

```bash
cd be
npm run lint
npm test            # unit tests, no services needed
npm run test:e2e    # the whole API against PostgreSQL and Redis
```

The end-to-end tests create their own databases and remove them again. They use Redis databases 11 to 14.

After changing an entity, create the migration with:

```bash
npm run typeorm -- migration:generate src/database/migrations/WhatChanged
```

CI fails when an entity and the migrations disagree.

## Configuration

The backend reads environment variables or `be/.env`.

| Variable | Default | |
| --- | --- | --- |
| `NODE_ENV` | `development` | `production` requires your own JWT secrets |
| `PORT` | `3000` | |
| `FRONTEND_URL` | `http://localhost:5173` | Where Google sign-in returns to. With `https` the cookies become secure |
| `CORS_ORIGINS` | `FRONTEND_URL` | Comma-separated origins that may use the management API |
| `TRUST_PROXY` | `0` | Number of proxies in front of the API. Rate limits need the real client address |
| `DATABASE_HOST`, `_PORT`, `_USER`, `_PASSWORD`, `_NAME` | `localhost`, `5432`, `postgres`, `postgres`, `api_mock_platform` | |
| `DATABASE_MIGRATIONS_RUN` | `false` | Run migrations on startup |
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_DB` | `localhost`, `6379`, `0` | |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | development only | At least 32 characters each |
| `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL` | `15m`, `7d` | |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | | Google sign-in appears once these are set |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | none, `gpt-4o-mini` | |
| `RATE_LIMIT_GLOBAL_LIMIT` | `100` | Management API calls per minute, for each address and route |
| `RATE_LIMIT_AUTH_LIMIT` | `10` | Attempts to sign in or sign up per minute, for each address |
| `RATE_LIMIT_MOCK_LIMIT` | `1000` | Mock calls per minute, for each project |
| `RATE_LIMIT_AI_LIMIT` | `10` | AI requests per minute, for each user |
| `SLOW_QUERY_THRESHOLD_MS` | `500` | Slower queries are written to the log |

The frontend has one, `VITE_API_URL`, the address of the backend. It is fixed when the frontend is built.

## Before you deploy

- Set your own `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `POSTGRES_PASSWORD`. The ones in `docker-compose.yml` are public.
- Serve the app and the API from the same site, for example `app.example.com` and `api.example.com`. The session cookie is not sent across sites.
- Run one backend instance. WebSocket rooms and rate limits live in its memory.
- Coming from an older version: the migrations run by themselves, everyone has to sign in again, and open invites have to be sent again.
