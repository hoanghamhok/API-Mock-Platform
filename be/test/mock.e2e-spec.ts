import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { RequestLogService } from '../src/modules/mock-engine/request-log.service';
import { petSpec } from './support/pet-spec';
import { startTestApp, TestApp, TestUser, waitFor } from './support/test-app';

let t: TestApp;
let owner: TestUser;
let projectId: string;
before(async () => {
  t = await startTestApp(13);
  owner = await t.createUser();
  projectId = (await t.createProject(owner, petSpec)).project.id;
});
after(() => t.stop());

const mock = (method: string, path: string, options?: Parameters<TestApp['call']>[2]) =>
  t.call(method, `/mock/${projectId}${path}`, options);
const saveSpec = (document: unknown, id = projectId) =>
  t.call('PUT', `/projects/${id}/spec`, { token: owner.token, body: { format: 'json', document } });
const endpoints = async () =>
  (await t.call('GET', `/projects/${projectId}/endpoints`, { token: owner.token })).body;
const savedLogs = (query = '') =>
  t.call('GET', `/projects/${projectId}/logs${query}`, { token: owner.token });

test('answers with data built from the schemas behind $ref', async () => {
  const { status, body } = await mock('GET', '/pets');

  assert.equal(status, 200);
  assert.deepEqual(body, [
    { name: 'string', age: 0, contact: 'user@example.com', status: 'available', id: 1 },
  ]);
});

test('checks request bodies against the schema', async () => {
  const valid = await mock('POST', '/pets', { body: { name: 'Milo', age: 3 } });
  const missing = await mock('POST', '/pets', { body: { name: 'Milo' } });
  const wrongFormat = await mock('POST', '/pets', { body: { name: 'Milo', age: 3, contact: 'x' } });

  assert.equal(valid.status, 201);
  assert.equal(missing.status, 400);
  assert.match(missing.body.errors[0], /age/);
  assert.equal(wrongFormat.status, 400);
});

test('X-Mock-Scenario selects another documented response', async () => {
  const scenario = (name: string) =>
    mock('GET', '/pets/7', { headers: { 'x-mock-scenario': name } });

  assert.deepEqual(await scenario('404').then(({ status, body }) => ({ status, body })), {
    status: 404,
    body: { message: 'No such pet' },
  });
  assert.equal((await scenario('418')).status, 404);
  assert.match((await scenario('418')).body.message, /No mock scenario named "418"/);
});

test('any web app may call a mock, but not the management API', async () => {
  const headers = { origin: 'http://localhost:4200' };
  const allowed = await mock('GET', '/pets', { headers });
  const refused = await t.call('GET', '/workspaces', { headers });

  assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:4200');
  assert.equal(refused.headers.get('access-control-allow-origin'), null);
});

test('unknown projects and methods get a clear 4xx', async () => {
  assert.equal((await t.call('GET', `/mock/${randomUUID()}/pets`)).status, 404);
  assert.equal((await t.call('GET', '/mock/not-a-uuid/pets')).status, 404);
  assert.equal((await mock('PROPFIND', '/pets')).status, 405);
  assert.equal((await mock('GET', '/nothing-here')).status, 404);
});

test('sends numbers, strings and null as JSON', async () => {
  const { project } = await t.createProject(owner, {
    openapi: '3.0.0',
    info: { title: 'Primitives', version: '1' },
    paths: {
      '/number': response({ schema: { type: 'integer' } }),
      '/string': response({ schema: { type: 'string' } }),
      '/null': response({ example: null }),
      '/files/{name}.json': response({ example: 'file' }),
    },
  });
  const body = async (path: string) => (await t.call('GET', `/mock/${project.id}${path}`)).body;

  assert.equal(await body('/number'), 1);
  assert.equal(await body('/string'), 'string');
  assert.equal(await body('/null'), null);
  assert.equal(await body('/files/a%2Fb.json'), 'file');
});

test('saving a spec again keeps the ids of its routes', async () => {
  const before = await endpoints();
  assert.equal(
    (await saveSpec({ ...petSpec, info: { title: 'Pets', version: '1.1' } })).status,
    200,
  );

  assert.deepEqual(
    (await endpoints()).map(({ id }: { id: string }) => id),
    before.map(({ id }: { id: string }) => id),
  );
});

test('a spec that is not valid is refused and changes nothing', async () => {
  const before = await endpoints();
  const brokenSchema = {
    ...petSpec,
    paths: {
      '/a': {
        post: {
          requestBody: { content: { 'application/json': { schema: { $ref: '#/nowhere' } } } },
        },
      },
    },
  };

  for (const document of [{}, { swagger: '2.0', paths: {} }, { openapi: '3.0.0' }, brokenSchema]) {
    assert.equal((await saveSpec(document)).status, 400);
  }
  assert.equal((await endpoints()).length, before.length);
});

test('gives a spec back exactly as it was written', async () => {
  const { project } = await t.createProject(owner);
  const document = { paths: {}, openapi: '3.0.0', info: { version: '1', title: 'Z before a' } };
  await saveSpec(document, project.id);
  const spec = await t.call('GET', `/projects/${project.id}/spec`, { token: owner.token });

  assert.equal(JSON.stringify(spec.body.document), JSON.stringify(document));
});

test('accepts large specs and reports ones that are too large', async () => {
  const { project } = await t.createProject(owner);
  const withDescription = (length: number) => ({
    ...petSpec,
    info: { ...petSpec.info, description: 'x'.repeat(length) },
  });

  assert.equal((await saveSpec(withDescription(1_000_000), project.id)).status, 200);
  const tooLarge = await saveSpec(withDescription(3_000_000), project.id);
  assert.equal(tooLarge.status, 413);
  assert.equal(tooLarge.body.code, 'PAYLOAD_TOO_LARGE');
});

test('a spec file can be uploaded by members only', async () => {
  const { project } = await t.createProject(owner);
  const stranger = await t.createUser();
  const upload = (token?: string) => {
    const form = new FormData();
    const yaml =
      'openapi: 3.0.0\ninfo: { title: Uploaded, version: "2" }\npaths:\n  /ping: { get: {} }\n';
    form.append('file', new Blob([yaml]), 'spec.yaml');
    return t.call('POST', `/projects/${project.id}/spec/upload`, { token, body: form });
  };

  assert.equal((await upload()).status, 401);
  assert.equal((await upload(stranger.token)).status, 404);
  const uploaded = await upload(owner.token);
  assert.equal(uploaded.status, 201);
  assert.equal(uploaded.body.name, 'Uploaded');
  assert.equal((await t.call('GET', `/mock/${project.id}/ping`)).status, 200);
});

test('strange requests are logged and do not stop the server', async () => {
  await mock('GET', '/pets', { headers: { 'user-agent': 'a'.repeat(400) } });
  await mock('POST', '/pets', { body: { name: 'a\u0000b', age: 1 } });
  await mock('GET', `/${'long'.repeat(400)}`);

  const logs = (await savedLogs()).body;
  assert.ok(logs.some((log: any) => log.userAgent?.length === 255));
  assert.ok(logs.some((log: any) => log.requestBody?.name === 'a\u0000b'));
  assert.ok(logs.some((log: any) => log.path.length === 900));
});

test('a log outlives the route it belongs to', async () => {
  const { project } = await t.createProject(owner, petSpec);
  await t.call('GET', `/mock/${project.id}/pets`);
  await saveSpec({ ...petSpec, paths: {} }, project.id);

  const logs = await t.call('GET', `/projects/${project.id}/logs`, { token: owner.token });
  assert.equal(logs.body.length, 1);
  assert.equal(logs.body[0].routeId, null);
});

test('credentials in request headers are not stored', async () => {
  await mock('GET', '/pets', { headers: { authorization: 'Bearer secret', 'x-trace': 'kept' } });
  const { body } = await savedLogs();
  const log = body.find((item: any) => item.requestHeaders['x-trace']);

  assert.equal(log.requestHeaders.authorization, '[hidden]');
});

test('log filters', async () => {
  await mock('GET', '/a_b');
  await mock('GET', '/axb');

  assert.equal((await savedLogs('?method=&status=&endpoint=')).status, 200);
  assert.equal((await savedLogs('?method=GE')).status, 400);
  assert.ok((await savedLogs('?status=4')).body.every((log: any) => log.responseStatusCode >= 400));
  assert.deepEqual(
    (await savedLogs('?endpoint=a_b')).body.map((log: any) => log.path),
    ['/a_b'],
  );
});

test('live logs reach members and nobody else', async () => {
  const stranger = await t.createUser();
  const member = t.connect('/logs', owner.token);
  const outsider = t.connect('/logs', stranger.token);
  const anonymous = t.connect('/logs');
  const received: string[] = [];
  outsider.on('request-log', () => received.push('outsider'));
  anonymous.on('request-log', () => received.push('anonymous'));

  const refused = await new Promise((resolve) => anonymous.on('connect_error', resolve));
  assert.match(String(refused), /unauthorized/);
  const denied = new Promise((resolve) => outsider.on('join-denied', resolve));
  outsider.emit('join-project', { projectId });
  await denied;
  const joined = new Promise((resolve) => member.on('project-joined', resolve));
  member.emit('join-project', { projectId });
  await joined;

  const live = new Promise<any>((resolve) => member.on('request-log', resolve));
  await mock('GET', '/pets');
  assert.equal((await live).path, '/pets');
  assert.deepEqual(received, []);
});

test('analytics count the last 24 hours, however many older logs there are', async () => {
  const { project } = await t.createProject(owner, petSpec);
  const routes = await t.call('GET', `/projects/${project.id}/endpoints`, { token: owner.token });
  const petRoute = routes.body.find((route: any) => route.path === '/pets/{petId}');
  await t.database.query(
    `INSERT INTO mock_request_logs ("projectId", "routeId", method, path, "responseStatusCode", "durationMs", "createdAt")
     SELECT $1::uuid, NULL::uuid, 'GET'::mock_request_logs_method_enum, '/old', 200, 5, now() - interval '3 days' FROM generate_series(1, 6000)
     UNION ALL
     SELECT $1::uuid, $2::uuid, 'GET', '/pets/' || n, 200, n * 10, now() - interval '5 hours' FROM generate_series(1, 3) n
     UNION ALL
     SELECT $1::uuid, NULL, 'GET', '/nope', 404, 1, now() - interval '2 hours'`,
    [project.id, petRoute.id],
  );
  const { body } = await t.call('GET', `/projects/${project.id}/analytics`, { token: owner.token });

  assert.deepEqual(body.requestsByEndpoint, [
    { endpoint: 'GET /pets/{petId}', count: 3 },
    { endpoint: 'GET /nope', count: 1 },
  ]);
  assert.deepEqual(body.statusDistribution, [
    { status: '200', count: 3 },
    { status: '404', count: 1 },
  ]);
  assert.equal(body.slowestEndpoints[0].avgResponseTime, 20);
  assert.equal(body.requestsOverTime.length, 24);
  const times = body.requestsOverTime.map(({ time }: { time: string }) => time);
  assert.deepEqual(times, [...times].sort());
  assert.deepEqual(
    body.requestsOverTime.map(({ count }: { count: number }) => count).filter(Boolean),
    [3, 1],
  );
});

test('logs that Redis cannot take are kept in memory', async () => {
  const service = t.app.get(RequestLogService) as any;
  const rpush = service.redis.rpush;
  service.redis.rpush = () => Promise.reject(new Error('Connection is closed.'));
  await mock('GET', '/while-redis-is-down').finally(() => (service.redis.rpush = rpush));

  await waitFor(async () => (await savedLogs('?endpoint=while-redis')).body.length === 1);
});

function response(media: object) {
  return {
    get: { responses: { 200: { description: '', content: { 'application/json': media } } } },
  };
}
