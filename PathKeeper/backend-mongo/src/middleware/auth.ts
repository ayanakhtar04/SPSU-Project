import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { CONFIG } from '../config/env';

export interface AuthPayload { id: string; role: string; kind?: 'student' | 'user'; sub?: string; }
export interface AuthedRequest extends Request { user?: AuthPayload; }

export function authRequired(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ ok: false, error: 'Missing token' });
  try {
    const payload = jwt.verify(token, CONFIG.JWT_SECRET) as AuthPayload & { exp?: number };
    req.user = { id: payload.id, role: payload.role, kind: payload.kind, sub: payload.sub };
    return next();
  } catch (e) {
    return res.status(401).json({ ok: false, error: 'Invalid token' });
  }
}

export function signToken(payload: AuthPayload) {
  return jwt.sign(payload, CONFIG.JWT_SECRET, { expiresIn: '8h' });
}

export function requireRole(roles: string[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const role = req.user?.role;
    if (!role || !roles.includes(role)) return res.status(403).json({ ok: false, error: 'Forbidden' });
    return next();
  };
}

export function requireCounselor(req: AuthedRequest, res: Response, next: NextFunction) {
  if (req.user?.role !== 'coordinator' && req.user?.role !== 'counselor') {
    return res.status(403).json({ ok: false, error: 'Coordinator role required' });
  }
  return next();
}

// Preferred name going forward; keep requireCounselor for existing imports.
export const requireCoordinator = requireCounselor;

export function requireMentorOrTeacher(req: AuthedRequest, res: Response, next: NextFunction) {
  const role = req.user?.role;
  if (role !== 'mentor' && role !== 'teacher') return res.status(403).json({ ok: false, error: 'Mentor/teacher role required' });
  return next();
}
