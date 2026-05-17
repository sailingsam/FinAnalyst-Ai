import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { LLMService } from './llm.service';
import { RAGService } from './rag.service';
import { AuthModule } from '../auth/auth.module';
import { EmbeddingModule } from '../embedding/embedding.module';
import { FinanceModule } from '../finance/finance.module';

@Module({
  imports: [AuthModule, EmbeddingModule, FinanceModule],
  controllers: [ChatController],
  providers: [ChatService, LLMService, RAGService],
  exports: [ChatService, LLMService],
})
export class ChatModule {}
