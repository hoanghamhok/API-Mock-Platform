import 'reflect-metadata';
import bcrypt from 'bcryptjs';
import dataSource from '../data-source';
import { ApiSpec, ApiSpecFormat } from '../entities/api-spec.entity';
import { HttpMethod } from '../entities/http-method.enum';
import { MockRoute } from '../entities/mock-route.entity';
import { Project } from '../entities/project.entity';
import { User } from '../entities/user.entity';
import { Workspace } from '../entities/workspace.entity';
import { WorkspaceMember, WorkspaceRole } from '../entities/workspace-member.entity';

async function seed() {
  await dataSource.initialize();

  const users = dataSource.getRepository(User);
  const workspaces = dataSource.getRepository(Workspace);
  const members = dataSource.getRepository(WorkspaceMember);
  const projects = dataSource.getRepository(Project);
  const specs = dataSource.getRepository(ApiSpec);
  const routes = dataSource.getRepository(MockRoute);

  const user = await users.save(
    users.create({
      email: 'demo@example.com',
      name: 'Demo User',
      passwordHash: await bcrypt.hash('DemoPassword123!', 10),
    }),
  );
  const workspace = await workspaces.save(workspaces.create({ name: 'Demo Workspace', slug: 'demo' }));
  await members.save(members.create({ workspaceId: workspace.id, userId: user.id, role: WorkspaceRole.OWNER }));
  const project = await projects.save(
    projects.create({
      workspaceId: workspace.id,
      name: 'Petstore Mock',
      slug: 'petstore-mock',
      description: 'Demo OpenAPI mock project',
    }),
  );

  const document = {
    openapi: '3.0.0',
    info: { title: 'Petstore Demo', version: '1.0.0' },
    paths: {
      '/pets': {
        get: {
          responses: {
            '200': {
              description: 'Pets',
              content: { 'application/json': { schema: { type: 'array', items: { type: 'object' } } } },
            },
          },
        },
      },
    },
  };

  const spec = await specs.save(
    specs.create({
      projectId: project.id,
      name: 'Petstore Demo',
      version: '1.0.0',
      format: ApiSpecFormat.JSON,
      document,
      contentHash: 'demo-seed',
      isActive: true,
      uploadedById: user.id,
    }),
  );

  await routes.save(
    routes.create({
      projectId: project.id,
      specId: spec.id,
      method: HttpMethod.GET,
      path: '/pets',
      requestSchema: null,
      statusCode: 200,
      responseHeaders: { 'content-type': 'application/json' },
      responseBody: [{ id: 'pet_001', name: 'Milo', adoptedAt: '2026-05-12' }],
      latencyMs: 80,
    }),
  );

  await dataSource.destroy();
}

seed().catch(async (error) => {
  console.error(error);
  if (dataSource.isInitialized) {
    await dataSource.destroy();
  }
  process.exit(1);
});
