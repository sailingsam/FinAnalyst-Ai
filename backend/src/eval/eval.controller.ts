import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { EvalService } from './eval.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('eval')
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
export class EvalController {
  constructor(private evalService: EvalService) {}

  @Post('add-case')
  async addTestCase(
    @Body()
    body: {
      question: string;
      expected_answer: string;
      company_id: string;
      eval_type?: string;
    },
  ) {
    return this.evalService.addTestCase(
      body.question,
      body.expected_answer,
      body.company_id,
      body.eval_type,
    );
  }

  @Post('run')
  async runEvals(@Query('company_id') companyId?: string) {
    return this.evalService.runEvals(companyId);
  }

  @Get('results')
  async getResults(@Query('company_id') companyId?: string) {
    return this.evalService.getResults(companyId);
  }

  @Delete(':id')
  async deleteCase(@Param('id') id: string) {
    return this.evalService.deleteCase(id);
  }
}
