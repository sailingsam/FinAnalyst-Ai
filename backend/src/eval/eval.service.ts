import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { SupabaseService } from '../common/supabase/supabase.service';
import { LLMService } from '../chat/llm.service';
import { FinanceService } from '../finance/finance.service';

@Injectable()
export class EvalService {
  private readonly logger = new Logger(EvalService.name);

  constructor(
    private supabaseService: SupabaseService,
    private llmService: LLMService,
    private financeService: FinanceService,
  ) {}

  async addTestCase(
    question: string,
    expectedAnswer: string,
    companyId: string,
    evalType: string = 'factual',
  ) {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client
      .from('evals')
      .insert({
        question,
        expected_answer: expectedAnswer,
        company_id: companyId,
        eval_type: evalType,
      })
      .select()
      .single();

    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async runEvals(companyId?: string) {
    const client = this.supabaseService.getAdminClient();

    let query = client.from('evals').select('*');

    if (companyId) {
      query = query.eq('company_id', companyId);
    }

    const { data: testCases, error } = await query;
    if (error) throw new BadRequestException(error.message);

    const results: any[] = [];

    for (const testCase of testCases || []) {
      try {
        const financialSummary = await this.financeService.getFinancialSummary(
          testCase.company_id,
        );

        const { data: company } = await client
          .from('companies')
          .select('name')
          .eq('id', testCase.company_id)
          .single();

        const response = await this.llmService.analyzeFinancialData(
          company?.name || 'Company',
          financialSummary,
          testCase.question,
        );

        // Score the response
        const score = await this.scoreAnswer(
          testCase.expected_answer,
          response.content,
          testCase.eval_type,
        );

        // Update eval record
        await client
          .from('evals')
          .update({
            actual_answer: response.content,
            score,
            run_at: new Date().toISOString(),
            metadata: {
              token_usage: response.tokenUsage,
              latency_ms: response.latencyMs,
            },
          })
          .eq('id', testCase.id);

        results.push({
          id: testCase.id,
          question: testCase.question,
          expected: testCase.expected_answer,
          actual: response.content,
          score,
          evalType: testCase.eval_type,
        });
      } catch (err) {
        this.logger.error(`Eval failed for ${testCase.id}: ${err.message}`);
        results.push({
          id: testCase.id,
          question: testCase.question,
          error: err.message,
          score: 0,
        });
      }
    }

    return {
      totalCases: results.length,
      averageScore:
        results.reduce((sum, r) => sum + (r.score || 0), 0) / (results.length || 1),
      results,
    };
  }

  private async scoreAnswer(
    expected: string,
    actual: string,
    evalType: string,
  ): Promise<number> {
    // Use LLM to score the answer
    const response = await this.llmService.chat(
      `You are an evaluation judge. Score how well the actual answer matches the expected answer.
Return ONLY a number between 0 and 1 (e.g., 0.85).
- 1.0 = perfect match
- 0.8+ = mostly correct with minor differences
- 0.5-0.8 = partially correct
- below 0.5 = mostly incorrect
- 0 = completely wrong

For numerical answers, allow 5% tolerance.
For analytical answers, check if key insights are present.`,
      `Expected answer: ${expected}\n\nActual answer: ${actual}\n\nEval type: ${evalType}\n\nScore (0-1):`,
    );

    const scoreMatch = response.content.match(/([0-9]*\.?[0-9]+)/);
    return scoreMatch ? Math.min(1, Math.max(0, parseFloat(scoreMatch[1]))) : 0;
  }

  async deleteCase(id: string) {
    const client = this.supabaseService.getAdminClient();
    const { error } = await client.from('evals').delete().eq('id', id);
    if (error) throw new BadRequestException(error.message);
    return { ok: true };
  }

  async getResults(companyId?: string) {
    const client = this.supabaseService.getAdminClient();

    let query = client
      .from('evals')
      .select('*, companies(name)')
      .order('run_at', { ascending: false });

    if (companyId) {
      query = query.eq('company_id', companyId);
    }

    const { data, error } = await query;
    if (error) throw new BadRequestException(error.message);

    const runCases = (data || []).filter((e) => e.actual_answer !== null);
    const avgScore =
      runCases.reduce((sum, e) => sum + (e.score || 0), 0) /
      (runCases.length || 1);

    return {
      totalEvals: data?.length || 0,
      runEvals: runCases.length,
      averageScore: avgScore,
      results: data,
    };
  }
}
