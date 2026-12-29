import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsOptional } from 'class-validator';
import { NormalizeEmail } from '../../../common/decorators/trim.decorator';
import { WorkspaceRole } from '../../../database/entities/workspace-member.entity';

export class InviteMemberDto {
  @ApiProperty({ example: 'teammate@example.com' })
  @NormalizeEmail()
  @IsEmail()
  email: string;

  @ApiPropertyOptional({ enum: WorkspaceRole, example: WorkspaceRole.MEMBER })
  @IsOptional()
  @IsEnum(WorkspaceRole)
  role?: WorkspaceRole;
}
