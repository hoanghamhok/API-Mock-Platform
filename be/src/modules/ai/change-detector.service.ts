import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiSpec } from '../../database/entities/api-spec.entity';
import {
  BreakingChangeReport,
  BreakingChangeSeverity,
} from '../../database/entities/breaking-change-report.entity';
import { BUILT_IN_MODEL, Change, ChangeSeverity, ChangeType } from './ai.types';
import { OpenAIService } from './openai.service';
import { diffSpecs } from './spec-diff';

const TYPES: ChangeType[] = ['breaking', 'non-breaking', 'addition'];
/** From harmless to worst. */
const SEVERITIES: ChangeSeverity[] = ['low', 'medium', 'high', 'critical'];

@Injectable()
export class ChangeDetectorService {
  private readonly logger = new Logger(ChangeDetectorService.name);

  constructor(
    @InjectRepository(BreakingChangeReport)
    private readonly reports: Repository<BreakingChangeReport>,
    private readonly openai: OpenAIService,
  ) {}

  async detectAndSave(baseSpec: ApiSpec, candidateSpec: ApiSpec, requestedById: string) {
    // The comparison itself needs no AI. A model may only add what the rules cannot see.
    const found = diffSpecs(baseSpec.document, candidateSpec.document);
    const suggested = await this.suggestMore(baseSpec, candidateSpec, found);
    const changes = [...found, ...suggested];
    const count = (type: ChangeType) => changes.filter((change) => change.type === type).length;

    return this.reports.save(
      this.reports.create({
        baseSpecId: baseSpec.id,
        candidateSpecId: candidateSpec.id,
        severity: this.worstSeverity(changes),
        changes: changes as unknown as Array<Record<string, unknown>>,
        summary: {
          breaking: count('breaking'),
          nonBreaking: count('non-breaking'),
          additions: count('addition'),
        },
        model: suggested.length ? this.openai.getModel() : BUILT_IN_MODEL,
        requestedById,
      }),
    );
  }

  private async suggestMore(baseSpec: ApiSpec, candidateSpec: ApiSpec, found: Change[]) {
    if (!this.openai.isConfigured()) {
      return [];
    }

    try {
      const result = await this.openai.completeJson<{ changes?: Change[] }>(
        [
          'Compare these two OpenAPI specs and list contract changes that KNOWN_CHANGES does not mention yet.',
          'Classify each change as breaking, non-breaking, or addition. Return an empty list if nothing is missing.',
          'Return JSON: {"changes":[{"type":"breaking|non-breaking|addition","severity":"low|medium|high|critical","location":"...","description":"..."}]}',
          `KNOWN_CHANGES=${JSON.stringify(found)}`,
          `OLD_SPEC=${JSON.stringify(baseSpec.document)}`,
          `NEW_SPEC=${JSON.stringify(candidateSpec.document)}`,
        ].join('\n'),
      );
      return Array.isArray(result?.changes) ? result.changes.filter(isChange) : [];
    } catch (error) {
      this.logger.warn(`AI comparison skipped: ${error instanceof Error ? error.message : error}`);
      return [];
    }
  }

  private worstSeverity(changes: Change[]) {
    const worst = Math.max(0, ...changes.map(({ severity }) => SEVERITIES.indexOf(severity)));
    return SEVERITIES[worst] as BreakingChangeSeverity;
  }
}

function isChange(change: Change) {
  return (
    TYPES.includes(change?.type) &&
    SEVERITIES.includes(change.severity) &&
    typeof change.location === 'string' &&
    typeof change.description === 'string'
  );
}
