import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);
  private apiKey: string;
  private model: string;

  constructor(private configService: ConfigService) {
    this.apiKey = this.configService.get<string>('openai.apiKey')!;
    this.model = this.configService.get<string>('openai.embeddingModel')!;
  }

  async embedText(text: string): Promise<number[]> {
    try {
      const response = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          input: text,
          model: this.model,
          dimensions: 768, // Match our pgvector schema
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`OpenAI Embedding API failed: ${response.status} ${errorText}`);
      }

      const result: any = await response.json();
      return result.data[0].embedding;
    } catch (error: any) {
      this.logger.error(`Embedding failed: ${error.message}`);
      throw error;
    }
  }

  async embedBatch(texts: string[]): Promise<(number[] | null)[]> {
    try {
      // OpenAI supports batch in single API call
      const response = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          input: texts,
          model: this.model,
          dimensions: 768,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`OpenAI Batch Embedding API failed: ${response.status} ${errorText}`);
      }

      const result: any = await response.json();
      return result.data.map((d: any) => d.embedding);
    } catch (error: any) {
      this.logger.error(`Batch embedding failed: ${error.message}`);
      return texts.map(() => null);
    }
  }
}
