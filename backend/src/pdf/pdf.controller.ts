import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  UseGuards,
  Request,
  UseInterceptors,
  UploadedFile,
  Query,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { PdfService } from './pdf.service';
import { AuthGuard } from '../auth/auth.guard';

@Controller('pdf')
@UseGuards(AuthGuard)
export class PdfController {
  constructor(private pdfService: PdfService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Query('company_id') companyId: string,
    @Request() req,
  ) {
    return this.pdfService.uploadAndProcess(file, companyId, req.user.id);
  }

  @Get(':id/status')
  async getStatus(@Param('id') id: string) {
    return this.pdfService.getDocumentStatus(id);
  }

  @Get('company/:companyId')
  async getCompanyDocuments(@Param('companyId') companyId: string) {
    return this.pdfService.getCompanyDocuments(companyId);
  }

  @Delete(':id')
  async deleteDocument(@Param('id') id: string) {
    return this.pdfService.deleteDocument(id);
  }
}
