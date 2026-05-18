import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SupabaseService } from '../common/supabase/supabase.service';
import { EmbeddingService } from '../embedding/embedding.service';

@Injectable()
export class RAGService {
  private readonly logger = new Logger(RAGService.name);
  private readonly embeddingsEnabled: boolean;

  constructor(
    private supabaseService: SupabaseService,
    private embeddingService: EmbeddingService,
    private configService: ConfigService,
  ) {
    this.embeddingsEnabled = this.configService.get<boolean>('embeddings.enabled') !== false;
  }

  async searchSimilarChunks(
    query: string,
    documentId?: string,
    companyId?: string,
    limit: number = 5,
  ) {
    const client = this.supabaseService.getAdminClient();

    if (!this.embeddingsEnabled) {
      this.logger.log('[RAG] embeddings disabled, skipping vector search');
      return this.fallbackSearch(query, documentId, companyId, limit);
    }

    // PRIMARY: Vector (semantic) search
    try {
      const queryEmbedding = await this.embeddingService.embedText(query);
      const { data, error } = await client.rpc('match_document_chunks', {
        query_embedding: queryEmbedding,
        match_count: limit,
        filter_document_id: documentId || null,
        filter_company_id: companyId || null,
      });

      if (!error && data && data.length > 0) {
        this.logger.log(`[RAG] strategy=vector chunks=${data.length}`);
        return data.map((c: any) => ({ ...c, retrieval_strategy: 'vector' }));
      }
      if (error) {
        this.logger.warn(`[RAG] vector errored: ${error.message}, falling back`);
      } else {
        this.logger.warn(`[RAG] vector returned 0 chunks, falling back`);
      }
    } catch (err: any) {
      this.logger.warn(`[RAG] vector failed: ${err.message}, falling back`);
    }

    return this.fallbackSearch(query, documentId, companyId, limit);
  }

  private async fallbackSearch(
    query: string,
    documentId?: string,
    companyId?: string,
    limit: number = 5,
  ) {
    const client = this.supabaseService.getAdminClient();

    // FALLBACK 1: websearch_to_tsquery (AND-like over all terms)
    try {
      const cleaned = query.trim();
      if (cleaned) {
        let queryBuilder = client
          .from('document_chunks')
          .select('id, document_id, chunk_index, content, page_number, metadata')
          .textSearch('content', cleaned, { type: 'websearch' })
          .limit(limit);

        if (documentId) {
          queryBuilder = queryBuilder.eq('document_id', documentId);
        }

        const { data: textData, error: textError } = await queryBuilder;
        if (!textError && textData && textData.length > 0) {
          this.logger.log(`[RAG] strategy=websearch chunks=${textData.length}`);
          return textData.map((c) => ({ ...c, similarity: 0.6, retrieval_strategy: 'websearch' }));
        }
      }
    } catch (err: any) {
      this.logger.warn(`[RAG] websearch failed: ${err.message}`);
    }

    // FALLBACK 2: ILIKE on the longest word (relaxed match)
    try {
      const strongTerm = query
        .split(/\s+/)
        .filter((w) => w.length > 3)
        .sort((a, b) => b.length - a.length)[0];

      if (strongTerm) {
        let queryBuilder = client
          .from('document_chunks')
          .select('id, document_id, chunk_index, content, page_number, metadata')
          .ilike('content', `%${strongTerm}%`)
          .limit(limit);

        if (documentId) {
          queryBuilder = queryBuilder.eq('document_id', documentId);
        }

        const { data: ilikeData, error: ilikeError } = await queryBuilder;
        if (!ilikeError && ilikeData && ilikeData.length > 0) {
          this.logger.log(`[RAG] strategy=ilike term="${strongTerm}" chunks=${ilikeData.length}`);
          return ilikeData.map((c) => ({ ...c, similarity: 0.4, retrieval_strategy: 'ilike' }));
        }
      }
    } catch (err: any) {
      this.logger.warn(`[RAG] ilike failed: ${err.message}`);
    }

    // FALLBACK 3: arbitrary chunks from the document (last resort)
    if (documentId) {
      const { data } = await client
        .from('document_chunks')
        .select('id, document_id, chunk_index, content, page_number, metadata')
        .eq('document_id', documentId)
        .limit(limit);
      this.logger.log(`[RAG] strategy=random chunks=${data?.length || 0}`);
      return (data || []).map((c) => ({ ...c, similarity: 0.3, retrieval_strategy: 'random' }));
    }

    this.logger.log('[RAG] strategy=none chunks=0');

    return [];
  }
}
