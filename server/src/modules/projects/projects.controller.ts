import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UsePipes,
  ValidationPipe,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ProjectsService } from './projects.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import {
  UpdateMemberRoleDto,
  LinkDoiDto,
  CreateWorkspaceDocumentDto,
  UpdateWorkspaceDocumentDto,
  TransferOwnershipDto,
} from './dto/projects-actions.dto';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Idempotent } from '../../common/decorators/idempotent.decorator';

@ApiTags('Collaborative Project Workspaces')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller(['projects', 'api/projects', 'api/v1/projects'])
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get()
  @ApiOperation({ summary: 'List authenticated scholar projects and pending invitations' })
  async getUserProjects(@CurrentUser() user: AuthenticatedUser) {
    return this.projectsService.getUserProjects(user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Retrieve project repository details with CRediT roster and activity' })
  async getProjectDetails(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.getProjectDetails(id, user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Initialize new collaborative research project workspace' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async createProject(@Body() dto: CreateProjectDto, @CurrentUser() user: AuthenticatedUser) {
    return this.projectsService.createProject(user.id, dto);
  }

  @Post(':id/members')
  @ApiOperation({ summary: 'Invite collaborator with CRediT authorship role' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async inviteMember(
    @Param('id', ParseUUIDPipe) projectId: string,
    @Body() dto: InviteMemberDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.inviteMember(projectId, user.id, dto);
  }

  @Post(':id/invitations/accept')
  @ApiOperation({ summary: 'Accept pending workspace collaboration invitation' })
  async acceptInvitation(
    @Param('id', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.respondToInvitation(projectId, user.id, true);
  }

  @Post(':id/invitations/decline')
  @ApiOperation({ summary: 'Decline pending workspace collaboration invitation' })
  async declineInvitation(
    @Param('id', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.respondToInvitation(projectId, user.id, false);
  }

  @Patch(':id/members/:memberId/role')
  @ApiOperation({ summary: 'Update collaborator CRediT role (Workspace Owner or Lead PI only)' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async updateMemberRole(
    @Param('id', ParseUUIDPipe) projectId: string,
    @Param('memberId', ParseUUIDPipe) memberUserId: string,
    @Body() dto: UpdateMemberRoleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.updateMemberRole(projectId, user.id, memberUserId, dto.creditRole);
  }

  @Get(':id/activity')
  @ApiOperation({ summary: 'Retrieve paginated activity timeline for workspace' })
  async getProjectActivity(
    @Param('id', ParseUUIDPipe) projectId: string,
    @Query('limit') limit: string | undefined,
    @Query('offset') offset: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.getProjectActivity(projectId, user.id, {
      limit: limit ? Number(limit) : 50,
      offset: offset ? Number(offset) : 0,
    });
  }

  @Post(':id/link-doi')
  @ApiOperation({ summary: 'Link OpenAlex / PubMed DOI to project literature vault' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async linkDoi(
    @Param('id', ParseUUIDPipe) projectId: string,
    @Body() dto: LinkDoiDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.linkDoi(projectId, user.id, dto.doi);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update research workspace metadata with optimistic concurrency control' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async updateProject(
    @Param('id', ParseUUIDPipe) projectId: string,
    @Body() dto: UpdateProjectDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.updateProject(projectId, user.id, dto);
  }

  @Get(':id/comments')
  @ApiOperation({ summary: 'List threaded comments and methodology critiques for workspace' })
  async getProjectComments(
    @Param('id', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.getProjectComments(projectId, user.id);
  }

  @Post(':id/comments')
  @ApiOperation({ summary: 'Add section comment or peer review critique to workspace' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async addComment(
    @Param('id', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateCommentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.addComment(projectId, user.id, dto);
  }

  @Put(':id/comments/:commentId/resolve')
  @ApiOperation({ summary: 'Resolve threaded peer review comment' })
  async resolveComment(
    @Param('id', ParseUUIDPipe) projectId: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.resolveComment(projectId, commentId, user.id);
  }

  @Get(':id/documents')
  @ApiOperation({ summary: 'List collaborative documents inside a research workspace' })
  async listDocuments(
    @Param('id', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.listWorkspaceDocuments(projectId, user.id);
  }

  @Post(':id/documents')
  @ApiOperation({ summary: 'Create a versioned collaborative document in workspace' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async createDocument(
    @Param('id', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateWorkspaceDocumentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.createWorkspaceDocument(projectId, user.id, dto);
  }

  @Put(':id/documents/:docId')
  @ApiOperation({ summary: 'Update a workspace document with expectedVersion optimistic concurrency' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async updateDocument(
    @Param('id', ParseUUIDPipe) projectId: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Body() dto: UpdateWorkspaceDocumentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.updateWorkspaceDocument(projectId, docId, user.id, dto);
  }

  @Get(':id/documents/:docId/revisions')
  @ApiOperation({ summary: 'List immutable revision history for a workspace document' })
  async listDocumentRevisions(
    @Param('id', ParseUUIDPipe) projectId: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.getWorkspaceDocumentRevisions(projectId, docId, user.id);
  }

  @Post(':id/transfer-ownership')
  @Idempotent({ required: false, ttlSeconds: 86400 })
  @ApiOperation({ summary: 'Transfer workspace ownership atomically to an accepted collaborator' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async transferOwnership(
    @Param('id', ParseUUIDPipe) projectId: string,
    @Body() dto: TransferOwnershipDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.transferOwnership(projectId, user.id, dto.newOwnerId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete or archive research workspace (Owner only)' })
  async deleteProject(
    @Param('id', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.deleteProject(projectId, user.id);
  }

  @Delete(':id/members/:memberId')
  @ApiOperation({ summary: 'Remove collaborator from workspace roster' })
  async removeMember(
    @Param('id', ParseUUIDPipe) projectId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.removeMember(projectId, user.id, memberId);
  }
}
