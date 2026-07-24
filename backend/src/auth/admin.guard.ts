import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isAdminEmail } from './admin.util';

/**
 * Allows the request only if the authenticated user's email is in ADMIN_EMAILS.
 * MUST run after JwtAuthGuard (which populates req.user):
 *   @UseGuards(JwtAuthGuard, AdminGuard)
 
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    if (!isAdminEmail(req.user?.email, this.config)) {
      throw new ForbiddenException('Admin access required');
    }
    return true;
  }
}
