"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireCoordinator = void 0;
exports.authRequired = authRequired;
exports.signToken = signToken;
exports.requireRole = requireRole;
exports.requireCounselor = requireCounselor;
exports.requireMentorOrTeacher = requireMentorOrTeacher;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
function authRequired(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token)
        return res.status(401).json({ ok: false, error: 'Missing token' });
    try {
        const payload = jsonwebtoken_1.default.verify(token, env_1.CONFIG.JWT_SECRET);
        req.user = { id: payload.id, role: payload.role, kind: payload.kind, sub: payload.sub };
        return next();
    }
    catch (e) {
        return res.status(401).json({ ok: false, error: 'Invalid token' });
    }
}
function signToken(payload) {
    return jsonwebtoken_1.default.sign(payload, env_1.CONFIG.JWT_SECRET, { expiresIn: '8h' });
}
function requireRole(roles) {
    return (req, res, next) => {
        const role = req.user?.role;
        if (!role || !roles.includes(role))
            return res.status(403).json({ ok: false, error: 'Forbidden' });
        return next();
    };
}
function requireCounselor(req, res, next) {
    if (req.user?.role !== 'coordinator' && req.user?.role !== 'counselor') {
        return res.status(403).json({ ok: false, error: 'Coordinator role required' });
    }
    return next();
}
// Preferred name going forward; keep requireCounselor for existing imports.
exports.requireCoordinator = requireCounselor;
function requireMentorOrTeacher(req, res, next) {
    const role = req.user?.role;
    if (role !== 'mentor' && role !== 'teacher')
        return res.status(403).json({ ok: false, error: 'Mentor/teacher role required' });
    return next();
}
