"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authRequired = authRequired;
const jwt_1 = require("./jwt");
function authRequired(req, res, next) {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
        return res.status(401).json({ ok: false, error: 'Missing or invalid Authorization header', status: 401 });
    }
    const token = header.slice('Bearer '.length).trim();
    try {
        const payload = (0, jwt_1.verifyToken)(token);
        req.user = { id: payload.sub, email: payload.email, role: payload.role };
        next();
    }
    catch (err) {
        return res.status(401).json({ ok: false, error: 'Invalid or expired token', status: 401 });
    }
}
