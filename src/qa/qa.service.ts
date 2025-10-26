import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { QaHistory } from './entities/qa-history.entity';
import { DocumentChunk } from '../document/entities/document-chunk.entity';
import { HuggingfaceService } from '../huggingface/huggingface.service';
import { findTopKSimilar } from '../common/utils/cosine-similarity.util';

@Injectable()
export class QaService {
  private readonly logger = new Logger(QaService.name);
  private readonly defaultTopK: number;

  constructor(
    @InjectRepository(QaHistory)
    private qaHistoryRepository: Repository<QaHistory>,
    @InjectRepository(DocumentChunk)
    private documentChunkRepository: Repository<DocumentChunk>,
    private huggingfaceService: HuggingfaceService,
    private configService: ConfigService,
  ) {
    this.defaultTopK = this.configService.get<number>('TOP_K_CHUNKS') || 3;
  }

  /**
   * Answer a question using RAG pipeline
   * @param question - User's question
   * @param documentId - Optional: filter by specific document
   * @param topK - Number of chunks to retrieve
   * @returns Answer with metadata
   */
  async askQuestion(
    question: string,
    documentId?: string,
    topK?: number,
  ): Promise<{
    question: string;
    answer: string;
    context: string;
    retrievedChunks: Array<{
      chunkId: string;
      content: string;
      similarity: number;
      documentName: string;
    }>;
    responseTimeMs: number;
  }> {
    const startTime = Date.now();

    try {
      this.logger.log(`Processing question: ${question.substring(0, 50)}...`);

      // Step 1: Validate that we have documents
      const totalChunks = await this.documentChunkRepository.count(
        documentId ? { where: { documentId } } : undefined,
      );

      if (totalChunks === 0) {
        throw new HttpException(
          documentId
            ? `No chunks found for document: ${documentId}`
            : 'No documents have been uploaded yet. Please upload a PDF first.',
          HttpStatus.BAD_REQUEST,
        );
      }

      this.logger.debug(`Found ${totalChunks} total chunks`);

      // Step 2: Generate embedding for the question
      this.logger.debug('Generating question embedding...');
      const questionEmbedding =
        await this.huggingfaceService.generateEmbedding(question);

      // Step 3: Retrieve all chunks (with optional document filter)
      this.logger.debug('Retrieving document chunks...');
      const chunks = await this.documentChunkRepository.find(
        documentId ? { where: { documentId } } : undefined,
      );

      // Step 4: Find top K most similar chunks
      const k = topK || this.defaultTopK;
      this.logger.debug(`Finding top ${k} similar chunks...`);
      const topChunks = findTopKSimilar(questionEmbedding, chunks, k);

      if (topChunks.length === 0) {
        throw new HttpException(
          'No relevant context found for your question',
          HttpStatus.NOT_FOUND,
        );
      }

      this.logger.debug(
        `Top chunk similarities: ${topChunks.map((c) => c.similarity.toFixed(3)).join(', ')}`,
      );

      // Step 5: Build context from retrieved chunks
      const context = topChunks.map((chunk) => chunk.content).join('\n\n');

      this.logger.debug(`Context length: ${context.length} characters`);

      // Step 6: Generate answer using LLM
      this.logger.log('Generating answer with LLM...');
      const answer = await this.huggingfaceService.generateAnswer(
        question,
        context,
      );

      const responseTimeMs = Date.now() - startTime;
      this.logger.log(`Answer generated in ${responseTimeMs}ms`);

      // Step 7: Format retrieved chunks for response
      const retrievedChunks = topChunks.map((chunk) => ({
        chunkId: chunk.id,
        content: chunk.content.substring(0, 200) + '...',
        similarity: Math.round(chunk.similarity * 1000) / 1000,
        documentName: chunk.documentName,
      }));

      // Step 8: Save to history
      const historyEntry = new QaHistory();
      historyEntry.question = question;
      historyEntry.answer = answer;
      historyEntry.context = context;
      historyEntry.retrievedChunks = retrievedChunks;
      historyEntry.documentId = documentId ?? '';
      historyEntry.responseTimeMs = responseTimeMs;

      await this.qaHistoryRepository.save(historyEntry);

      return {
        question,
        answer,
        context: context.substring(0, 500) + '...', // Truncate for response
        retrievedChunks,
        responseTimeMs,
      };
    } catch (error) {
      this.logger.error('Error in askQuestion:', error);

      if (error instanceof HttpException) {
        throw error;
      }

      throw new HttpException(
        `Failed to answer question: ${error instanceof Error ? error.message : 'Unknown error'}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get Q&A history
   * @param limit - Number of records to return
   * @param documentId - Optional: filter by document
   * @returns Array of Q&A history
   */
  async getHistory(
    limit: number = 20,
    documentId?: string,
  ): Promise<QaHistory[]> {
    const query = this.qaHistoryRepository
      .createQueryBuilder('qa')
      .orderBy('qa.createdAt', 'DESC')
      .take(limit);

    if (documentId) {
      query.where('qa.documentId = :documentId', { documentId });
    }

    return query.getMany();
  }

  /**
   * Get a specific Q&A by ID
   * @param id - Q&A history ID
   * @returns Q&A record
   */
  async getById(id: string): Promise<QaHistory> {
    const qa = await this.qaHistoryRepository.findOne({ where: { id } });

    if (!qa) {
      throw new HttpException('Q&A not found', HttpStatus.NOT_FOUND);
    }

    return qa;
  }

  /**
   * Delete Q&A history
   * @param id - Q&A history ID
   * @returns Deletion result
   */
  async deleteHistory(id: string): Promise<{ deleted: boolean }> {
    const result = await this.qaHistoryRepository.delete(id);

    return {
      deleted: (result.affected ?? 0) > 0,
    };
  }

  /**
   * Get statistics
   * @returns Statistics about Q&A usage
   */
  async getStatistics(): Promise<{
    totalQuestions: number;
    avgResponseTime: number;
    totalDocuments: number;
    recentQuestions: number;
  }> {
    const [totalQuestions, avgResponseTime, totalDocuments] = await Promise.all(
      [
        this.qaHistoryRepository.count(),
        this.qaHistoryRepository
          .createQueryBuilder('qa')
          .select('AVG(qa.responseTimeMs)', 'avg')
          .getRawOne<{ avg: string }>()
          .then((result) => Math.round(parseFloat(result?.avg ?? '0'))),
        this.documentChunkRepository
          .createQueryBuilder('chunk')
          .select('COUNT(DISTINCT chunk.documentId)', 'count')
          .getRawOne<{ count: string }>()
          .then((result) => parseInt(result?.count ?? '0', 10)),
      ],
    );

    // Questions in last 24 hours
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const recentQuestions = await this.qaHistoryRepository
      .createQueryBuilder('qa')
      .where('qa.createdAt > :yesterday', { yesterday })
      .getCount();

    return {
      totalQuestions,
      avgResponseTime,
      totalDocuments,
      recentQuestions,
    };
  }
}
