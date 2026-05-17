import {
  Controller,
  Get,
  Post,
  Query,
  Param,
  UseGuards,
} from '@nestjs/common';
import { FinanceService } from './finance.service';
import { AuthGuard } from '../auth/auth.guard';

@Controller('finance')
@UseGuards(AuthGuard)
export class FinanceController {
  constructor(private financeService: FinanceService) {}

  @Get('search')
  async searchPublicCompanies(@Query('q') query: string) {
    return this.financeService.searchPublicCompanies(query || '');
  }

  @Get('quote/:ticker')
  async getQuote(@Param('ticker') ticker: string) {
    return this.financeService.getQuote(ticker);
  }

  @Post(':companyId/fetch')
  async fetchFinancials(
    @Param('companyId') companyId: string,
    @Query('ticker') ticker: string,
  ) {
    return this.financeService.fetchAndStoreFinancials(companyId, ticker);
  }

  @Get(':companyId/balance-sheet')
  async getBalanceSheet(@Param('companyId') companyId: string) {
    return this.financeService.getFinancialData(companyId, 'balance_sheet');
  }

  @Get(':companyId/income-statement')
  async getIncomeStatement(@Param('companyId') companyId: string) {
    return this.financeService.getFinancialData(companyId, 'income_statement');
  }

  @Get(':companyId/cash-flow')
  async getCashFlow(@Param('companyId') companyId: string) {
    return this.financeService.getFinancialData(companyId, 'cash_flow');
  }

  @Get(':companyId/summary')
  async getSummary(@Param('companyId') companyId: string) {
    return this.financeService.getFinancialSummary(companyId);
  }
}
