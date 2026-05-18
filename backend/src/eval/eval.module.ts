import { Module } from '@nestjs/common';
import { EvalController } from './eval.controller';
import { EvalService } from './eval.service';
import { AuthModule } from '../auth/auth.module';
import { ChatModule } from '../chat/chat.module';
import { FinanceModule } from '../finance/finance.module';

@Module({
  imports: [AuthModule, ChatModule, FinanceModule],
  controllers: [EvalController],
  providers: [EvalService],
})
export class EvalModule {}
