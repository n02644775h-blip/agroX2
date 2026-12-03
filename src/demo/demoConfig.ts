export const DEMO_BUYER_USER_ID = 'demo-buyer-alson';
export const DEMO_USERNAME = 'ALSON';
export const DEMO_PASSWORD = 'DUBE';
export const DEMO_TOKEN_PREFIX = 'token_demo-';

export const DEMO_SESSION_ACTIVE_KEY = 'agrox_demo_active';
export const DEMO_SESSION_USER_KEY = 'agrox_demo_user';
export const DEMO_SESSION_ID_KEY = 'agrox_demo_session_id';
export const DEMO_STATE_KEY_PREFIX = 'agrox_demo_state_v1_';
export const DEMO_CART_KEY_PREFIX = 'agrox_demo_cart_v1_';
export const DEMO_VIEW_STORAGE_KEY = 'agrox_demo_current_view';
export const DEMO_DISMISSED_ANNOUNCEMENTS_KEY = 'agrox_demo_dismissed_announcements';

export function isDemoUserId(userId?: string | null): boolean {
  if (!userId) return false;
  return userId === DEMO_BUYER_USER_ID || userId.startsWith('demo-');
}

export function isDemoToken(token?: string | null): boolean {
  if (!token) return false;
  return token.startsWith(DEMO_TOKEN_PREFIX);
}

export function isDemoCredentials(identifier: string, password: string): boolean {
  const cleanUser = identifier.trim().toUpperCase();
  const cleanPass = password.trim();
  return cleanUser === DEMO_USERNAME && cleanPass === DEMO_PASSWORD;
}
