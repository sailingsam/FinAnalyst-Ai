import {
  Controller,
  Post,
  Get,
  Body,
  UseGuards,
  Request,
  Patch,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthGuard } from './auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register')
  async register(
    @Body() body: { email: string; password: string; full_name: string; role?: string },
  ) {
    return this.authService.register(
      body.email,
      body.password,
      body.full_name,
      body.role,
    );
  }

  @Post('login')
  async login(@Body() body: { email: string; password: string }) {
    return this.authService.login(body.email, body.password);
  }

  @UseGuards(AuthGuard)
  @Get('me')
  async getProfile(@Request() req) {
    return this.authService.getProfile(req.user.id);
  }

  @UseGuards(AuthGuard)
  @Patch('me')
  async updateProfile(
    @Request() req,
    @Body() body: { full_name?: string; avatar_url?: string },
  ) {
    return this.authService.updateProfile(req.user.id, body);
  }
}
