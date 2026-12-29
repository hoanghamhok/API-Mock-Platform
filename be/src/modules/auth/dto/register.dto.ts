import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { NormalizeEmail, Trim } from '../../../common/decorators/trim.decorator';

export class RegisterDto {
  @ApiProperty({ example: 'linh@example.com' })
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(320)
  email: string;

  @ApiProperty({ example: 'Linh Nguyen' })
  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name: string;

  @ApiProperty({ example: 'Str0ngPassword!' })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;
}
