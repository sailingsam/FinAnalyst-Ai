import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface LLMResponse {
  content: string;
  tokenUsage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  model: string;
  latencyMs: number;
}

@Injectable()
export class LLMService {
  private readonly logger = new Logger(LLMService.name);
  private apiKey: string;
  private modelName: string;

  constructor(private configService: ConfigService) {
    this.apiKey = this.configService.get<string>('openai.apiKey')!;
    this.modelName = this.configService.get<string>('openai.chatModel')!;
  }

  async chat(
    systemPrompt: string,
    userMessage: string,
    conversationHistory: { role: string; content: string }[] = [],
  ): Promise<LLMResponse> {
    const startTime = Date.now();

    try {
      const messages = [
        { role: 'system', content: systemPrompt },
        ...conversationHistory.map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.content,
        })),
        { role: 'user', content: userMessage },
      ];

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.modelName,
          messages,
          temperature: 0.3,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`OpenAI API failed: ${response.status} ${errorText}`);
      }

      const result: any = await response.json();
      const latencyMs = Date.now() - startTime;

      return {
        content: result.choices[0].message.content,
        tokenUsage: {
          promptTokens: result.usage?.prompt_tokens || 0,
          completionTokens: result.usage?.completion_tokens || 0,
          totalTokens: result.usage?.total_tokens || 0,
        },
        model: this.modelName,
        latencyMs,
      };
    } catch (error: any) {
      this.logger.error(`LLM chat failed: ${error.message}`);
      throw error;
    }
  }

  async analyzeFinancialData(
    companyName: string,
    financialData: any,
    question: string,
    conversationHistory: { role: string; content: string }[] = [],
  ): Promise<LLMResponse> {
    const systemPrompt = `You are an expert financial analyst assistant. You analyze company balance sheets, income statements, and cash flow statements.

Here is the financial data for ${companyName} that you should use to answer questions throughout this conversation:

${this.summarizeFinancialData(financialData)}

When providing analysis:
- Use specific numbers from the data above
- Compare across years when available
- Highlight trends (growth, decline, stability)
- Provide actionable insights for management
- Format numbers clearly (use commas, currency symbols)
- If asked about ratios, calculate them from the data
- Maintain continuity with prior turns in this conversation`;

    return this.chat(systemPrompt, question, conversationHistory);
  }

  private summarizeFinancialData(financialData: any): string {
    if (!financialData) return 'No data available';

    const sections: string[] = [];

    const formatStatement = (
      data: any[],
      type: string,
      keyFields: string[],
    ): string => {
      if (!data || data.length === 0) return '';
      const sorted = [...data].sort((a, b) =>
        b.fiscal_year.localeCompare(a.fiscal_year),
      );
      const lines = [`\n### ${type}`];
      for (const item of sorted.slice(0, 4)) {
        const d = item.data || {};
        const values = keyFields
          .filter((f) => d[f] !== undefined && d[f] !== null)
          .map((f) => `${f}: ${typeof d[f] === 'number' ? d[f].toLocaleString() : d[f]}`)
          .join(', ');
        if (values) lines.push(`FY${item.fiscal_year}: ${values}`);
      }
      return lines.join('\n');
    };

    sections.push(
      formatStatement(financialData.balanceSheet, 'Balance Sheet', [
        'totalAssets',
        'totalLiabilities',
        'totalLiabilitiesNetMinorityInterest',
        'stockholdersEquity',
        'totalEquityGrossMinorityInterest',
        'cashAndCashEquivalents',
        'totalDebt',
        'currentAssets',
        'currentLiabilities',
      ]),
    );

    sections.push(
      formatStatement(financialData.incomeStatement, 'Income Statement', [
        'totalRevenue',
        'grossProfit',
        'operatingIncome',
        'netIncome',
        'netIncomeCommonStockholders',
        'ebitda',
        'basicEPS',
      ]),
    );

    sections.push(
      formatStatement(financialData.cashFlow, 'Cash Flow', [
        'operatingCashFlow',
        'investingCashFlow',
        'financingCashFlow',
        'freeCashFlow',
        'capitalExpenditure',
      ]),
    );

    return sections.filter((s) => s).join('\n');
  }

  async answerFromChunks(
    chunks: { content: string; page_number: number; chunk_index: number }[],
    question: string,
    companyName: string,
    conversationHistory: { role: string; content: string }[] = [],
  ): Promise<LLMResponse> {
    const contextParts = chunks.map(
      (c) => `[Page ${c.page_number || 'N/A'}, Chunk ${c.chunk_index}]:\n${c.content}`,
    );

    const systemPrompt = `You are a financial analyst assistant. Answer questions based ONLY on the provided document context for ${companyName}.

Document context:
${contextParts.join('\n\n---\n\n')}

Rules:
- Always cite the page number when referencing information: [Page X]
- If the data includes numbers, present them clearly with proper formatting
- If you cannot find the answer in the context, clearly state that
- Be concise but thorough
- When comparing data across periods, create clear comparisons
- Maintain continuity with prior turns in this conversation`;

    return this.chat(systemPrompt, question, conversationHistory);
  }
}
