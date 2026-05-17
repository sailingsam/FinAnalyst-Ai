import {
  Controller,
  Get,
  Post,
  Query,
  Param,
  Body,
  UseGuards,
  Request,
  ForbiddenException,
} from '@nestjs/common';
import { CompanyService } from './company.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('company')
@UseGuards(AuthGuard)
export class CompanyController {
  constructor(private companyService: CompanyService) {}

  @Get('search')
  async search(@Query('q') query: string) {
    return this.companyService.searchCompanies(query || '');
  }

  @Get('my-companies')
  async getMyCompanies(@Request() req) {
    if (req.user.role === 'admin') {
      return this.companyService.searchCompanies('');
    }
    return this.companyService.getUserAccessibleCompanies(req.user.id);
  }

  @Get('groups')
  async getGroups() {
    return this.companyService.getCompanyGroups();
  }

  @Get(':id')
  async getCompany(@Param('id') id: string, @Request() req) {
    if (req.user.role !== 'admin') {
      const allowed = await this.companyService.userCanAccessCompany(
        req.user.id,
        id,
      );
      if (!allowed) {
        throw new ForbiddenException('You do not have access to this company');
      }
    }
    return this.companyService.getCompanyById(id);
  }

  @Post()
  async createCompany(
    @Request() req,
    @Body()
    body: {
      name: string;
      ticker?: string;
      exchange?: string;
      group_id?: string;
      parent_company_id?: string;
      sector?: string;
      industry?: string;
      country?: string;
    },
  ) {
    const company = await this.companyService.createCompany(body);
    // Auto-grant access to the creator
    await this.companyService.assignAccess(
      req.user.id,
      company.id,
      undefined,
      'analyze',
    );
    return company;
  }

  @Post('group')
  @UseGuards(RolesGuard)
  @Roles('admin')
  async createGroup(@Body() body: { name: string; description?: string }) {
    return this.companyService.createCompanyGroup(body.name, body.description);
  }

  @Post('access')
  @UseGuards(RolesGuard)
  @Roles('admin')
  async assignAccess(
    @Body()
    body: {
      user_id: string;
      company_id?: string;
      company_group_id?: string;
      access_level?: string;
    },
  ) {
    return this.companyService.assignAccess(
      body.user_id,
      body.company_id,
      body.company_group_id,
      body.access_level,
    );
  }
}
