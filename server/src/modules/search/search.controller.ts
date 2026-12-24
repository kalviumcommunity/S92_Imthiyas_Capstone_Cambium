import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SearchService, SearchEntityType } from './search.service';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

const ALLOWED_TYPES = new Set<SearchEntityType>([
  'opportunities',
  'people',
  'workspaces',
  'documents',
  'messages',
]);

@ApiTags('Unified Permission-Aware Search')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller(['api/search', 'api/v1/search'])
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @ApiOperation({ summary: 'Search opportunities, people, workspaces, documents, and DMs respecting ACLs' })
  @ApiQuery({ name: 'q', required: true })
  @ApiQuery({ name: 'types', required: false, description: 'Comma-separated list: opportunities,people,workspaces,documents,messages' })
  @ApiQuery({ name: 'limit', required: false })
  search(
    @CurrentUser() user: AuthenticatedUser,
    @Query('q') query = '',
    @Query('types') typesRaw?: string,
    @Query('limit') limitRaw?: string,
  ) {
    const types = typesRaw
      ? typesRaw
          .split(',')
          .map((t) => t.trim().toLowerCase() as SearchEntityType)
          .filter((t) => ALLOWED_TYPES.has(t))
      : undefined;
    const parsedLimit = limitRaw ? parseInt(limitRaw, 10) : 8;
    const limit = Number.isFinite(parsedLimit) ? parsedLimit : 8;
    return this.searchService.search(user, query, types, limit);
  }
}
