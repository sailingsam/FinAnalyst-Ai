import { Injectable, BadRequestException } from '@nestjs/common';
import { SupabaseService } from '../common/supabase/supabase.service';
import { YahooFinanceService } from './yahoo-finance.service';

@Injectable()
export class FinanceService {
  constructor(
    private supabaseService: SupabaseService,
    private yahooFinance: YahooFinanceService,
  ) {}

  async searchPublicCompanies(query: string) {
    return this.yahooFinance.searchCompany(query);
  }

  async getQuote(ticker: string) {
    return this.yahooFinance.getQuote(ticker);
  }

  async fetchAndStoreFinancials(companyId: string, ticker: string) {
    const client = this.supabaseService.getAdminClient();
    const financials = await this.yahooFinance.getFinancials(ticker);

    const inserts: any[] = [];

    // Store balance sheet
    if (financials.balanceSheet?.length > 0) {
      for (const item of financials.balanceSheet) {
        const date = item.date || item.endDate;
        const year = date ? new Date(date).getFullYear().toString() : 'unknown';
        inserts.push({
          company_id: companyId,
          fiscal_year: year,
          fiscal_quarter: 'annual',
          statement_type: 'balance_sheet',
          data: item,
          source: 'yahoo',
        });
      }
    }

    // Store income statement
    if (financials.incomeStatement?.length > 0) {
      for (const item of financials.incomeStatement) {
        const date = item.date || item.endDate;
        const year = date ? new Date(date).getFullYear().toString() : 'unknown';
        inserts.push({
          company_id: companyId,
          fiscal_year: year,
          fiscal_quarter: 'annual',
          statement_type: 'income_statement',
          data: item,
          source: 'yahoo',
        });
      }
    }

    // Store cash flow
    if (financials.cashFlow?.length > 0) {
      for (const item of financials.cashFlow) {
        const date = item.date || item.endDate;
        const year = date ? new Date(date).getFullYear().toString() : 'unknown';
        inserts.push({
          company_id: companyId,
          fiscal_year: year,
          fiscal_quarter: 'annual',
          statement_type: 'cash_flow',
          data: item,
          source: 'yahoo',
        });
      }
    }

    if (inserts.length > 0) {
      const { error } = await client
        .from('financial_data')
        .upsert(inserts, {
          onConflict: 'company_id,fiscal_year,fiscal_quarter,statement_type',
        });

      if (error) throw new BadRequestException(error.message);
    }

    return { stored: inserts.length, financials };
  }

  async getFinancialData(companyId: string, statementType?: string) {
    const client = this.supabaseService.getAdminClient();

    let query = client
      .from('financial_data')
      .select('*')
      .eq('company_id', companyId)
      .order('fiscal_year', { ascending: false });

    if (statementType) {
      query = query.eq('statement_type', statementType);
    }

    const { data, error } = await query;
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async getFinancialSummary(companyId: string) {
    const [balanceSheet, incomeStatement, cashFlow] = await Promise.all([
      this.getFinancialData(companyId, 'balance_sheet'),
      this.getFinancialData(companyId, 'income_statement'),
      this.getFinancialData(companyId, 'cash_flow'),
    ]);

    return { balanceSheet, incomeStatement, cashFlow };
  }
}
