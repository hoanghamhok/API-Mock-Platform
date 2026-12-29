import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { petSpec } from './support/pet-spec';
import { startTestApp, TestApp } from './support/test-app';

let t: TestApp;
before(async () => {
  t = await startTestApp(12);
});
after(() => t.stop());

test('the member list shows public fields only', async () => {
  const owner = await t.createUser();
  const { workspace } = await t.createProject(owner);
  const response = await t.call('GET', `/workspaces/${workspace.slug}/members`, {
    token: owner.token,
  });

  assert.equal(response.body.length, 1);
  assert.deepEqual(Object.keys(response.body[0].user).sort(), ['avatarUrl', 'email', 'id', 'name']);
});

test('people outside a workspace get the same answer as for one that does not exist', async () => {
  const owner = await t.createUser();
  const stranger = await t.createUser();
  const { workspace, project } = await t.createProject(owner);

  for (const path of [
    `/workspaces/${workspace.slug}`,
    `/workspaces/${workspace.id}/members`,
    '/workspaces/does-not-exist',
    `/projects/${project.id}`,
    `/projects/${project.id}/logs`,
    '/projects/not-a-uuid',
  ]) {
    const response = await t.call('GET', path, { token: stranger.token });
    assert.equal(response.status, 404, path);
  }
});

test('a viewer can read a spec but not change it', async () => {
  const owner = await t.createUser();
  const { workspace, project } = await t.createProject(owner, petSpec);
  const viewer = await t.createMember(owner, workspace.slug, 'viewer');

  const read = await t.call('GET', `/projects/${project.id}/spec`, { token: viewer.token });
  const write = await t.call('PUT', `/projects/${project.id}/spec`, {
    token: viewer.token,
    body: { format: 'json', document: petSpec },
  });

  assert.equal(read.status, 200);
  assert.equal(write.status, 403);
});

test('an invite works once, and only for the person it was sent to', async () => {
  const owner = await t.createUser();
  const friend = await t.createUser();
  const other = await t.createUser();
  const { workspace } = await t.createProject(owner);
  const invite = await t.call('POST', `/workspaces/${workspace.slug}/invites`, {
    token: owner.token,
    body: { email: friend.email },
  });
  const accept = (token: string) =>
    t.call('POST', '/workspaces/invites/accept', { token, body: { token: invite.body.token } });

  assert.equal(invite.body.tokenHash, undefined);
  assert.equal((await accept(other.token)).status, 403);
  assert.equal((await accept(friend.token)).status, 201);
  assert.equal((await accept(friend.token)).status, 404);
});

test('the same address can be invited and revoked again and again', async () => {
  const owner = await t.createUser();
  const { workspace } = await t.createProject(owner);

  for (let round = 0; round < 3; round += 1) {
    const invite = await t.call('POST', `/workspaces/${workspace.slug}/invites`, {
      token: owner.token,
      body: { email: 'friend@example.com' },
    });
    const revoked = await t.call(
      'DELETE',
      `/workspaces/${workspace.slug}/invites/${invite.body.id}`,
      { token: owner.token },
    );
    assert.equal(revoked.status, 200);
  }
});

test('the last owner cannot leave', async () => {
  const owner = await t.createUser();
  const { workspace } = await t.createProject(owner);
  const members = await t.call('GET', `/workspaces/${workspace.slug}/members`, {
    token: owner.token,
  });
  const response = await t.call(
    'DELETE',
    `/workspaces/${workspace.slug}/members/${members.body[0].id}`,
    { token: owner.token },
  );

  assert.equal(response.status, 400);
});

test('deleting a workspace stops its mocks and invites, and frees its name', async () => {
  const owner = await t.createUser();
  const friend = await t.createUser();
  const { workspace, project } = await t.createProject(owner, petSpec);
  const invite = await t.call('POST', `/workspaces/${workspace.slug}/invites`, {
    token: owner.token,
    body: { email: friend.email },
  });
  assert.equal((await t.call('GET', `/mock/${project.id}/pets`)).status, 200);

  const removed = await t.call('DELETE', `/workspaces/${workspace.slug}`, { token: owner.token });
  assert.equal(removed.status, 200);
  assert.equal((await t.call('GET', `/mock/${project.id}/pets`)).status, 404);
  assert.deepEqual((await t.call('GET', '/workspaces', { token: owner.token })).body, []);
  const accepted = await t.call('POST', '/workspaces/invites/accept', {
    token: friend.token,
    body: { token: invite.body.token },
  });
  assert.equal(accepted.status, 404);

  const again = await t.call('POST', '/workspaces', {
    token: owner.token,
    body: { name: workspace.name },
  });
  assert.equal(again.status, 201);
  assert.notEqual(again.body.slug, workspace.slug);
});

test('Vietnamese names give readable addresses', async () => {
  const owner = await t.createUser();
  const response = await t.call('POST', '/workspaces', {
    token: owner.token,
    body: { name: '  Thời tiết Đà Nẵng ' },
  });

  assert.equal(response.body.name, 'Thời tiết Đà Nẵng');
  assert.equal(response.body.slug, 'thoi-tiet-da-nang');
});

test('errors carry a code the client can use', async () => {
  const response = await t.call('GET', '/workspaces');

  assert.equal(response.status, 401);
  assert.equal(response.body.code, 'UNAUTHORIZED');
});
