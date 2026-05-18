import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type Provider = 'openai' | 'gemini';

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);
  private provider: Provider;
  private openaiKey?: string;
  private openaiModel?: string;
  private geminiKey?: string;
  private geminiModel?: string;

  constructor(private configService: ConfigService) {
    this.openaiKey = this.configService.get<string>('openai.apiKey');
    this.openaiModel = this.configService.get<string>('openai.embeddingModel');
    this.geminiKey = this.configService.get<string>('gemini.apiKey');
    this.geminiModel = this.configService.get<string>('gemini.embeddingModel');

    if (this.openaiKey) {
      this.provider = 'openai';
    } else if (this.geminiKey) {
      this.provider = 'gemini';
    } else {
      throw new Error(
        'No embedding provider configured: set OPENAI_API_KEY or GEMINI_API_KEY',
      );
    }
    this.logger.log(`Embedding provider: ${this.provider}`);
  }

  async embedText(text: string): Promise<number[]> {
    try {
      return this.provider === 'openai'
        ? await this.openaiEmbed([text]).then((r) => r[0])
        : await this.geminiEmbed([text]).then((r) => r[0]);
    } catch (error: any) {
      this.logger.error(`Embedding failed: ${error.message}`);
      throw error;
    }
  }

  async embedBatch(texts: string[]): Promise<(number[] | null)[]> {
    try {
      return this.provider === 'openai'
        ? await this.openaiEmbed(texts)
        : await this.geminiEmbed(texts);
    } catch (error: any) {
      this.logger.error(`Batch embedding failed: ${error.message}`);
      return texts.map(() => null);
    }
  }

  private async openaiEmbed(texts: string[]): Promise<number[][]> {
    const response = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.openaiKey}`,
      },
      body: JSON.stringify({
        input: texts,
        model: this.openaiModel,
        dimensions: 768,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenAI Embedding API failed: ${response.status} ${errorText}`);
    }

    const result: any = await response.json();
    return result.data.map((d: any) => d.embedding);
  }

  private async geminiEmbed(texts: string[]): Promise<number[][]> {
    // Gemini's batchEmbedContents endpoint — text-embedding-004 is natively 768-dim
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.geminiModel}:batchEmbedContents?key=${this.geminiKey}`;
    const requests = texts.map((text) => ({
      model: `models/${this.geminiModel}`,
      content: { parts: [{ text }] },
      // Force 768-dim output to match our pgvector schema; works on both
      // text-embedding-004 (native 768) and the newer gemini-embedding-001 (default 3072).
      outputDimensionality: 768,
    }));
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Gemini Embedding API failed: ${response.status} ${errorText}`);
    }

    const result: any = await response.json();
    return (result.embeddings || []).map((e: any) => e.values);
  }
}
