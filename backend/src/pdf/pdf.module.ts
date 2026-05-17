import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { PdfController } from './pdf.controller';
import { PdfService } from './pdf.service';
import { ChunkerService } from './chunker.service';
import { AuthModule } from '../auth/auth.module';
import { EmbeddingModule } from '../embedding/embedding.module';

@Module({
  imports: [
    AuthModule,
    EmbeddingModule,
    MulterModule.register({
      limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
    }),
  ],
  controllers: [PdfController],
  providers: [PdfService, ChunkerService],
  exports: [PdfService],
})
export class PdfModule {}
