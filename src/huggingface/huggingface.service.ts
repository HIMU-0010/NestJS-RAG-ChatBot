import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import Groq from 'groq-sdk';

@Injectable()
export class HuggingfaceService {
  private readonly logger = new Logger(HuggingfaceService.name);
  private readonly axiosInstance: AxiosInstance;
  private readonly apiKey: string;
  private readonly embeddingModel: string;
  private readonly groqClient: Groq;
  private readonly groqApiKey: string;
  private readonly groqModel: string;

  constructor(private configService: ConfigService) {
    this.apiKey = this.getRequiredEnv('HUGGINGFACE_API_KEY');
    this.embeddingModel = this.getRequiredEnv('EMBEDDING_MODEL');
    this.groqApiKey = this.getRequiredEnv('GROQ_API_KEY');
    this.groqModel =
      this.configService.get<string>('GROQ_MODEL') || 'llama-3.1-8b-instant';
    this.groqClient = new Groq({
      apiKey: this.groqApiKey,
    });

    this.logger.log(`Initialized with Groq model: ${this.groqModel}`);

    // Create axios instance with default config
    this.axiosInstance = axios.create({
      baseURL: 'https://api-inference.huggingface.co/models',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 60000,
    });

    this.logger.log(`Initialized with embedding model: ${this.embeddingModel}`);
  }

  private getRequiredEnv(key: string): string {
    const value = this.configService.get<string>(key);
    if (!value) {
      throw new Error(`Missing environment variable: ${key}`);
    }
    return value;
  }

  /**
   * Utility function to add delay
   * @param ms - Milliseconds to delay
   */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Generate embeddings for a given text using Hugging Face API
   * @param text - Input text to embed
   * @returns Array of numbers (embedding vector)
   */
  async generateEmbedding(text: string): Promise<number[]> {
    try {
      this.logger.debug(
        `Generating embedding for text: ${text.substring(0, 50)}...`,
      );

      const response = await this.axiosInstance.post<number[][] | number[]>(
        `/${this.embeddingModel}`,
        {
          inputs: text,
          options: { wait_for_model: true },
        },
      );

      // Normalize the embedding shape
      const data = response.data;
      let embedding: number[];

      if (Array.isArray(data[0])) {
        // Model returned [[vector]]
        embedding = data[0];
      } else if (Array.isArray(data)) {
        // Model returned [vector]
        embedding = data as number[];
      } else {
        throw new Error('Unexpected response format from Hugging Face API');
      }

      this.logger.debug(
        `Generated embedding with dimension: ${embedding.length}`,
      );
      return embedding;
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        this.logger.error(
          'Error generating embedding:',
          JSON.stringify(err.response?.data) || err.message,
        );

        if (err.response?.status === 503) {
          throw new HttpException(
            'Embedding model is loading. Please try again in 20-30 seconds.',
            HttpStatus.SERVICE_UNAVAILABLE,
          );
        }
      } else if (err instanceof Error) {
        this.logger.error('Error generating embedding:', err.message);
      }

      throw new HttpException(
        'Failed to generate embedding',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Generate embeddings for multiple texts in batch
   * @param texts - Array of texts to embed
   * @returns Array of embedding vectors
   */
  async generateEmbeddings(texts: string[]): Promise<number[][]> {
    try {
      this.logger.debug(`Generating embeddings for ${texts.length} texts`);

      const embeddings: number[][] = [];
      const batchSize = 5; // Reduced for stability

      for (let i = 0; i < texts.length; i += batchSize) {
        const batch = texts.slice(i, i + batchSize);

        // Process each text in batch with error handling
        for (const text of batch) {
          try {
            const embedding = await this.generateEmbedding(text);
            embeddings.push(embedding);

            // Small delay to avoid rate limiting
            await this.delay(500);
          } catch (error) {
            this.logger.warn(
              `Failed to generate embedding for text: ${text.substring(0, 30)}... ${error}`,
            );
            // Push zero vector as fallback (384 dimensions for BAAI/bge-small-en-v1.5)
            embeddings.push(new Array(384).fill(0) as number[]);
          }
        }

        this.logger.debug(
          `Processed batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(texts.length / batchSize)}`,
        );
      }

      return embeddings;
    } catch (error: unknown) {
      if (axios.isAxiosError(error)) {
        this.logger.error(
          'Error generating batch embeddings:',
          error.response?.data || error.message,
        );
      } else if (error instanceof Error) {
        this.logger.error('Error generating batch embeddings:', error.message);
      } else {
        this.logger.error('Error generating batch embeddings: Unknown error');
      }
      throw error;
    }
  }

  /**
   * Generate text using Groq LLM with given prompt and context
   * @param prompt - User question
   * @param context - Retrieved relevant context from PDF
   * @returns Generated answer
   */
  async generateAnswer(prompt: string, context: string): Promise<string> {
    try {
      this.logger.debug('Generating answer with Groq LLM');

      const completion = await this.groqClient.chat.completions.create({
        model: this.groqModel,
        messages: [
          {
            role: 'system',
            content:
              'You are a helpful AI assistant. Answer the user\'s question based only on the provided context. If the answer cannot be found in the context, clearly state "I cannot find the answer in the provided context." Be concise and accurate.',
          },
          {
            role: 'user',
            content: `Context:\n${context}\n\nQuestion: ${prompt}\n\nAnswer:`,
          },
        ],
        temperature: 0.7,
        max_tokens: 1024,
        top_p: 0.95,
        stream: false,
      });

      const generatedText = completion.choices[0]?.message?.content || '';

      if (!generatedText) {
        throw new Error('Empty response from Groq API');
      }

      this.logger.debug('Successfully generated answer with Groq');
      return generatedText.trim();
    } catch (error: unknown) {
      if (error instanceof Error) {
        this.logger.error('Error generating answer with Groq:', error.message);

        // Check for specific Groq errors
        if (error.message.includes('rate_limit')) {
          throw new HttpException(
            'Rate limit exceeded. Please try again in a moment.',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }

        if (error.message.includes('invalid_api_key')) {
          throw new HttpException(
            'Invalid Groq API key',
            HttpStatus.UNAUTHORIZED,
          );
        }
      }

      throw new HttpException(
        'Failed to generate answer',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Test Hugging Face API connection
   * @returns boolean indicating if connection is successful
   */
  async testConnection(): Promise<boolean> {
    try {
      await this.generateEmbedding('test');
      this.logger.log('Hugging Face API connection successful');
      return true;
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        this.logger.error(
          'Hugging Face API connection failed:',
          err.response?.data || err.message,
        );
      } else if (err instanceof Error) {
        this.logger.error('Hugging Face API connection failed:', err.message);
      } else {
        this.logger.error('Hugging Face API connection failed: Unknown error');
      }
      return false;
    }
  }

  /**
   * Test Groq API connection (LLM)
   * @returns boolean indicating if connection is successful
   */
  async testGroqConnection(): Promise<boolean> {
    try {
      const completion = await this.groqClient.chat.completions.create({
        model: this.groqModel,
        messages: [
          {
            role: 'user',
            content: 'Say "Hello" if you can hear me.',
          },
        ],
        max_tokens: 10,
      });

      const response = completion.choices[0]?.message?.content;
      this.logger.log('Groq API connection successful');
      return !!response;
    } catch (err: unknown) {
      if (err instanceof Error) {
        this.logger.error('Groq API connection failed:', err.message);
      }
      return false;
    }
  }

  /**
   * Test both embedding and LLM connections
   * @returns Object with connection status for both services
   */
  async testBothConnections(): Promise<{ embedding: boolean; llm: boolean }> {
    const embeddingTest = await this.testConnection();
    const groqTest = await this.testGroqConnection();

    return {
      embedding: embeddingTest,
      llm: groqTest,
    };
  }
}
