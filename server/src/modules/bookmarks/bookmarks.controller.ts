import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBearerAuth } from '@nestjs/swagger';
import { BookmarksService } from './bookmarks.service';
import { CreateBookmarkDto, CreateSavedSearchDto } from './dto/bookmark.dto';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@ApiTags('Bookmarks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller(['api/bookmarks', 'api/v1/bookmarks'])
export class BookmarksController {
  constructor(private readonly bookmarksService: BookmarksService) {}

  @Get()
  @ApiOperation({ summary: 'Get bookmarks for authenticated scholar' })
  @ApiResponse({ status: 200, description: 'List of user bookmarks' })
  async getBookmarks(@CurrentUser() user: AuthenticatedUser) {
    return this.bookmarksService.findByUserId(user.id);
  }

  @Get('my/list')
  @ApiOperation({ summary: 'Get bookmarks for current authenticated user' })
  @ApiResponse({ status: 200, description: 'Current user bookmarks' })
  async getMyBookmarks(@CurrentUser() user: AuthenticatedUser) {
    return this.bookmarksService.findByUserId(user.id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new bookmark' })
  @ApiResponse({ status: 201, description: 'Opportunity bookmarked successfully' })
  async createBookmark(
    @Body() dto: CreateBookmarkDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    dto.user = user.id;
    return this.bookmarksService.create(dto);
  }

  @Get('saved-searches')
  @ApiOperation({ summary: 'List caller-owned saved discovery searches' })
  async listSavedSearches(@CurrentUser() user: AuthenticatedUser) {
    return this.bookmarksService.listSavedSearches(user.id);
  }

  @Post('saved-searches')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Save a discovery search query and filter configuration' })
  async createSavedSearch(
    @Body() dto: CreateSavedSearchDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.bookmarksService.createSavedSearch(user.id, dto);
  }

  @Delete('saved-searches/:id')
  @ApiOperation({ summary: 'Delete caller-owned saved discovery search' })
  async deleteSavedSearch(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.bookmarksService.removeSavedSearch(id, user.id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete caller-owned bookmark by ID' })
  @ApiParam({ name: 'id', description: 'Bookmark UUID' })
  @ApiResponse({ status: 200, description: 'Bookmark removed successfully' })
  async deleteBookmark(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.bookmarksService.remove(id, user.id);
  }

  @Delete('opportunity/:opportunityId')
  @ApiOperation({ summary: 'Delete bookmark by opportunity ID for current authenticated user' })
  async deleteBookmarkByOpportunity(
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.bookmarksService.removeByOpportunity(user.id, opportunityId);
  }
}
