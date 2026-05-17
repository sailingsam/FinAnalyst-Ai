import { Injectable, Logger } from '@nestjs/common';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const yfModule = require('yahoo-finance2');
const YahooFinance = yfModule.default || yfModule.YahooFinance || yfModule;

@Injectable()
export class YahooFinanceService {
  private readonly logger = new Logger(YahooFinanceService.name);
  private yf: any;

  constructor() {
    try {
      this.yf = new YahooFinance();
    } catch {
      this.yf = YahooFinance;
    }
  }

  async searchCompany(query: string) {
    try {
      const result: any = await this.yf.search(query);
      return (result.quotes || [])
        .filter((q: any) => q.quoteType === 'EQUITY')
        .map((q: any) => ({
          symbol: q.symbol,
          name: q.shortname || q.longname,
          exchange: q.exchange,
          sector: q.sector,
          industry: q.industry,
        }));
    } catch (error: any) {
      this.logger.error(`Yahoo search failed: ${error.message}`);
      return [];
    }
  }

  async getQuote(ticker: string) {
    try {
      const result: any = await this.yf.quote(ticker);
      return {
        symbol: result.symbol,
        name: result.shortName || result.longName,
        price: result.regularMarketPrice,
        change: result.regularMarketChange,
        changePercent: result.regularMarketChangePercent,
        marketCap: result.marketCap,
        exchange: result.fullExchangeName,
        sector: result.sector,
        industry: result.industry,
        currency: result.currency,
      };
    } catch (error: any) {
      this.logger.error(`Yahoo quote failed for ${ticker}: ${error.message}`);
      return null;
    }
  }

  async getFinancials(ticker: string) {
    try {
      const [balanceSheet, incomeStatement, cashFlow] = await Promise.all([
        this.getBalanceSheet(ticker),
        this.getIncomeStatement(ticker),
        this.getCashFlow(ticker),
      ]);
      return { balanceSheet, incomeStatement, cashFlow };
    } catch (error: any) {
      this.logger.error(`Yahoo financials failed for ${ticker}: ${error.message}`);
      throw error;
    }
  }

  async getBalanceSheet(ticker: string) {
    try {
      const result: any = await this.yf.fundamentalsTimeSeries(ticker, {
        period1: '2020-01-01',
        type: 'annual',
        module: 'balance-sheet',
      });
      return result;
    } catch (error: any) {
      this.logger.warn(`Balance sheet fetch failed for ${ticker}, trying quoteSummary`);
      try {
        const summary: any = await this.yf.quoteSummary(ticker, {
          modules: ['balanceSheetHistory'],
        });
        return summary.balanceSheetHistory?.balanceSheetStatements || [];
      } catch (e: any) {
        this.logger.error(`Balance sheet quoteSummary also failed: ${e.message}`);
        return [];
      }
    }
  }

  async getIncomeStatement(ticker: string) {
    try {
      const result: any = await this.yf.fundamentalsTimeSeries(ticker, {
        period1: '2020-01-01',
        type: 'annual',
        module: 'income-statement',
      });
      return result;
    } catch (error: any) {
      this.logger.warn(`Income statement fetch failed for ${ticker}, trying quoteSummary`);
      try {
        const summary: any = await this.yf.quoteSummary(ticker, {
          modules: ['incomeStatementHistory'],
        });
        return summary.incomeStatementHistory?.incomeStatementHistory || [];
      } catch (e: any) {
        this.logger.error(`Income statement quoteSummary also failed: ${e.message}`);
        return [];
      }
    }
  }

  async getCashFlow(ticker: string) {
    try {
      const result: any = await this.yf.fundamentalsTimeSeries(ticker, {
        period1: '2020-01-01',
        type: 'annual',
        module: 'cash-flow',
      });
      return result;
    } catch (error: any) {
      this.logger.warn(`Cash flow fetch failed for ${ticker}, trying quoteSummary`);
      try {
        const summary: any = await this.yf.quoteSummary(ticker, {
          modules: ['cashflowStatementHistory'],
        });
        return summary.cashflowStatementHistory?.cashflowStatements || [];
      } catch (e: any) {
        this.logger.error(`Cash flow quoteSummary also failed: ${e.message}`);
        return [];
      }
    }
  }
}
