import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { SharingService, SharePermission, ShareResourceType, ShareScope } from './sharing.service';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

export class CreateShareDto {
  @IsIn(['workspace_document', 'upload_artifact', 'project', 'research_opportunity'])
  resourceType: ShareResourceType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  resourceId: string;

  @IsIn(['PRIVATE', 'USER', 'WORKSPACE', 'INSTITUTION', 'LINK'])
  scope: ShareScope;

  @IsOptional()
  @IsIn(['READ', 'COMMENT', 'EDIT'])
  permission?: SharePermission;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  recipientUserId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  workspaceId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2160)
  expiresInHours?: number;
}

@ApiTags('Secure Resource Sharing & Revocation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller(['api/shares', 'api/v1/shares'])
export class SharingController {
  constructor(private readonly sharingService: SharingService) {}

  @Post()
  @ApiOperation({ summary: 'Create an explicit, revocable resource share or expiring link' })
  createShare(@Body() dto: CreateShareDto, @CurrentUser() user: AuthenticatedUser) {
    return this.sharingService.createShare(user, dto);
  }

  @Get('mine')
  @ApiOperation({ summary: 'List shares created by the authenticated owner' })
  listMine(@CurrentUser() user: AuthenticatedUser) {
    return this.sharingService.listOwnedShares(user.id);
  }

  @Get('shared-with-me')
  @ApiOperation({ summary: 'List active non-revoked resources shared with the caller' })
  listSharedWithMe(@CurrentUser() user: AuthenticatedUser) {
    return this.sharingService.listSharedWithMe(user);
  }

  @Get('link/:token')
  @ApiOperation({ summary: 'Resolve an expiring, non-revoked share link token' })
  resolveLink(@Param('token') token: string) {
    return this.sharingService.resolveShareLink(token);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Revoke a resource share immediately (owner or SuperAdmin only)' })
  revoke(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.sharingService.revokeShare(id, user);
  }
}
