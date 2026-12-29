import { ApiProperty } from '@nestjs/swagger';
import { IsObject } from 'class-validator';
import { JsonObject } from '../../../common/openapi/json';

export class GenerateDataDto {
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    example: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        email: { type: 'string', format: 'email' },
      },
    },
  })
  @IsObject()
  schema: JsonObject;
}
