import { Injectable, BadRequestException } from '@nestjs/common';
import { SupabaseService } from '../common/supabase/supabase.service';

@Injectable()
export class CompanyService {
  constructor(private supabaseService: SupabaseService) {}

  async searchCompanies(query: string) {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client
      .from('companies')
      .select('*, company_groups(name)')
      .ilike('name', `%${query}%`)
      .limit(20);

    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async getCompanyById(id: string) {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client
      .from('companies')
      .select('*, company_groups(name)')
      .eq('id', id)
      .single();

    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async userCanAccessCompany(userId: string, companyId: string): Promise<boolean> {
    const client = this.supabaseService.getAdminClient();

    const { data: company } = await client
      .from('companies')
      .select('id, group_id')
      .eq('id', companyId)
      .single();
    if (!company) return false;

    const { data: access } = await client
      .from('user_company_access')
      .select('company_id, company_group_id')
      .eq('user_id', userId);

    if (!access) return false;
    return access.some(
      (a) =>
        a.company_id === company.id ||
        (a.company_group_id && a.company_group_id === company.group_id),
    );
  }

  async createCompany(companyData: {
    name: string;
    ticker?: string;
    exchange?: string;
    group_id?: string;
    parent_company_id?: string;
    sector?: string;
    industry?: string;
    country?: string;
  }) {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client
      .from('companies')
      .insert(companyData)
      .select()
      .single();

    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async getCompanyGroups() {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client
      .from('company_groups')
      .select('*, companies(id, name, ticker)')
      .order('name');

    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async createCompanyGroup(name: string, description?: string) {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client
      .from('company_groups')
      .insert({ name, description })
      .select()
      .single();

    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async assignAccess(userId: string, companyId?: string, companyGroupId?: string, accessLevel: string = 'view') {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client
      .from('user_company_access')
      .insert({
        user_id: userId,
        company_id: companyId || null,
        company_group_id: companyGroupId || null,
        access_level: accessLevel,
      })
      .select()
      .single();

    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async getUserAccessibleCompanies(userId: string) {
    const client = this.supabaseService.getAdminClient();

    // Get direct company access
    const { data: directAccess } = await client
      .from('user_company_access')
      .select('company_id, company_group_id, access_level')
      .eq('user_id', userId);

    const companyIds = directAccess
      ?.filter((a) => a.company_id)
      .map((a) => a.company_id) || [];

    const groupIds = directAccess
      ?.filter((a) => a.company_group_id)
      .map((a) => a.company_group_id) || [];

    // Get companies from direct access + group access
    let query = client.from('companies').select('*, company_groups(name)');

    if (companyIds.length > 0 && groupIds.length > 0) {
      query = query.or(`id.in.(${companyIds.join(',')}),group_id.in.(${groupIds.join(',')})`);
    } else if (companyIds.length > 0) {
      query = query.in('id', companyIds);
    } else if (groupIds.length > 0) {
      query = query.in('group_id', groupIds);
    } else {
      return [];
    }

    const { data, error } = await query;
    if (error) throw new BadRequestException(error.message);
    return data;
  }
}
