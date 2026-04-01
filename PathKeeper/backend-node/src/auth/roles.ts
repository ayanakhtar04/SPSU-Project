// Central role definitions.
// NOTE: We are renaming the role "counselor" -> "coordinator".
// Backward-compat: treat existing "counselor" accounts/tokens as "coordinator".
export type Role = 'admin' | 'coordinator' | 'counselor' | 'viewer' | 'mentor';

export function isAdmin(role?: string): boolean {
  return role === 'admin';
}

export function isCoordinator(role?: string): boolean {
  return role === 'coordinator' || role === 'counselor';
}

// Back-compat alias: existing code may still call isCounselor.
export function isCounselor(role?: string): boolean {
  return isCoordinator(role);
}

export function isViewer(role?: string): boolean {
  return role === 'viewer';
}

export function isMentor(role?: string): boolean {
  return role === 'mentor' || role === 'teacher'; // 'teacher' kept for backward-compat tokens
}

export function requireAdmin(role?: string) {
  if (!isAdmin(role)) throw new Error('forbidden');
}