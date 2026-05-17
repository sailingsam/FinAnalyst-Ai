import { Controller, Get, UseGuards, Request } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('analytics')
@UseGuards(AuthGuard)
export class AnalyticsController {
  constructor(private analyticsService: AnalyticsService) {}

  @Get('tokens')
  async getTokenUsage(@Request() req) {
    return this.analyticsService.getTokenUsage(req.user.id);
  }

  @Get('tokens/by-user')
  @UseGuards(RolesGuard)
  @Roles('admin')
  async getTokenUsageByUser() {
    return this.analyticsService.getTokenUsageByAllUsers();
  }

  @Get('conversations')
  async getConversationStats(@Request() req) {
    return this.analyticsService.getConversationStats(req.user.id);
  }
}
