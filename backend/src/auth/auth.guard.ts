import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { SupabaseService } from '../common/supabase/supabase.service';

interface CachedUser {
  user: any;
  profile: any;
  expiresAt: number;
}

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly logger = new Logger(AuthGuard.name);
  private userCache = new Map<string, CachedUser>();
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 min

  constructor(private supabaseService: SupabaseService) {}

  private decodeJWT(token: string): any {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;
      const payload = Buffer.from(parts[1], 'base64').toString('utf-8');
      return JSON.parse(payload);
    } catch {
      return null;
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid authorization header');
    }

    const token = authHeader.split(' ')[1];

    // 1. Decode JWT locally to check expiry (no network call)
    const payload = this.decodeJWT(token);
    if (!payload || !payload.sub) {
      throw new UnauthorizedException('Invalid token format');
    }

    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      throw new UnauthorizedException('Token expired');
    }

    // 2. Check cache
    const cached = this.userCache.get(token);
    if (cached && cached.expiresAt > Date.now()) {
      request.user = { id: cached.user.id, email: cached.user.email, ...cached.profile };
      request.accessToken = token;
      return true;
    }

    // 3. Fetch profile (without hitting auth.getUser - just use JWT data)
    const adminClient = this.supabaseService.getAdminClient();
    let profile: any = null;
    try {
      const { data } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', payload.sub)
        .single();
      profile = data;
    } catch (err: any) {
      this.logger.warn(`Failed to fetch profile: ${err.message}`);
    }

    const user = {
      id: payload.sub,
      email: payload.email,
    };

    // Cache for 5 min
    this.userCache.set(token, {
      user,
      profile,
      expiresAt: Date.now() + this.CACHE_TTL,
    });

    request.user = { ...user, ...profile };
    request.accessToken = token;

    return true;
  }
}
