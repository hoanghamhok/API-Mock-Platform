import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class AcceptInviteDto {
  @ApiProperty({ example: 'workspace_invite_token' })
  @IsString()
  @MinLength(24)
  token: string;
}
