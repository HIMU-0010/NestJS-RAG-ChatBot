import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentController } from './document.controller';
import { DocumentService } from './document.service';
import { DocumentChunk } from './entities/document-chunk.entity';
import { HuggingfaceModule } from '../huggingface/huggingface.module';

@Module({
  imports: [TypeOrmModule.forFeature([DocumentChunk]), HuggingfaceModule],
  controllers: [DocumentController],
  providers: [DocumentService],
  exports: [DocumentService],
})
export class DocumentModule {}
