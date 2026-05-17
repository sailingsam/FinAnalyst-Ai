import { Injectable, BadRequestException } from '@nestjs/common';
import { SupabaseService } from '../common/supabase/supabase.service';
import { LLMService } from './llm.service';
import { RAGService } from './rag.service';
import { FinanceService } from '../finance/finance.service';

@Injectable()
export class ChatService {
  constructor(
    private supabaseService: SupabaseService,
    private llmService: LLMService,
    private ragService: RAGService,
    private financeService: FinanceService,
  ) {}

  async sendMessage(
    userId: string,
    conversationId: string | null,
    companyId: string,
    message: string,
    documentId?: string,
  ) {
    const client = this.supabaseService.getAdminClient();

    // Create or get conversation
    let convId = conversationId;
    if (!convId) {
      const { data: conv, error } = await client
        .from('conversations')
        .insert({
          user_id: userId,
          company_id: companyId,
          title: message.substring(0, 100),
        })
        .select()
        .single();

      if (error) throw new BadRequestException(error.message);
      convId = conv.id;
    }

    // Save user message
    await client.from('messages').insert({
      conversation_id: convId,
      role: 'user',
      content: message,
    });

    // Get conversation history (exclude the just-saved user message — we pass it separately)
    const { data: history } = await client
      .from('messages')
      .select('role, content')
      .eq('conversation_id', convId)
      .order('created_at', { ascending: true })
      .limit(20);

    const priorHistory = (history || [])
      .slice(0, -1)
      .map((m) => ({ role: m.role, content: m.content }));

    let llmResponse;
    let chunkReferences = null;

    if (documentId) {
      // RAG mode: search relevant chunks from document
      const chunks = await this.ragService.searchSimilarChunks(
        message,
        documentId,
        undefined,
        5,
      );

      if (chunks.length > 0) {
        chunkReferences = chunks.map((c: any) => ({
          chunk_id: c.id,
          page_number: c.page_number,
          relevance_score: c.similarity,
          preview: c.content?.substring(0, 200),
        }));

        // Get company name
        const { data: company } = await client
          .from('companies')
          .select('name')
          .eq('id', companyId)
          .single();

        llmResponse = await this.llmService.answerFromChunks(
          chunks,
          message,
          company?.name || 'Company',
          priorHistory,
        );
      } else {
        llmResponse = await this.llmService.chat(
          'You are a helpful financial analyst assistant.',
          `I could not find relevant information in the uploaded document to answer: "${message}". Please let the user know.`,
          priorHistory,
        );
      }
    } else {
      // API data mode: use structured financial data
      const financialSummary = await this.financeService.getFinancialSummary(companyId);

      const { data: company } = await client
        .from('companies')
        .select('name')
        .eq('id', companyId)
        .single();

      if (
        financialSummary.balanceSheet.length > 0 ||
        financialSummary.incomeStatement.length > 0
      ) {
        llmResponse = await this.llmService.analyzeFinancialData(
          company?.name || 'Company',
          financialSummary,
          message,
          priorHistory,
        );
      } else {
        llmResponse = await this.llmService.chat(
          'You are a helpful financial analyst assistant.',
          message,
          priorHistory,
        );
      }
    }

    // Save assistant message
    const { data: assistantMsg, error: msgError } = await client
      .from('messages')
      .insert({
        conversation_id: convId,
        role: 'assistant',
        content: llmResponse.content,
        chunk_references: chunkReferences,
        token_usage: llmResponse.tokenUsage,
        model: llmResponse.model,
        latency_ms: llmResponse.latencyMs,
      })
      .select()
      .single();

    if (msgError) throw new BadRequestException(msgError.message);

    // Save token analytics
    await client.from('token_analytics').insert({
      user_id: userId,
      conversation_id: convId,
      message_id: assistantMsg.id,
      prompt_tokens: llmResponse.tokenUsage.promptTokens,
      completion_tokens: llmResponse.tokenUsage.completionTokens,
      total_tokens: llmResponse.tokenUsage.totalTokens,
      model: llmResponse.model,
    });

    return {
      conversation_id: convId,
      message: {
        id: assistantMsg.id,
        role: 'assistant',
        content: llmResponse.content,
        chunk_references: chunkReferences,
        token_usage: llmResponse.tokenUsage,
        model: llmResponse.model,
        latency_ms: llmResponse.latencyMs,
      },
    };
  }

  async getConversations(userId: string) {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client
      .from('conversations')
      .select('*, companies(name, ticker)')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });

    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async getConversationMessages(conversationId: string) {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });

    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async deleteConversation(conversationId: string, userId: string) {
    const client = this.supabaseService.getAdminClient();

    const { error } = await client
      .from('conversations')
      .delete()
      .eq('id', conversationId)
      .eq('user_id', userId);

    if (error) throw new BadRequestException(error.message);
    return { success: true };
  }
}
