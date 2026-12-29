import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { petSpec } from './support/pet-spec';
import { startTestApp, TestApp, TestUser, waitFor } from './support/test-app';

let t: TestApp;
let owner: TestUser;
before(async () => {
  t = await startTestApp(14);
  owner = await t.createUser();
});
after(() => t.stop());

const generateTests = async (endpointId: string) => {
  const queued = await t.call('POST', `/ai/generate-tests/${endpointId}`, { token: owner.token });
  assert.equal(queued.status, 201);
  return waitFor(async () => {
    const job = await t.call('GET', `/ai/job-status/${queued.body.jobId}`, { token: owner.token });
    return job.body.status === 'completed' && { id: queued.body.jobId, ...job.body };
  });
};

test('AI routes are for members who may edit', async () => {
  const { workspace, project } = await t.createProject(owner, petSpec);
  const [endpoint] = (
    await t.call('GET', `/projects/${project.id}/endpoints`, { token: owner.token })
  ).body;
  const stranger = await t.createUser();
  const viewer = await t.createMember(owner, workspace.slug, 'viewer');
  const { id: jobId } = await generateTests(endpoint.id);

  for (const [path, body] of [
    [`/ai/generate-tests/${endpoint.id}`, {}],
    [`/ai/detect-changes/${project.id}`, {}],
    ['/ai/generate-data', { schema: { type: 'string' } }],
  ] as const) {
    assert.equal((await t.call('POST', path, { body })).status, 401, path);
  }
  for (const path of [`/ai/generate-tests/${endpoint.id}`, `/ai/detect-changes/${project.id}`]) {
    assert.equal((await t.call('POST', path, { body: {}, token: stranger.token })).status, 404);
    assert.equal((await t.call('POST', path, { body: {}, token: viewer.token })).status, 403);
  }
  assert.equal((await t.call('GET', `/ai/job-status/${jobId}`)).status, 401);
  const status = await t.call('GET', `/ai/job-status/${jobId}`, { token: stranger.token });
  assert.equal(status.status, 404);
});

test('generated test cases describe what the mock really answers', async () => {
  const { project } = await t.createProject(owner, petSpec);
  const endpoints = await t.call('GET', `/projects/${project.id}/endpoints`, {
    token: owner.token,
  });
  await Promise.all(endpoints.body.map((endpoint: any) => generateTests(endpoint.id)));
  const readCases = async () =>
    (await t.call('GET', `/projects/${project.id}/test-cases`, { token: owner.token })).body;
  const cases = await readCases();

  assert.ok(cases.some((testCase: any) => testCase.title === 'Rejects a body without "age"'));
  for (const { method, path, request, expectedResponse, title, model } of cases) {
    const url = `/mock/${project.id}${path.replace('{petId}', '7')}`;
    const { status, body } = await t.call(method, url, request);
    assert.equal(status, expectedResponse.statusCode, title);
    if (expectedResponse.body.message) {
      assert.equal(body.message, expectedResponse.body.message, title);
    } else {
      assert.deepEqual(body, expectedResponse.body, title);
    }
    assert.equal(model, 'built-in');
  }

  // Generating again replaces the drafts instead of adding to them.
  await generateTests(endpoints.body[0].id);
  assert.equal((await readCases()).length, cases.length);
});

test('comparing two versions reports what breaks clients', async () => {
  const { project } = await t.createProject(owner, petSpec);
  const { '/pets/{petId}': _removed, ...paths } = petSpec.paths;
  await t.call('PUT', `/projects/${project.id}/spec`, {
    token: owner.token,
    body: { format: 'json', document: { ...petSpec, paths } },
  });
  const report = await t.call('POST', `/ai/detect-changes/${project.id}`, {
    token: owner.token,
    body: {},
  });

  assert.equal(report.body.severity, 'critical');
  assert.deepEqual(report.body.summary, { breaking: 1, nonBreaking: 0, additions: 0 });
  assert.equal(report.body.changes[0].location, 'GET /pets/{petId}');
});

test('sample data follows the schema', async () => {
  const response = await t.call('POST', '/ai/generate-data', {
    token: owner.token,
    body: {
      schema: { type: 'object', properties: { email: { type: 'string', format: 'email' } } },
    },
  });

  assert.deepEqual(response.body.data, { email: 'user@example.com' });
});
