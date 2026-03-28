"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const supertest_1 = __importDefault(require("supertest"));
const server_1 = require("../src/server");
const client_1 = require("../src/prisma/client");
const jwt_1 = require("../src/auth/jwt");
const adminUser = { id: 'admin-test-1', email: 'admin@test.local', name: 'Admin Test', role: 'admin', passwordHash: 'x' };
(0, vitest_1.beforeAll)(async () => {
    // Ensure admin exists (idempotent)
    await client_1.prisma.user.upsert({ where: { email: adminUser.email }, update: {}, create: adminUser });
});
(0, vitest_1.describe)('Admin Metrics Endpoints', () => {
    const token = (0, jwt_1.signUser)(adminUser);
    (0, vitest_1.it)('returns overview metrics', async () => {
        const res = await (0, supertest_1.default)(server_1.app).get('/api/admin/metrics/overview').set('Authorization', `Bearer ${token}`);
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(res.body.overview).toHaveProperty('studentsTotal');
    });
    (0, vitest_1.it)('returns risk trend', async () => {
        const res = await (0, supertest_1.default)(server_1.app).get('/api/admin/metrics/risk-trend?days=10').set('Authorization', `Bearer ${token}`);
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(Array.isArray(res.body.trend)).toBe(true);
    });
    (0, vitest_1.it)('returns interventions effectiveness', async () => {
        const res = await (0, supertest_1.default)(server_1.app).get('/api/admin/metrics/interventions/effectiveness').set('Authorization', `Bearer ${token}`);
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(res.body.effectiveness).toHaveProperty('completionRate');
    });
});
