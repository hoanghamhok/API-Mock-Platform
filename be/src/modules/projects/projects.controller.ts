import { Body, Controller, Get, Param, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-request.interface';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { LogFiltersDto } from './dto/log-filters.dto';
import { UpdateProjectSpecDto } from './dto/update-project-spec.dto';
import { ProjectsService } from './projects.service';

@ApiTags('projects')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get(':projectId')
  @ApiOkResponse({ description: 'Project detail' })
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('projectId') projectId: string) {
    return this.projectsService.findOne(user.sub, projectId);
  }

  @Get(':projectId/spec')
  @ApiOkResponse({ description: 'Active project spec' })
  spec(@CurrentUser() user: AuthenticatedUser, @Param('projectId') projectId: string) {
    return this.projectsService.activeSpec(user.sub, projectId);
  }

  @Put(':projectId/spec')
  @ApiOkResponse({ description: 'Project spec updated' })
  updateSpec(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @Body() dto: UpdateProjectSpecDto,
  ) {
    return this.projectsService.updateSpec(user.sub, projectId, dto);
  }

  @Get(':projectId/endpoints')
  @ApiOkResponse({ description: 'Project mock endpoints' })
  endpoints(@CurrentUser() user: AuthenticatedUser, @Param('projectId') projectId: string) {
    return this.projectsService.endpoints(user.sub, projectId);
  }

  @Get(':projectId/test-cases')
  @ApiOkResponse({ description: 'Project AI test cases' })
  testCases(@CurrentUser() user: AuthenticatedUser, @Param('projectId') projectId: string) {
    return this.projectsService.testCasesForProject(user.sub, projectId);
  }

  @Get(':projectId/logs')
  @ApiOkResponse({ description: 'Project request logs' })
  logs(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @Query() filters: LogFiltersDto,
  ) {
    return this.projectsService.logs(user.sub, projectId, filters);
  }

  @Get(':projectId/analytics')
  @ApiOkResponse({ description: 'Project analytics summary' })
  analytics(@CurrentUser() user: AuthenticatedUser, @Param('projectId') projectId: string) {
    return this.projectsService.analytics(user.sub, projectId);
  }
}
