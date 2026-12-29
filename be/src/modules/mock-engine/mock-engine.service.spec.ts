import test from 'node:test';
import assert from 'node:assert/strict';
import { NotFoundException } from '@nestjs/common';
import { HttpMethod } from '../../database/entities/http-method.enum';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { MockEngineService } from './mock-engine.service';

const createService = (routes: Partial<MockRoute>[]) =>
  new MockEngineService(
    {
      find: async ({ where }: { where: Partial<MockRoute> }) =>
        routes.filter(
          (route) =>
            route.projectId === where.projectId &&
            route.method === where.method &&
            route.enabled === where.enabled,
        ),
    } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

test('matchEndpoint matches colon path params', async () => {
  const service = createService([
    {
      id: 'route-1',
      projectId: 'project-1',
      method: HttpMethod.GET,
      path: '/users/:id',
      enabled: true,
    },
  ]);

  const route = await service.matchEndpoint('project-1', HttpMethod.GET, '/users/123');

  assert.equal(route.id, 'route-1');
});

test('matchEndpoint supports OpenAPI-style path params', async () => {
  const service = createService([
    {
      id: 'route-1',
      projectId: 'project-1',
      method: HttpMethod.GET,
      path: '/orders/{orderId}/items/{itemId}',
      enabled: true,
    },
  ]);

  const route = await service.matchEndpoint(
    'project-1',
    HttpMethod.GET,
    '/orders/ord-1/items/item-1',
  );

  assert.equal(route.id, 'route-1');
});

test('matchEndpoint prefers the most specific matching route', async () => {
  const service = createService([
    {
      id: 'generic-route',
      projectId: 'project-1',
      method: HttpMethod.GET,
      path: '/users/:id',
      enabled: true,
    },
    {
      id: 'specific-route',
      projectId: 'project-1',
      method: HttpMethod.GET,
      path: '/users/me',
      enabled: true,
    },
  ]);

  const route = await service.matchEndpoint('project-1', HttpMethod.GET, '/users/me');

  assert.equal(route.id, 'specific-route');
});

test('matchEndpoint throws a clear 404 when no route matches', async () => {
  const service = createService([
    {
      id: 'route-1',
      projectId: 'project-1',
      method: HttpMethod.POST,
      path: '/users',
      enabled: true,
    },
  ]);

  await assert.rejects(
    () => service.matchEndpoint('project-1', HttpMethod.GET, '/users/123'),
    (error) => {
      assert.ok(error instanceof NotFoundException);
      assert.match(error.message, /No mock endpoint found/);
      return true;
    },
  );
});
