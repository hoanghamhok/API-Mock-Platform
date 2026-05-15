import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsObject } from 'class-validator';
import { ApiSpecFormat } from '../../../database/entities/api-spec.entity';

export class UpdateProjectSpecDto {
  @ApiProperty({ enum: ApiSpecFormat, example: ApiSpecFormat.JSON })
  @IsIn([ApiSpecFormat.JSON, ApiSpecFormat.YAML])
  format: ApiSpecFormat;

  @ApiProperty({
    example: {
      openapi: '3.0.0',
      info: { title: 'Petstore Demo', version: '1.0.0' },
      paths: {},
    },
  })
  @IsObject()
  document: Record<string, unknown>;
}
