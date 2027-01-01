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
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { CommunityService } from './community.service';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { ToggleReactionDto } from './dto/toggle-reaction.dto';
import {
  CreateCommunityReportDto,
  ResolveCommunityReportDto,
} from './dto/community-report.dto';
import type { ReportStatus } from './entities/community-report.entity';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserRole } from '../users/entities/user.entity';

@ApiTags('Academic Community')
@Controller(['community', 'api/community', 'api/v1/community'])
export class CommunityController {
  constructor(private readonly communityService: CommunityService) {}

  @Get('feed')
  @ApiOperation({ summary: 'Retrieve academic community feed with primitive filters' })
  @ApiResponse({ status: 200, description: 'Feed retrieved successfully.' })
  async getFeed(
    @Query('type') type?: string,
    @Query('tag') tag?: string,
    @Query('limit') limit?: number,
  ) {
    return this.communityService.getFeed({ type, tag, limit: limit ? Number(limit) : 20 });
  }

  @Get('posts/:id')
  @ApiOperation({ summary: 'Retrieve detailed post with comments and reactions' })
  async getPost(@Param('id', ParseUUIDPipe) id: string) {
    return this.communityService.getPostById(id);
  }

  @Post('posts')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Publish new verified academic post' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async createPost(@Body() dto: CreatePostDto, @CurrentUser() user: AuthenticatedUser) {
    return this.communityService.createPost(user.id, dto);
  }

  @Post('posts/:id/comments')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add a peer discussion comment to a post' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async addComment(
    @Param('id', ParseUUIDPipe) postId: string,
    @Body() dto: CreateCommentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.communityService.addComment(postId, user.id, dto);
  }

  @Post('posts/:id/react')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Toggle post endorsement, bookmark, or cite reaction' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async toggleReaction(
    @Param('id', ParseUUIDPipe) postId: string,
    @Body() dto: ToggleReactionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.communityService.toggleReaction(postId, user.id, dto.type || 'like');
  }

  @Put('posts/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update an existing academic post (Author only)' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async updatePost(
    @Param('id', ParseUUIDPipe) postId: string,
    @Body() dto: UpdatePostDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.communityService.updatePost(postId, user.id, dto);
  }

  @Delete('posts/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete an academic post (Author only)' })
  async deletePost(
    @Param('id', ParseUUIDPipe) postId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.communityService.deletePost(postId, user.id);
  }

  @Delete('posts/:id/comments/:commentId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a comment on an academic post' })
  async deleteComment(
    @Param('id', ParseUUIDPipe) postId: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.communityService.deleteComment(postId, commentId, user.id);
  }

  @Post('posts/:id/reports')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Report an academic post for moderation review' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async createReport(
    @Param('id', ParseUUIDPipe) postId: string,
    @Body() dto: CreateCommunityReportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.communityService.createReport(postId, user.id, dto);
  }

  @Get('reports')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.COMPLIANCE_OFFICER,
    UserRole.RD_DIRECTOR,
    UserRole.UNIVERSITY_LEADERSHIP,
  )
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List community moderation reports (Moderator only)' })
  async listReports(@Query('status') status?: ReportStatus) {
    return this.communityService.listReports(status);
  }

  @Patch('reports/:id/resolve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.COMPLIANCE_OFFICER,
    UserRole.RD_DIRECTOR,
    UserRole.UNIVERSITY_LEADERSHIP,
  )
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Resolve a community moderation report (Moderator only)' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  async resolveReport(
    @Param('id', ParseUUIDPipe) reportId: string,
    @Body() dto: ResolveCommunityReportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.communityService.resolveReport(reportId, user.id, dto);
  }
}
