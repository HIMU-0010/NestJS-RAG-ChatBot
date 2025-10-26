import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { DocumentChunk } from './entities/document-chunk.entity';
import { HuggingfaceService } from '../huggingface/huggingface.service';
import {
  extractTextFromPDF,
  downloadPDF,
} from '../common/utils/pdf-extractor.util';
import { chunkText } from '../common/utils/text-chunker.util';
import { randomUUID } from 'crypto';

interface DocumentSummaryRaw {
  documentId: string;
  documentName: string;
  totalChunks: string; // COUNT(*) returns string in some DBs
  createdAt: string; // raw date from DB
}

@Injectable()
export class DocumentService {
  private readonly logger = new Logger(DocumentService.name);
  private readonly defaultChunkSize: number;
  private readonly defaultChunkOverlap: number;

  constructor(
    @InjectRepository(DocumentChunk)
    private documentChunkRepository: Repository<DocumentChunk>,
    private huggingfaceService: HuggingfaceService,
    private configService: ConfigService,
  ) {
    this.defaultChunkSize = this.configService.get<number>('CHUNK_SIZE') || 500;
    this.defaultChunkOverlap =
      this.configService.get<number>('CHUNK_OVERLAP') || 50;
  }

  /**
   * Process and store PDF document
   * @param url - PDF URL
   * @param documentName - Optional document name
   * @param chunkSize - Optional chunk size
   * @param chunkOverlap - Optional chunk overlap
   * @returns Document ID and processing stats
   */
  async processPDFFromUrl(
    url: string,
    documentName?: string,
    chunkSize?: number,
    chunkOverlap?: number,
  ): Promise<{
    documentId: string;
    documentName: string;
    totalChunks: number;
    totalCharacters: number;
  }> {
    try {
      this.logger.log(`Processing PDF from URL: ${url}`);

      // Step 1: Download PDF
      const pdfBuffer = await downloadPDF(url);
      this.logger.debug('PDF downloaded successfully');

      // Step 2: Extract text
      const text = await extractTextFromPDF(pdfBuffer);
      this.logger.debug(`Extracted ${text.length} characters`);

      if (text.length < 10) {
        throw new HttpException(
          'PDF appears to be empty or contains no extractable text',
          HttpStatus.BAD_REQUEST,
        );
      }

      // Step 3: Generate document ID
      const documentId = randomUUID();
      const finalDocumentName =
        documentName || `document-${documentId.substring(0, 8)}`;

      // Step 4: Chunk text
      const chunks = chunkText(
        text,
        chunkSize || this.defaultChunkSize,
        chunkOverlap || this.defaultChunkOverlap,
      );
      this.logger.debug(`Created ${chunks.length} chunks`);

      // Step 5: Generate embeddings for all chunks
      this.logger.log('Generating embeddings...');
      const chunkTexts = chunks.map((chunk) => chunk.content);
      const embeddings =
        await this.huggingfaceService.generateEmbeddings(chunkTexts);

      // Step 6: Save chunks to database
      this.logger.log('Saving chunks to database...');
      const documentChunks = chunks.map((chunk, index) => {
        const chunkEntity = new DocumentChunk();
        chunkEntity.documentId = documentId;
        chunkEntity.documentName = finalDocumentName;
        chunkEntity.content = chunk.content;
        chunkEntity.chunkIndex = chunk.index;
        chunkEntity.embedding = embeddings[index];
        chunkEntity.embeddingDimension = embeddings[index].length;
        chunkEntity.tokenCount = chunk.tokenCount;
        return chunkEntity;
      });

      await this.documentChunkRepository.save(documentChunks);

      this.logger.log(`Successfully processed document: ${documentId}`);

      return {
        documentId,
        documentName: finalDocumentName,
        totalChunks: chunks.length,
        totalCharacters: text.length,
      };
    } catch (error) {
      this.logger.error('Error processing PDF:', error);

      if (error instanceof HttpException) {
        throw error;
      }

      throw new HttpException(
        `Failed to process PDF: ${error instanceof Error ? error.message : 'Unknown error'}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get all document chunks by document ID
   * @param documentId - Document ID
   * @returns Array of chunks
   */
  async getDocumentChunks(documentId: string): Promise<DocumentChunk[]> {
    return this.documentChunkRepository.find({
      where: { documentId },
      order: { chunkIndex: 'ASC' },
    });
  }

  /**
   * Delete document and all its chunks
   * @param documentId - Document ID
   * @returns Deletion result
   */
  async deleteDocument(
    documentId: string,
  ): Promise<{ deleted: boolean; chunksDeleted: number }> {
    const result = await this.documentChunkRepository.delete({ documentId });

    return {
      deleted: (result.affected ?? 0) > 0,
      chunksDeleted: result.affected ?? 0,
    };
  }

  /**
   * Get list of all documents
   * @returns Array of documents with metadata
   */
  async listDocuments(): Promise<
    Array<{
      documentId: string;
      documentName: string;
      totalChunks: number;
      createdAt: Date;
    }>
  > {
    const chunks = await this.documentChunkRepository
      .createQueryBuilder('chunk')
      .select('chunk.documentId', 'documentId')
      .addSelect('chunk.documentName', 'documentName')
      .addSelect('COUNT(*)', 'totalChunks')
      .addSelect('MIN(chunk.createdAt)', 'createdAt')
      .groupBy('chunk.documentId')
      .addGroupBy('chunk.documentName')
      .getRawMany<DocumentSummaryRaw>();

    return chunks.map((chunk) => ({
      documentId: chunk.documentId,
      documentName: chunk.documentName,
      totalChunks: parseInt(chunk.totalChunks, 10),
      createdAt: new Date(chunk.createdAt),
    }));
  }
}
