"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const User_1 = require("../models/User");
const router = (0, express_1.Router)();
// Counselor-only: list users (mentors/teachers) for assignment UI
router.get('/', auth_1.authRequired, auth_1.requireCounselor, async (req, res) => {
    try {
        const role = req.query.role ? String(req.query.role) : undefined;
        const query = {};
        if (role)
            query.role = role;
        const users = await User_1.User.find(query).select('name email role').sort({ createdAt: -1 }).lean();
        return res.json({
            ok: true,
            users: users.map((u) => ({ id: u._id.toString(), name: u.name, email: u.email, role: u.role })),
        });
    }
    catch (e) {
        console.error('users:list error', e);
        return res.status(500).json({ ok: false, error: 'Failed to list users' });
    }
});
exports.default = router;
