import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProductionIndexes1760000000000 implements MigrationInterface {
  name = 'ProductionIndexes1760000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_projects_workspace_slug" ON "projects" ("workspaceId", "slug")',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_api_specs_project_active" ON "api_specs" ("projectId", "isActive")',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_api_specs_project_created" ON "api_specs" ("projectId", "createdAt")',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_mock_routes_project_enabled" ON "mock_routes" ("projectId", "enabled")',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_mock_routes_project_method" ON "mock_routes" ("projectId", "method")',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_mock_logs_project_created" ON "mock_request_logs" ("projectId", "createdAt")',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_mock_logs_project_status" ON "mock_request_logs" ("projectId", "responseStatusCode")',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_mock_logs_project_method_path" ON "mock_request_logs" ("projectId", "method", "path")',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_ai_test_cases_spec_created" ON "ai_test_cases" ("specId", "createdAt")',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_breaking_reports_pair" ON "breaking_change_reports" ("baseSpecId", "candidateSpecId")',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_breaking_reports_pair"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_ai_test_cases_spec_created"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_mock_logs_project_method_path"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_mock_logs_project_status"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_mock_logs_project_created"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_mock_routes_project_method"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_mock_routes_project_enabled"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_api_specs_project_created"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_api_specs_project_active"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_projects_workspace_slug"');
  }
}
