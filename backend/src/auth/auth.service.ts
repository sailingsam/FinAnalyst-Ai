import { Injectable, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { SupabaseService } from '../common/supabase/supabase.service';

@Injectable()
export class AuthService {
  constructor(private supabaseService: SupabaseService) {}

  async register(email: string, password: string, fullName: string, role: string = 'analyst') {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, role },
    });

    if (error) {
      throw new BadRequestException(error.message);
    }

    return { user: data.user };
  }

  async login(email: string, password: string) {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      throw new UnauthorizedException(error.message);
    }

    // Fetch profile
    const { data: profile } = await client
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .single();

    return {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      user: {
        id: data.user.id,
        email: data.user.email,
        ...profile,
      },
    };
  }

  async getProfile(userId: string) {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error) {
      throw new BadRequestException('Profile not found');
    }

    return data;
  }

  async updateProfile(userId: string, updates: { full_name?: string; avatar_url?: string }) {
    const client = this.supabaseService.getAdminClient();

    const { data, error } = await client
      .from('profiles')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', userId)
      .select()
      .single();

    if (error) {
      throw new BadRequestException(error.message);
    }

    return data;
  }
}
