import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../../app.module';
import { AuthService } from '../../modules/auth/auth.service';
import { SpecsService } from '../../modules/specs/specs.service';
import { WorkspacesService } from '../../modules/workspaces/workspaces.service';
import { ApiSpecFormat } from '../entities/api-spec.entity';
import { User } from '../entities/user.entity';
import { petstore } from './petstore';

const DEMO_USER = { email: 'demo@example.com', name: 'Demo User', password: 'DemoPassword123!' };

/** Creates a demo account with one project. Run it again to put the demo spec back. */
async function seed() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['warn', 'error'] });
  try {
    const workspaces = app.get(WorkspacesService);
    const users = app.get(DataSource).getRepository(User);

    if (!(await users.existsBy({ email: DEMO_USER.email }))) {
      await app.get(AuthService).register(DEMO_USER, { ipAddress: null, userAgent: null });
    }
    const { id: userId } = await users.findOneByOrFail({ email: DEMO_USER.email });

    const [ownWorkspace] = await workspaces.findAll(userId);
    const workspace = ownWorkspace ?? (await workspaces.create(userId, { name: 'Demo Workspace' }));

    const [ownProject] = await workspaces.listProjects(userId, workspace.id);
    const project =
      ownProject ??
      (await workspaces.createProject(userId, workspace.id, {
        name: 'Petstore Mock',
        description: 'A small pet shop API to try things out with.',
      }));

    await app.get(SpecsService).activate({
      projectId: project.id,
      userId,
      document: petstore,
      format: ApiSpecFormat.JSON,
    });

    const port = process.env.PORT ?? 3000;
    console.log(`Sign in as ${DEMO_USER.email} with the password ${DEMO_USER.password}`);
    console.log(`Try the mock: http://localhost:${port}/mock/${project.id}/pets`);
  } finally {
    await app.close();
  }
}

seed().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
