import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  //Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { DocumentService } from './document.service';
import { UploadDocumentDto } from './dto/upload-document.dto';

@Controller('document')
export class DocumentController {
  constructor(private readonly documentService: DocumentService) {}

  @Post('upload')
  @HttpCode(HttpStatus.CREATED)
  async uploadDocument(@Body() uploadDto: UploadDocumentDto) {
    return this.documentService.processPDFFromUrl(
      uploadDto.url,
      uploadDto.documentName,
      uploadDto.chunkSize,
      uploadDto.chunkOverlap,
    );
  }

  @Get('list')
  async listDocuments() {
    return this.documentService.listDocuments();
  }

  @Get(':documentId/chunks')
  async getDocumentChunks(@Param('documentId') documentId: string) {
    return this.documentService.getDocumentChunks(documentId);
  }

  @Delete(':documentId')
  @HttpCode(HttpStatus.OK)
  async deleteDocument(@Param('documentId') documentId: string) {
    return this.documentService.deleteDocument(documentId);
  }
}
