import {
  BadRequestException,
  Controller,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import YAML from 'yaml';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-request.interface';
import { SpecFileValidationPipe } from '../../common/pipes/spec-file-validation.pipe';
import { ApiSpecFormat } from '../../database/entities/api-spec.entity';
import { WorkspaceRole } from '../../database/entities/workspace-member.entity';
import { ProjectAccessService } from '../access/project-access.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SpecsService } from './specs.service';

interface UploadedSpecFile {
  originalname: string;
  size: number;
  buffer: Buffer;
}

@ApiTags('specs')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class SpecsController {
  constructor(
    private readonly specs: SpecsService,
    private readonly access: ProjectAccessService,
  ) {}

  @Post('projects/:projectId/spec/upload')
  // Without a storage option multer keeps the file in memory, which is what we want for 1 MB.
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 1024 * 1024 } }))
  async uploadSpec(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @UploadedFile(new SpecFileValidationPipe()) file: UploadedSpecFile,
  ) {
    await this.access.requireRole(user.sub, projectId, WorkspaceRole.MEMBER);
    const isJson = file.originalname.toLowerCase().endsWith('.json');

    return this.specs.activate({
      projectId,
      userId: user.sub,
      document: this.parseDocument(file.buffer.toString('utf8'), isJson),
      format: isJson ? ApiSpecFormat.JSON : ApiSpecFormat.YAML,
      fallbackName: file.originalname,
    });
  }

  private parseDocument(raw: string, isJson: boolean): unknown {
    try {
      return isJson ? JSON.parse(raw) : YAML.parse(raw);
    } catch {
      throw new BadRequestException('Spec file contains invalid JSON/YAML');
    }
  }
}
