import { Module } from '@nestjs/common';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';
import { YahooFinanceService } from './yahoo-finance.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  controllers: [FinanceController],
  providers: [FinanceService, YahooFinanceService],
  exports: [FinanceService, YahooFinanceService],
})
export class FinanceModule {}
