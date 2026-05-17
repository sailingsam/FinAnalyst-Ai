import { Injectable, BadRequestException } from '@nestjs/common';
import { SupabaseService } from '../common/supabase/supabase.service';

@Injectable()
export class AnalyticsService {
  constructor(private supabaseService: SupabaseService) {}

  async getTokenUsage(userId: string) {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client
      .from('token_analytics')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) throw new BadRequestException(error.message);

    const summary = {
      totalPromptTokens: 0,
      totalCompletionTokens: 0,
      totalTokens: 0,
      totalRequests: data?.length || 0,
      byModel: {} as Record<string, { tokens: number; requests: number }>,
      recent: data || [],
    };

    for (const entry of data || []) {
      summary.totalPromptTokens += entry.prompt_tokens;
      summary.totalCompletionTokens += entry.completion_tokens;
      summary.totalTokens += entry.total_tokens;

      if (!summary.byModel[entry.model]) {
        summary.byModel[entry.model] = { tokens: 0, requests: 0 };
      }
      summary.byModel[entry.model].tokens += entry.total_tokens;
      summary.byModel[entry.model].requests += 1;
    }

    return summary;
  }

  async getTokenUsageByAllUsers() {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client
      .from('token_analytics')
      .select('*, profiles(full_name, email)')
      .order('created_at', { ascending: false });

    if (error) throw new BadRequestException(error.message);

    // Group by user
    const byUser: Record<string, any> = {};
    for (const entry of data || []) {
      const uid = entry.user_id;
      if (!byUser[uid]) {
        byUser[uid] = {
          user: entry.profiles,
          totalTokens: 0,
          requests: 0,
        };
      }
      byUser[uid].totalTokens += entry.total_tokens;
      byUser[uid].requests += 1;
    }

    return Object.values(byUser);
  }

  async getConversationStats(userId: string) {
    const client = this.supabaseService.getAdminClient();

    const { data: conversations, error } = await client
      .from('conversations')
      .select('id, title, created_at, companies(name)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw new BadRequestException(error.message);

    return {
      totalConversations: conversations?.length || 0,
      conversations,
    };
  }
}
