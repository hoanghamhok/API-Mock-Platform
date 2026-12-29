import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-request.interface';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AcceptInviteDto } from './dto/accept-invite.dto';
import { CreateProjectDto } from './dto/create-project.dto';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto';
import { WorkspacesService } from './workspaces.service';

@ApiTags('workspaces')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspacesService: WorkspacesService) {}

  @Post()
  @ApiOkResponse({ description: 'Workspace created' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateWorkspaceDto) {
    return this.workspacesService.create(user.sub, dto);
  }

  @Get()
  @ApiOkResponse({ description: 'Current user workspaces' })
  findAll(@CurrentUser() user: AuthenticatedUser) {
    return this.workspacesService.findAll(user.sub);
  }

  @Get('stats')
  @ApiOkResponse({ description: 'Current user workspace stats' })
  stats(@CurrentUser() user: AuthenticatedUser) {
    return this.workspacesService.stats(user.sub);
  }

  @Post('invites/accept')
  @ApiOkResponse({ description: 'Workspace invite accepted' })
  acceptInvite(@CurrentUser() user: AuthenticatedUser, @Body() dto: AcceptInviteDto) {
    return this.workspacesService.acceptInvite(user.sub, dto);
  }

  @Get(':workspaceRef/projects')
  @ApiOkResponse({ description: 'Workspace projects' })
  listProjects(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceRef') workspaceRef: string,
  ) {
    return this.workspacesService.listProjects(user.sub, workspaceRef);
  }

  @Post(':workspaceRef/projects')
  @ApiOkResponse({ description: 'Workspace project created' })
  createProject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceRef') workspaceRef: string,
    @Body() dto: CreateProjectDto,
  ) {
    return this.workspacesService.createProject(user.sub, workspaceRef, dto);
  }

  @Get(':workspaceId')
  @ApiOkResponse({ description: 'Workspace detail' })
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('workspaceId') workspaceId: string) {
    return this.workspacesService.findOne(user.sub, workspaceId);
  }

  @Patch(':workspaceId')
  @ApiOkResponse({ description: 'Workspace updated' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Body() dto: UpdateWorkspaceDto,
  ) {
    return this.workspacesService.update(user.sub, workspaceId, dto);
  }

  @Delete(':workspaceId')
  @ApiOkResponse({ description: 'Workspace deleted' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('workspaceId') workspaceId: string) {
    return this.workspacesService.remove(user.sub, workspaceId);
  }

  @Get(':workspaceId/members')
  @ApiOkResponse({ description: 'Workspace members' })
  listMembers(@CurrentUser() user: AuthenticatedUser, @Param('workspaceId') workspaceId: string) {
    return this.workspacesService.listMembers(user.sub, workspaceId);
  }

  @Patch(':workspaceId/members/:memberId')
  @ApiOkResponse({ description: 'Workspace member role updated' })
  updateMemberRole(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.workspacesService.updateMemberRole(user.sub, workspaceId, memberId, dto);
  }

  @Delete(':workspaceId/members/:memberId')
  @ApiOkResponse({ description: 'Workspace member removed' })
  removeMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ) {
    return this.workspacesService.removeMember(user.sub, workspaceId, memberId);
  }

  @Post(':workspaceId/invites')
  @ApiOkResponse({ description: 'Workspace invite created' })
  createInvite(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Body() dto: InviteMemberDto,
  ) {
    return this.workspacesService.createInvite(user.sub, workspaceId, dto);
  }

  @Get(':workspaceId/invites')
  @ApiOkResponse({ description: 'Workspace invites' })
  listInvites(@CurrentUser() user: AuthenticatedUser, @Param('workspaceId') workspaceId: string) {
    return this.workspacesService.listInvites(user.sub, workspaceId);
  }

  @Delete(':workspaceId/invites/:inviteId')
  @ApiOkResponse({ description: 'Workspace invite revoked' })
  revokeInvite(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Param('inviteId', ParseUUIDPipe) inviteId: string,
  ) {
    return this.workspacesService.revokeInvite(user.sub, workspaceId, inviteId);
  }
}
