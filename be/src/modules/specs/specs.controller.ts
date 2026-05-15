import {
  BadRequestException,
  Controller,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { memoryStorage } from 'multer';
import YAML from 'yaml';
import { Repository } from 'typeorm';
import { SpecFileValidationPipe } from '../../common/pipes/spec-file-validation.pipe';
import { ApiSpec, ApiSpecFormat } from '../../database/entities/api-spec.entity';

interface UploadedSpecFile {
  originalname: string;
  size: number;
  buffer: Buffer;
}

@ApiTags('specs')
@Controller()
export class SpecsController {
  constructor(
    @InjectRepository(ApiSpec)
    private readonly specs: Repository<ApiSpec>,
  ) {}

  @Post('projects/:projectId/spec/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 1024 * 1024 },
    }),
  )
  async uploadSpec(
    @Param('projectId') projectId: string,
    @UploadedFile(new SpecFileValidationPipe()) file: UploadedSpecFile,
  ) {
    const raw = file.buffer.toString('utf8');
    const isJson = file.originalname.toLowerCase().endsWith('.json');
    const document = this.parseDocument(raw, isJson);

    await this.specs.update({ projectId, isActive: true }, { isActive: false });
    const spec = await this.specs.save(
      this.specs.create({
        projectId,
        name: this.specName(document, file.originalname),
        version: this.specVersion(document),
        format: isJson ? ApiSpecFormat.JSON : ApiSpecFormat.YAML,
        document,
        contentHash: createHash('sha256').update(raw).digest('hex'),
        isActive: true,
      }),
    );

    return spec;
  }

  private parseDocument(raw: string, isJson: boolean) {
    try {
      return isJson ? JSON.parse(raw) : YAML.parse(raw);
    } catch {
      throw new BadRequestException('Spec file contains invalid JSON/YAML');
    }
  }

  private specName(document: Record<string, unknown>, fallback: string) {
    const info = typeof document.info === 'object' && document.info !== null ? document.info as Record<string, unknown> : {};
    return typeof info.title === 'string' ? info.title : fallback;
  }

  private specVersion(document: Record<string, unknown>) {
    const info = typeof document.info === 'object' && document.info !== null ? document.info as Record<string, unknown> : {};
    return typeof info.version === 'string' ? info.version : '1.0.0';
  }
}
