import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Creates every table. Generated with `migration:generate` on an empty database.
 * The composite indexes are not here because ProductionIndexes1760000000000 adds them.
 */
export class InitialSchema1750000000000 implements MigrationInterface {
  name = 'InitialSchema1750000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // A database created earlier with DATABASE_SYNC=true already has these tables.
    if (await queryRunner.hasTable('users')) {
      return;
    }

    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.query(
      `CREATE TABLE "refresh_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "tokenHash" character varying(255) NOT NULL, "familyId" uuid NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "revokedAt" TIMESTAMP WITH TIME ZONE, "replacedByTokenId" character varying, "userAgent" character varying(255), "ipAddress" inet, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_7d8bee0204106019488c4c50ffa" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_610102b60fea1455310ccd299d" ON "refresh_tokens" ("userId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_40e9a8b923a1b3fb4429a5c624" ON "refresh_tokens" ("familyId")`,
    );
    await queryRunner.query(
      `CREATE TABLE "workspaces" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(160) NOT NULL, "slug" character varying(180) NOT NULL, "description" text, "settings" jsonb NOT NULL DEFAULT '{}', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_098656ae401f3e1a4586f47fd8e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_b8e9fe62e93d60089dfc4f175f" ON "workspaces" ("slug")`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."workspace_members_role_enum" AS ENUM('owner', 'admin', 'member', 'viewer')`,
    );
    await queryRunner.query(
      `CREATE TABLE "workspace_members" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "workspaceId" uuid NOT NULL, "userId" uuid NOT NULL, "role" "public"."workspace_members_role_enum" NOT NULL DEFAULT 'member', "lastActiveAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_99bcb5fdac446371d41f048b24f" UNIQUE ("workspaceId", "userId"), CONSTRAINT "PK_22ab43ac5865cd62769121d2bc4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0dd45cb52108d0664df4e7e33e" ON "workspace_members" ("workspaceId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_22176b38813258c2aadaae3244" ON "workspace_members" ("userId")`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."workspace_invites_role_enum" AS ENUM('owner', 'admin', 'member', 'viewer')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."workspace_invites_status_enum" AS ENUM('pending', 'accepted', 'revoked', 'expired')`,
    );
    await queryRunner.query(
      `CREATE TABLE "workspace_invites" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "workspaceId" uuid NOT NULL, "email" character varying(320) NOT NULL, "role" "public"."workspace_invites_role_enum" NOT NULL DEFAULT 'member', "tokenHash" character varying(255) NOT NULL, "status" "public"."workspace_invites_status_enum" NOT NULL DEFAULT 'pending', "invitedById" uuid NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_cb95b50f5085789603f0cb29cd2" UNIQUE ("workspaceId", "email", "status"), CONSTRAINT "PK_43f7a0e0b0549fe2581e9cb57bc" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_15fbf04707ec6ecaad8667fbc2" ON "workspace_invites" ("workspaceId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_519a6f93e486dc281dc3c3a532" ON "workspace_invites" ("email")`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."users_provider_enum" AS ENUM('local', 'google')`,
    );
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "email" character varying(320) NOT NULL, "name" character varying(160) NOT NULL, "passwordHash" character varying, "provider" "public"."users_provider_enum" NOT NULL DEFAULT 'local', "providerId" character varying, "avatarUrl" character varying, "emailVerifiedAt" TIMESTAMP WITH TIME ZONE, "isActive" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_97672ac88f789774dd47f7c8be" ON "users" ("email")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_fab34e0791096b2a0a1bf8bd7f" ON "users" ("providerId")`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."ai_test_cases_status_enum" AS ENUM('draft', 'approved', 'archived')`,
    );
    await queryRunner.query(
      `CREATE TABLE "ai_test_cases" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "specId" uuid NOT NULL, "title" character varying(220) NOT NULL, "description" text NOT NULL, "method" character varying(16) NOT NULL, "path" character varying(600) NOT NULL, "request" jsonb NOT NULL DEFAULT '{}', "expectedResponse" jsonb NOT NULL DEFAULT '{}', "status" "public"."ai_test_cases_status_enum" NOT NULL DEFAULT 'draft', "model" character varying(80) NOT NULL DEFAULT 'gpt-4o-mini', "createdById" uuid, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_75c8c8ea615757b4e7099a4a391" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7b2c42a4624dac3d32074300f6" ON "ai_test_cases" ("specId")`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."breaking_change_reports_severity_enum" AS ENUM('low', 'medium', 'high', 'critical')`,
    );
    await queryRunner.query(
      `CREATE TABLE "breaking_change_reports" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "baseSpecId" uuid NOT NULL, "candidateSpecId" uuid NOT NULL, "severity" "public"."breaking_change_reports_severity_enum" NOT NULL DEFAULT 'low', "changes" jsonb NOT NULL DEFAULT '[]', "summary" jsonb NOT NULL DEFAULT '{}', "model" character varying(80) NOT NULL DEFAULT 'gpt-4o-mini', "requestedById" uuid, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_2b8cfe8f1c2022e7247bc51a242" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."mock_request_logs_method_enum" AS ENUM('GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS')`,
    );
    await queryRunner.query(
      `CREATE TABLE "mock_request_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "projectId" uuid NOT NULL, "routeId" uuid, "method" "public"."mock_request_logs_method_enum" NOT NULL, "path" character varying(900) NOT NULL, "query" jsonb NOT NULL DEFAULT '{}', "requestHeaders" jsonb NOT NULL DEFAULT '{}', "requestBody" jsonb, "responseStatusCode" integer NOT NULL, "responseBody" jsonb, "durationMs" integer NOT NULL, "ipAddress" inet, "userAgent" character varying(255), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_b37d5e9411498ee81835d03973d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_17c67a16cdc0b24de49be87cad" ON "mock_request_logs" ("projectId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a34da298b63fe67cf3d7e3ba2e" ON "mock_request_logs" ("routeId")`,
    );
    await queryRunner.query(
      `CREATE TABLE "mock_scenarios" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "projectId" uuid NOT NULL, "routeId" uuid NOT NULL, "name" character varying(120) NOT NULL, "is_default" boolean NOT NULL DEFAULT false, "statusCode" integer NOT NULL DEFAULT '200', "responseHeaders" jsonb NOT NULL DEFAULT '{}', "responseBody" jsonb, "responseSchema" jsonb, "latencyMs" integer NOT NULL DEFAULT '0', "enabled" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_419fb6f0282c8ef27d226aab7ac" UNIQUE ("routeId", "name"), CONSTRAINT "PK_fe2f10a54634050bdf1c60c7015" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_dec44f12c7f7d04ae29dd27cad" ON "mock_scenarios" ("projectId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ff4ded02ba6510bc2d8ae62994" ON "mock_scenarios" ("routeId")`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."mock_routes_method_enum" AS ENUM('GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS')`,
    );
    await queryRunner.query(
      `CREATE TABLE "mock_routes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "projectId" uuid NOT NULL, "specId" uuid NOT NULL, "method" "public"."mock_routes_method_enum" NOT NULL, "path" character varying(600) NOT NULL, "requestSchema" jsonb, "statusCode" integer NOT NULL DEFAULT '200', "responseHeaders" jsonb NOT NULL DEFAULT '{}', "responseBody" jsonb, "latencyMs" integer NOT NULL DEFAULT '0', "enabled" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_1530db40f4d95eae91544310eba" UNIQUE ("projectId", "method", "path"), CONSTRAINT "PK_2d1d322b4c84767d434e1db5af3" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d4ed358e690ccf50ff589e5803" ON "mock_routes" ("projectId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_34318cba2a14fc67cb653248c4" ON "mock_routes" ("specId")`,
    );
    await queryRunner.query(`CREATE TYPE "public"."api_specs_format_enum" AS ENUM('json', 'yaml')`);
    await queryRunner.query(
      `CREATE TABLE "api_specs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "projectId" uuid NOT NULL, "name" character varying(160) NOT NULL, "version" character varying(80) NOT NULL, "format" "public"."api_specs_format_enum" NOT NULL, "document" jsonb NOT NULL, "contentHash" character varying(64) NOT NULL, "isActive" boolean NOT NULL DEFAULT false, "uploadedById" uuid, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_cf28ca18c545c7b03c686f5a878" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_65fe93ef24e1619e5dd1707050" ON "api_specs" ("projectId")`,
    );
    await queryRunner.query(
      `CREATE TABLE "projects" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "workspaceId" uuid NOT NULL, "name" character varying(160) NOT NULL, "slug" character varying(180) NOT NULL, "description" text, "settings" jsonb NOT NULL DEFAULT '{}', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "UQ_164a3c1c502aaaebd631e1145df" UNIQUE ("workspaceId", "slug"), CONSTRAINT "PK_6271df0a7aed1d6c0691ce6ac50" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_108ff8a2d40c2b294511c92a7c" ON "projects" ("workspaceId")`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."analytics_events_type_enum" AS ENUM('mock_request', 'spec_upload', 'test_generated', 'breaking_change_detected')`,
    );
    await queryRunner.query(
      `CREATE TABLE "analytics_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "projectId" uuid NOT NULL, "type" "public"."analytics_events_type_enum" NOT NULL, "properties" jsonb NOT NULL DEFAULT '{}', "durationMs" integer, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_5d643d67a09b55653e98616f421" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_682d4f3d3aa36a06f65faaedde" ON "analytics_events" ("projectId")`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" ADD CONSTRAINT "FK_610102b60fea1455310ccd299de" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "workspace_members" ADD CONSTRAINT "FK_0dd45cb52108d0664df4e7e33e6" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "workspace_members" ADD CONSTRAINT "FK_22176b38813258c2aadaae32448" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "workspace_invites" ADD CONSTRAINT "FK_15fbf04707ec6ecaad8667fbc25" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "workspace_invites" ADD CONSTRAINT "FK_470772a0258ef0eb2ecbfee9345" FOREIGN KEY ("invitedById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "ai_test_cases" ADD CONSTRAINT "FK_7b2c42a4624dac3d32074300f69" FOREIGN KEY ("specId") REFERENCES "api_specs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "ai_test_cases" ADD CONSTRAINT "FK_3c336bc30ac06453bad93bad397" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "breaking_change_reports" ADD CONSTRAINT "FK_ef9e88c5b976127b6491c440934" FOREIGN KEY ("baseSpecId") REFERENCES "api_specs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "breaking_change_reports" ADD CONSTRAINT "FK_324efc54aa05ab97de711017038" FOREIGN KEY ("candidateSpecId") REFERENCES "api_specs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "breaking_change_reports" ADD CONSTRAINT "FK_8d118d590ac8898c16a86aecbb7" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "mock_request_logs" ADD CONSTRAINT "FK_17c67a16cdc0b24de49be87cada" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "mock_request_logs" ADD CONSTRAINT "FK_a34da298b63fe67cf3d7e3ba2ea" FOREIGN KEY ("routeId") REFERENCES "mock_routes"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "mock_scenarios" ADD CONSTRAINT "FK_dec44f12c7f7d04ae29dd27cad9" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "mock_scenarios" ADD CONSTRAINT "FK_ff4ded02ba6510bc2d8ae629945" FOREIGN KEY ("routeId") REFERENCES "mock_routes"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "mock_routes" ADD CONSTRAINT "FK_d4ed358e690ccf50ff589e58039" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "mock_routes" ADD CONSTRAINT "FK_34318cba2a14fc67cb653248c46" FOREIGN KEY ("specId") REFERENCES "api_specs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_specs" ADD CONSTRAINT "FK_65fe93ef24e1619e5dd1707050e" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_specs" ADD CONSTRAINT "FK_9800bfad8df44a9092a141d555d" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "projects" ADD CONSTRAINT "FK_108ff8a2d40c2b294511c92a7c8" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "analytics_events" ADD CONSTRAINT "FK_682d4f3d3aa36a06f65faaedded" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "analytics_events" DROP CONSTRAINT "FK_682d4f3d3aa36a06f65faaedded"`,
    );
    await queryRunner.query(
      `ALTER TABLE "projects" DROP CONSTRAINT "FK_108ff8a2d40c2b294511c92a7c8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_specs" DROP CONSTRAINT "FK_9800bfad8df44a9092a141d555d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "api_specs" DROP CONSTRAINT "FK_65fe93ef24e1619e5dd1707050e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "mock_routes" DROP CONSTRAINT "FK_34318cba2a14fc67cb653248c46"`,
    );
    await queryRunner.query(
      `ALTER TABLE "mock_routes" DROP CONSTRAINT "FK_d4ed358e690ccf50ff589e58039"`,
    );
    await queryRunner.query(
      `ALTER TABLE "mock_scenarios" DROP CONSTRAINT "FK_ff4ded02ba6510bc2d8ae629945"`,
    );
    await queryRunner.query(
      `ALTER TABLE "mock_scenarios" DROP CONSTRAINT "FK_dec44f12c7f7d04ae29dd27cad9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "mock_request_logs" DROP CONSTRAINT "FK_a34da298b63fe67cf3d7e3ba2ea"`,
    );
    await queryRunner.query(
      `ALTER TABLE "mock_request_logs" DROP CONSTRAINT "FK_17c67a16cdc0b24de49be87cada"`,
    );
    await queryRunner.query(
      `ALTER TABLE "breaking_change_reports" DROP CONSTRAINT "FK_8d118d590ac8898c16a86aecbb7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "breaking_change_reports" DROP CONSTRAINT "FK_324efc54aa05ab97de711017038"`,
    );
    await queryRunner.query(
      `ALTER TABLE "breaking_change_reports" DROP CONSTRAINT "FK_ef9e88c5b976127b6491c440934"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ai_test_cases" DROP CONSTRAINT "FK_3c336bc30ac06453bad93bad397"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ai_test_cases" DROP CONSTRAINT "FK_7b2c42a4624dac3d32074300f69"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workspace_invites" DROP CONSTRAINT "FK_470772a0258ef0eb2ecbfee9345"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workspace_invites" DROP CONSTRAINT "FK_15fbf04707ec6ecaad8667fbc25"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workspace_members" DROP CONSTRAINT "FK_22176b38813258c2aadaae32448"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workspace_members" DROP CONSTRAINT "FK_0dd45cb52108d0664df4e7e33e6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" DROP CONSTRAINT "FK_610102b60fea1455310ccd299de"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_682d4f3d3aa36a06f65faaedde"`);
    await queryRunner.query(`DROP TABLE "analytics_events"`);
    await queryRunner.query(`DROP TYPE "public"."analytics_events_type_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_108ff8a2d40c2b294511c92a7c"`);
    await queryRunner.query(`DROP TABLE "projects"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_65fe93ef24e1619e5dd1707050"`);
    await queryRunner.query(`DROP TABLE "api_specs"`);
    await queryRunner.query(`DROP TYPE "public"."api_specs_format_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_34318cba2a14fc67cb653248c4"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d4ed358e690ccf50ff589e5803"`);
    await queryRunner.query(`DROP TABLE "mock_routes"`);
    await queryRunner.query(`DROP TYPE "public"."mock_routes_method_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ff4ded02ba6510bc2d8ae62994"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_dec44f12c7f7d04ae29dd27cad"`);
    await queryRunner.query(`DROP TABLE "mock_scenarios"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a34da298b63fe67cf3d7e3ba2e"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_17c67a16cdc0b24de49be87cad"`);
    await queryRunner.query(`DROP TABLE "mock_request_logs"`);
    await queryRunner.query(`DROP TYPE "public"."mock_request_logs_method_enum"`);
    await queryRunner.query(`DROP TABLE "breaking_change_reports"`);
    await queryRunner.query(`DROP TYPE "public"."breaking_change_reports_severity_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_7b2c42a4624dac3d32074300f6"`);
    await queryRunner.query(`DROP TABLE "ai_test_cases"`);
    await queryRunner.query(`DROP TYPE "public"."ai_test_cases_status_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_fab34e0791096b2a0a1bf8bd7f"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_97672ac88f789774dd47f7c8be"`);
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP TYPE "public"."users_provider_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_519a6f93e486dc281dc3c3a532"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_15fbf04707ec6ecaad8667fbc2"`);
    await queryRunner.query(`DROP TABLE "workspace_invites"`);
    await queryRunner.query(`DROP TYPE "public"."workspace_invites_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."workspace_invites_role_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_22176b38813258c2aadaae3244"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_0dd45cb52108d0664df4e7e33e"`);
    await queryRunner.query(`DROP TABLE "workspace_members"`);
    await queryRunner.query(`DROP TYPE "public"."workspace_members_role_enum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_b8e9fe62e93d60089dfc4f175f"`);
    await queryRunner.query(`DROP TABLE "workspaces"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_40e9a8b923a1b3fb4429a5c624"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_610102b60fea1455310ccd299d"`);
    await queryRunner.query(`DROP TABLE "refresh_tokens"`);
  }
}
