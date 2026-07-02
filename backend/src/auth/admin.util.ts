import { ConfigService } from '@nestjs/config';

/**
 * Admin designation is config-driven (ADMIN_EMAILS), NOT self-selected at
 * registration — that would be a privilege-escalation hole. ADMIN_EMAILS is a
 * comma-separated allow-list of emails; membership = admin. Case-insensitive.
 */
export function isAdminEmail(
  email: string | undefined | null,
  config: ConfigService,
): boolean {
  if (!email) return false;
  const raw = config.get<string>('ADMIN_EMAILS') || '';
  const list = raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

export type Role = 'admin' | 'user';

export function roleForEmail(
  email: string | undefined | null,
  config: ConfigService,
): Role {
  return isAdminEmail(email, config) ? 'admin' : 'user';
}
