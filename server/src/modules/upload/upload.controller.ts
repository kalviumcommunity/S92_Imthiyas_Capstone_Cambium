import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  UseInterceptors,
  UploadedFile,
  UploadedFiles,
  Res,
  HttpCode,
  HttpStatus,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiConsumes,
  ApiBody,
  ApiParam,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { DataClassification, UploadService, UploadedArtifactMetadata, MAX_FILE_SIZE_BYTES } from './upload.service';
import { PdfOcrService } from './ocr/pdf-ocr.service';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserRole } from '../users/entities/user.entity';

@ApiTags('Research Artifacts & File Uploads')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller(['api/upload', 'api/v1/upload'])
export class UploadController {
  constructor(
    private readonly uploadService: UploadService,
    private readonly ocrService: PdfOcrService,
  ) {}

  private isAdmin(user: AuthenticatedUser): boolean {
    return user.role === UserRole.SUPER_ADMIN;
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
    }),
  )
  @ApiOperation({
    summary: 'Upload a single research artifact (PDF, DOCX, CSV, XLSX, BibTeX, LaTeX)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'File validated, hashed with SHA-256, and persisted under caller ownership',
  })
  async uploadSingle(
    @UploadedFile() file: any,
    @CurrentUser() user: AuthenticatedUser,
    @Body('dataClassification') dataClassification?: string,
    @Body('workspaceId') workspaceId?: string,
    @Body('aiProcessingAllowed') aiProcessingAllowed?: string,
  ): Promise<{ success: boolean; data: UploadedArtifactMetadata }> {
    if (!file) {
      throw new BadRequestException('Form field "file" is required');
    }

    const allowedClasses = new Set<DataClassification>([
      'PUBLIC',
      'INTERNAL',
      'CONFIDENTIAL',
      'RESTRICTED',
    ]);
    const normalizedClass: DataClassification = allowedClasses.has(
      (dataClassification || '').toUpperCase() as DataClassification,
    )
      ? ((dataClassification || '').toUpperCase() as DataClassification)
      : 'CONFIDENTIAL';

    const saved = await this.uploadService.saveArtifact(file, user.id, {
      dataClassification: normalizedClass,
      workspaceId: workspaceId?.trim() || undefined,
      aiProcessingAllowed: aiProcessingAllowed === 'true',
    });
    return {
      success: true,
      data: {
        ...saved,
        filePath: undefined as any, // Sanitize response
      },
    };
  }

  @Post('batch')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 10 },
    }),
  )
  @ApiOperation({ summary: 'Batch upload up to 10 research artifacts simultaneously' })
  @ApiConsumes('multipart/form-data')
  async uploadBatch(
    @UploadedFiles() files: any[],
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ success: boolean; count: number; data: UploadedArtifactMetadata[] }> {
    if (!files || files.length === 0) {
      throw new BadRequestException('At least one file must be provided in field "files"');
    }

    const savedList: UploadedArtifactMetadata[] = [];
    for (const f of files) {
      const saved = await this.uploadService.saveArtifact(f, user.id);
      savedList.push({
        ...saved,
        filePath: undefined as any,
      });
    }

    return {
      success: true,
      count: savedList.length,
      data: savedList,
    };
  }

  @Get()
  @ApiOperation({ summary: 'List caller-owned or workspace-shared research artifact records and hashes' })
  @ApiResponse({ status: 200, description: 'List of accessible artifact metadata' })
  async listArtifacts(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ success: boolean; count: number; data: UploadedArtifactMetadata[] }> {
    const list = await this.uploadService.listArtifactsAsync(
      user.id,
      this.isAdmin(user),
      user.organizationId,
    );
    return {
      success: true,
      count: list.length,
      data: list,
    };
  }

  @Get('storage-status')
  @ApiOperation({ summary: 'Report upload storage backend durability metadata (SuperAdmin only)' })
  getStorageStatus(@CurrentUser() user: AuthenticatedUser) {
    if (!this.isAdmin(user)) {
      throw new ForbiddenException('Only SuperAdmin may inspect storage backend status.');
    }
    return {
      success: true,
      data: this.uploadService.getStorageStatus(),
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Download or stream an accessible research artifact by ID' })
  @ApiParam({ name: 'id', description: 'Artifact UUID' })
  async downloadArtifact(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ): Promise<void> {
    const meta = await this.uploadService.getArtifactMetadataAsync(
      id,
      user.id,
      this.isAdmin(user),
      user.organizationId,
    );

    let stream: NodeJS.ReadableStream;
    try {
      stream = await this.uploadService.getArtifactStream(meta);
    } catch {
      throw new NotFoundException('Stored artifact file is no longer available in storage');
    }

    res.setHeader('Content-Type', meta.mimeType);
    res.setHeader('Content-Length', meta.sizeBytes);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${meta.sanitizedName}"; filename*=UTF-8''${encodeURIComponent(meta.sanitizedName)}`,
    );
    res.setHeader('X-Artifact-SHA256', meta.sha256Hash);

    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
          success: false,
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
          message: 'Failed to stream artifact',
          timestamp: new Date().toISOString(),
        });
      } else {
        res.end();
      }
    });
    stream.pipe(res);
  }

  @Post(':id/ocr')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Extract multi-column text and tables from owned artifact via worker thread' })
  @ApiParam({ name: 'id', description: 'Artifact UUID' })
  async extractTablesFromArtifact(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const meta = await this.uploadService.getArtifactMetadataAsync(
      id,
      user.id,
      this.isAdmin(user),
      user.organizationId,
    );
    let buffer: Buffer;

    try {
      buffer = await this.uploadService.getArtifactBuffer(meta);
    } catch {
      throw new NotFoundException('Stored artifact file could not be read from storage');
    }

    const extraction = await this.ocrService.extractPdfTablesAndText(buffer);
    return {
      success: true,
      artifactId: id,
      sanitizedName: meta.sanitizedName,
      extraction,
    };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an owned uploaded research artifact from disk' })
  @ApiParam({ name: 'id', description: 'Artifact UUID' })
  async deleteArtifact(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ success: boolean; id: string }> {
    return this.uploadService.deleteArtifact(id, user.id, this.isAdmin(user));
  }
}
