"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const seed_1 = require("./users/seed");
const router = (0, express_1.Router)();
router.get('/health', (_req, res) => {
    res.json({
        status: 'ok',
        service: 'pathkeepers-backend',
        usersSeeded: seed_1.users.length,
        timestamp: new Date().toISOString()
    });
});
exports.default = router;
