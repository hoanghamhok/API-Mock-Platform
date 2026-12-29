import { MigrationInterface, QueryRunner } from 'typeorm';

const jsonColumns = [
  ['api_specs', 'document'],
  ['mock_routes', 'requestSchema'],
  ['mock_routes', 'responseBody'],
  ['mock_scenarios', 'responseBody'],
  ['mock_request_logs', 'query'],
  ['mock_request_logs', 'requestHeaders'],
  ['mock_request_logs', 'requestBody'],
  ['mock_request_logs', 'responseBody'],
];

/** Databases made with DATABASE_SYNC have these twice: the older migration named them. */
const duplicateIndexes = [
  'IDX_ee732213892190f565aa76596f',
  'IDX_728178ec268e250dd01cba47c1',
  'IDX_ad157b50ff5a16b899e547bd00',
  'IDX_767229c3ba72b650f437559384',
  'IDX_a531a876d012fff71f9fc6863a',
  'IDX_9fd99a3216eaa177a88fb1842e',
  'IDX_4da5d4dbfa77bf99f90ab17733',
  'IDX_90b360fbe2fccd531223fbedda',
  'IDX_c4390af53b558e03090f201576',
];

export class DataFixes1798560000000 implements MigrationInterface {
  name = 'DataFixes1798560000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // json keeps the order of the keys and accepts \u0000; jsonb does neither.
    for (const [table, column] of jsonColumns) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE json USING "${column}"::json`,
      );
    }

    // The old constraint allowed only one revoked invite per address, so revoking twice failed.
    await queryRunner.query(
      'ALTER TABLE "workspace_invites" DROP CONSTRAINT IF EXISTS "UQ_cb95b50f5085789603f0cb29cd2"',
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_workspace_invites_pending" ON "workspace_invites" ("workspaceId", "email") WHERE "status" = 'pending'`,
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_workspace_invites_token" ON "workspace_invites" ("tokenHash")',
    );

    // The unique constraint on the same two columns already has an index.
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_projects_workspace_slug"');
    for (const name of duplicateIndexes) {
      await queryRunner.query(`DROP INDEX IF EXISTS "${name}"`);
    }

    // Deleting a workspace used to leave its projects, and their mock endpoints, alive.
    await queryRunner.query(`
      UPDATE "projects"
      SET "deletedAt" = "workspaces"."deletedAt"
      FROM "workspaces"
      WHERE "workspaces"."id" = "projects"."workspaceId"
        AND "workspaces"."deletedAt" IS NOT NULL
        AND "projects"."deletedAt" IS NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE INDEX "IDX_projects_workspace_slug" ON "projects" ("workspaceId", "slug")',
    );
    await queryRunner.query('DROP INDEX "IDX_workspace_invites_token"');
    await queryRunner.query('DROP INDEX "UQ_workspace_invites_pending"');
    await queryRunner.query(
      'ALTER TABLE "workspace_invites" ADD CONSTRAINT "UQ_cb95b50f5085789603f0cb29cd2" UNIQUE ("workspaceId", "email", "status")',
    );
    for (const [table, column] of jsonColumns) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE jsonb USING "${column}"::jsonb`,
      );
    }
  }
}
