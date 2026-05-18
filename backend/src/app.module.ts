import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR, APP_FILTER } from '@nestjs/core';
import configuration from './config/configuration';
import { SupabaseModule } from './common/supabase/supabase.module';
import { TracingInterceptor } from './common/interceptors/tracing.interceptor';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter';
import { AuthModule } from './auth/auth.module';
import { CompanyModule } from './company/company.module';
import { FinanceModule } from './finance/finance.module';
import { ChatModule } from './chat/chat.module';
import { PdfModule } from './pdf/pdf.module';
import { EmbeddingModule } from './embedding/embedding.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { EvalModule } from './eval/eval.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    SupabaseModule,
    AuthModule,
    CompanyModule,
    FinanceModule,
    ChatModule,
    PdfModule,
    EmbeddingModule,
    AnalyticsModule,
    EvalModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: TracingInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}
