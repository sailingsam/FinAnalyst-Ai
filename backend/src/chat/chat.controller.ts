import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ChatService } from './chat.service';
import { AuthGuard } from '../auth/auth.guard';

@Controller('chat')
@UseGuards(AuthGuard)
export class ChatController {
  constructor(private chatService: ChatService) {}

  @Post('message')
  async sendMessage(
    @Request() req,
    @Body()
    body: {
      conversation_id?: string;
      company_id: string;
      message: string;
      document_id?: string;
    },
  ) {
    return this.chatService.sendMessage(
      req.user.id,
      body.conversation_id || null,
      body.company_id,
      body.message,
      body.document_id,
    );
  }

  @Get('conversations')
  async getConversations(@Request() req) {
    return this.chatService.getConversations(req.user.id);
  }

  @Get('conversations/:id')
  async getConversationMessages(@Param('id') id: string) {
    return this.chatService.getConversationMessages(id);
  }

  @Delete('conversations/:id')
  async deleteConversation(@Param('id') id: string, @Request() req) {
    return this.chatService.deleteConversation(id, req.user.id);
  }
}
