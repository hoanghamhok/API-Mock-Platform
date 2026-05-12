import { ApiProperty } from '@nestjs/swagger';
import { IsObject } from 'class-validator';
import { JSONSchema } from '../ai.types';

export class GenerateDataDto {
  @ApiProperty({
    example: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        email: { type: 'string', format: 'email' },
      },
    },
  })
  @IsObject()
  schema: JSONSchema;
}
