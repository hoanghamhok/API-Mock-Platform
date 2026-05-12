import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class DetectChangesDto {
  @ApiPropertyOptional({ description: 'Base spec id. Defaults to previous project spec.' })
  @IsOptional()
  @IsUUID()
  oldSpecId?: string;

  @ApiPropertyOptional({ description: 'Candidate spec id. Defaults to latest project spec.' })
  @IsOptional()
  @IsUUID()
  newSpecId?: string;
}
