import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QaController } from './qa.controller';
import { QaService } from './qa.service';
import { QaHistory } from './entities/qa-history.entity';
import { DocumentChunk } from '../document/entities/document-chunk.entity';
import { HuggingfaceModule } from '../huggingface/huggingface.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([QaHistory, DocumentChunk]),
    HuggingfaceModule,
  ],
  controllers: [QaController],
  providers: [QaService],
  exports: [QaService],
})
export class QaModule {}
