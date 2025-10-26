import { Controller, Get, Query, Post, Body } from '@nestjs/common';
import { HuggingfaceService } from '../huggingface/huggingface.service';

@Controller('test')
export class TestController {
  constructor(private readonly huggingfaceService: HuggingfaceService) {}

  @Get('embedding')
  async testEmbedding(@Query('text') text: string) {
    if (!text) {
      return { error: 'Please provide text query parameter' };
    }

    const embedding = await this.huggingfaceService.generateEmbedding(text);
    return {
      text,
      embeddingDimension: embedding.length,
      embeddingPreview: embedding.slice(0, 5), // Show first 5 values
    };
  }

  @Post('generate')
  async testGeneration(@Body() body: { question: string; context: string }) {
    const { question, context } = body;
    if (!question || !context) {
      return { error: 'Please provide both question and context' };
    }

    const answer = await this.huggingfaceService.generateAnswer(
      question,
      context,
    );
    return {
      question,
      context,
      answer,
    };
  }

  @Get('connection')
  async testConnection() {
    const status = await this.huggingfaceService.testBothConnections();

    return {
      embedding: {
        connected: status.embedding,
        provider: 'Hugging Face',
        model: 'BAAI/bge-small-en-v1.5',
      },
      llm: {
        connected: status.llm,
        provider: 'Groq',
        model: 'llama-3.1-8b-instant',
      },
      allConnected: status.embedding && status.llm,
      timestamp: new Date().toISOString(),
    };
  }
}
