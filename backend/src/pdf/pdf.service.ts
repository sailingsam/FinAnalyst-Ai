import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SupabaseService } from '../common/supabase/supabase.service';
import { EmbeddingService } from '../embedding/embedding.service';
import { ChunkerService } from './chunker.service';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { PDFParse } = require('pdf-parse');

@Injectable()
export class PdfService {
  private readonly logger = new Logger(PdfService.name);
  private readonly embeddingsEnabled: boolean;

  constructor(
    private supabaseService: SupabaseService,
    private embeddingService: EmbeddingService,
    private chunkerService: ChunkerService,
    private configService: ConfigService,
  ) {
    this.embeddingsEnabled = this.configService.get<boolean>('embeddings.enabled') !== false;
    if (!this.embeddingsEnabled) {
      this.logger.warn('SKIP_EMBEDDINGS=true — PDF chunks will be stored without vectors (text search only)');
    }
  }

  async uploadAndProcess(
    file: Express.Multer.File,
    companyId: string,
    uploadedBy: string,
  ) {
    const client = this.supabaseService.getAdminClient();

    // 1. Upload file to Supabase Storage
    const fileName = `${Date.now()}-${file.originalname}`;
    const { error: uploadError } = await client.storage
      .from('documents')
      .upload(fileName, file.buffer, {
        contentType: 'application/pdf',
      });

    if (uploadError) {
      throw new BadRequestException(`Upload failed: ${uploadError.message}`);
    }

    const { data: urlData } = client.storage
      .from('documents')
      .getPublicUrl(fileName);

    // 2. Create document record
    const { data: doc, error: docError } = await client
      .from('documents')
      .insert({
        company_id: companyId,
        uploaded_by: uploadedBy,
        file_name: file.originalname,
        file_url: urlData.publicUrl,
        file_size: file.size,
        status: 'processing',
      })
      .select()
      .single();

    if (docError) throw new BadRequestException(docError.message);

    // 3. Process in background
    this.processDocument(doc.id, file.buffer).catch(async (err) => {
      this.logger.error(`[${doc.id}] Document processing failed: ${err.message}`, err.stack);
      try {
        await client.from('documents').update({ status: 'failed' }).eq('id', doc.id);
      } catch (e: any) {
        this.logger.error(`[${doc.id}] Failed to mark as failed: ${e.message}`);
      }
    });

    return doc;
  }

  private async processDocument(documentId: string, buffer: Buffer) {
    const client = this.supabaseService.getAdminClient();
    this.logger.log(`[${documentId}] Starting PDF processing, buffer size: ${buffer.length}`);

    // Parse PDF
    const parser = new PDFParse({ data: buffer });
    this.logger.log(`[${documentId}] Parsing PDF...`);
    const textResult = await parser.getText();
    this.logger.log(`[${documentId}] Got text, length: ${textResult.text?.length || 0}`);
    const info = await parser.getInfo();
    const text = textResult.text || '';
    const pageCount = info.total || textResult.pages?.length || 0;
    await parser.destroy();
    this.logger.log(`[${documentId}] Pages: ${pageCount}, Text length: ${text.length}`);

    // Update page count
    await client
      .from('documents')
      .update({ page_count: pageCount })
      .eq('id', documentId);

    // Build page map for page-level chunking
    const pageMap = new Map<number, string>();
    if (textResult.pages && Array.isArray(textResult.pages)) {
      textResult.pages.forEach((page: any, idx: number) => {
        const pageText = page.text || page.content || '';
        if (pageText) pageMap.set(idx + 1, pageText);
      });
    }

    // Chunk the text
    this.logger.log(`[${documentId}] Chunking text (pages: ${pageMap.size})...`);
    const chunks = this.chunkerService.chunkText(text, pageMap.size > 0 ? pageMap : undefined);

    this.logger.log(
      `[${documentId}] Created ${chunks.length} chunks from ${pageCount} pages`,
    );

    if (chunks.length === 0) {
      this.logger.warn(`[${documentId}] No chunks created, marking as ready`);
      await client.from('documents').update({ status: 'ready' }).eq('id', documentId);
      return;
    }

    // Embed and store chunks in batches (embeddings are optional)
    let embeddingFailures = 0;
    for (let i = 0; i < chunks.length; i += 5) {
      this.logger.log(`[${documentId}] Processing batch ${Math.floor(i / 5) + 1}/${Math.ceil(chunks.length / 5)}`);
      const batch = chunks.slice(i, i + 5);
      const texts = batch.map((c) => c.content);

      let embeddings: (number[] | null)[] = batch.map(() => null);
      if (this.embeddingsEnabled) {
        try {
          embeddings = await this.embeddingService.embedBatch(texts);
        } catch (err: any) {
          embeddingFailures++;
          this.logger.warn(`[${documentId}] Embedding batch failed, storing chunks without vectors: ${err.message}`);
        }
      }

      const inserts = batch.map((chunk, j) => ({
        document_id: documentId,
        chunk_index: chunk.chunkIndex,
        content: chunk.content,
        page_number: chunk.pageNumber,
        embedding: embeddings[j] ? `[${embeddings[j]!.join(',')}]` : null,
        metadata: chunk.metadata,
      }));

      const { error } = await client
        .from('document_chunks')
        .insert(inserts);

      if (error) {
        this.logger.error(`Chunk insert failed: ${error.message}`);
      }
    }

    if (embeddingFailures > 0) {
      this.logger.warn(`[${documentId}] ${embeddingFailures} embedding batches failed - text search will be used instead`);
    }

    // Mark as ready
    await client
      .from('documents')
      .update({ status: 'ready' })
      .eq('id', documentId);

    this.logger.log(`Document ${documentId} processing complete`);
  }

  async getDocumentStatus(documentId: string) {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client
      .from('documents')
      .select('*')
      .eq('id', documentId)
      .single();

    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async getCompanyDocuments(companyId: string) {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client
      .from('documents')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });

    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async deleteDocument(documentId: string) {
    const client = this.supabaseService.getAdminClient();

    const { error } = await client
      .from('documents')
      .delete()
      .eq('id', documentId);

    if (error) throw new BadRequestException(error.message);
    return { success: true };
  }
}
