import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UploadController } from './upload.controller';
import { UploadService } from './upload.service';
import { PdfOcrService } from './ocr/pdf-ocr.service';
import { UploadArtifact } from './entities/upload-artifact.entity';
import { ProjectMember } from '../projects/entities/project-member.entity';
import { AiModule } from '../ai/ai.module';
import { SharingModule } from '../sharing/sharing.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([UploadArtifact, ProjectMember]),
    forwardRef(() => AiModule),
    SharingModule,
  ],
  controllers: [UploadController],
  providers: [UploadService, PdfOcrService],
  exports: [UploadService, PdfOcrService, TypeOrmModule],
})
export class UploadModule {}
