import { Injectable, Logger } from '@nestjs/common';
import { SupabaseService } from '../common/supabase/supabase.service';
import { EmbeddingService } from '../embedding/embedding.service';

@Injectable()
export class RAGService {
  private readonly logger = new Logger(RAGService.name);

  constructor(
    private supabaseService: SupabaseService,
    private embeddingService: EmbeddingService,
  ) {}

  async searchSimilarChunks(
    query: string,
    documentId?: string,
    companyId?: string,
    limit: number = 5,
  ) {
    const client = this.supabaseService.getAdminClient();

    // Try vector search first
    try {
      const queryEmbedding = await this.embeddingService.embedText(query);
      const { data, error } = await client.rpc('match_document_chunks', {
        query_embedding: queryEmbedding,
        match_count: limit,
        filter_document_id: documentId || null,
        filter_company_id: companyId || null,
      });

      if (!error && data && data.length > 0) {
        this.logger.log(`Vector search returned ${data.length} chunks`);
        return data;
      }
      if (error) {
        this.logger.warn(`Vector search error: ${error.message}`);
      } else {
        this.logger.warn(`Vector search returned 0 chunks, trying fallback`);
      }
    } catch (err: any) {
      this.logger.warn(`Vector search failed: ${err.message}, using fallback`);
    }

    // Fallback: text search OR just return first N chunks of the document
    return this.fallbackSearch(query, documentId, companyId, limit);
  }

  private async fallbackSearch(
    query: string,
    documentId?: string,
    companyId?: string,
    limit: number = 5,
  ) {
    const client = this.supabaseService.getAdminClient();

    // Try text search first
    try {
      const searchTerms = query
        .split(/\s+/)
        .filter((w) => w.length > 3)
        .slice(0, 5)
        .join(' | ');

      if (searchTerms) {
        let queryBuilder = client
          .from('document_chunks')
          .select('id, document_id, chunk_index, content, page_number, metadata')
          .textSearch('content', searchTerms)
          .limit(limit);

        if (documentId) {
          queryBuilder = queryBuilder.eq('document_id', documentId);
        }

        const { data: textData, error: textError } = await queryBuilder;
        if (!textError && textData && textData.length > 0) {
          this.logger.log(`Text search returned ${textData.length} chunks`);
          return textData.map((c) => ({ ...c, similarity: 0.5 }));
        }
      }
    } catch (err: any) {
      this.logger.warn(`Text search failed: ${err.message}`);
    }

    // Final fallback: return random chunks from the document
    if (documentId) {
      const { data } = await client
        .from('document_chunks')
        .select('id, document_id, chunk_index, content, page_number, metadata')
        .eq('document_id', documentId)
        .limit(limit);
      this.logger.log(`Random fallback returned ${data?.length || 0} chunks`);
      return (data || []).map((c) => ({ ...c, similarity: 0.3 }));
    }

    return [];
  }
}
