import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { HttpMethod } from '../../../database/entities/http-method.enum';

/** A filter form sends an empty string for a field nobody filled in. */
const EmptyAsUndefined = () => Transform(({ value }) => (value === '' ? undefined : value));

export class LogFiltersDto {
  @ApiPropertyOptional({ enum: HttpMethod })
  @EmptyAsUndefined()
  @IsOptional()
  @IsEnum(HttpMethod)
  method?: HttpMethod;

  @ApiPropertyOptional({ example: '404', description: 'Status code or its first digits' })
  @EmptyAsUndefined()
  @IsOptional()
  @Matches(/^[1-5]\d{0,2}$/, {
    message: 'status must be a status code such as 404, or 4 for all 4xx',
  })
  status?: string;

  @ApiPropertyOptional({ example: '/pets', description: 'Part of the path' })
  @EmptyAsUndefined()
  @IsOptional()
  @IsString()
  @MaxLength(900)
  endpoint?: string;
}
