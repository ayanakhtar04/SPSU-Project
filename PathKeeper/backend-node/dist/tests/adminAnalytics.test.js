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
const adminUser = { id: 'admin-analytics', email: 'admin-analytics@test.local', name: 'AA', role: 'admin', passwordHash: 'x' };
(0, vitest_1.beforeAll)(async () => {
    await client_1.prisma.user.upsert({ where: { email: adminUser.email }, update: {}, create: adminUser });
    // seed some students to make metrics non-empty
    for (let i = 0; i < 3; i++) {
        await client_1.prisma.student.upsert({
            where: { email: `metric_student_${i}@example.com` },
            update: {},
            create: { id: `metric-s-${i}`, email: `metric_student_${i}@example.com`, name: `Metric Student ${i}`, studentCode: `MS${i}`, passwordHash: '', riskScore: Math.random(), createdAt: new Date() }
        });
    }
});
(0, vitest_1.describe)('Admin Analytics Metrics', () => {
    const token = (0, jwt_1.signUser)(adminUser);
    (0, vitest_1.it)('GET /api/admin/metrics/overview returns summary numbers', async () => {
        const res = await (0, supertest_1.default)(server_1.app).get('/api/admin/metrics/overview').set('Authorization', `Bearer ${token}`);
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(res.body.overview).toBeDefined();
        (0, vitest_1.expect)(typeof res.body.overview.studentsTotal).toBe('number');
    });
    (0, vitest_1.it)('GET /api/admin/metrics/risk-trend returns array (possibly empty)', async () => {
        const res = await (0, supertest_1.default)(server_1.app).get('/api/admin/metrics/risk-trend').set('Authorization', `Bearer ${token}`);
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(Array.isArray(res.body.trend)).toBe(true);
        if (res.body.trend.length) {
            (0, vitest_1.expect)(res.body.trend[0]).toHaveProperty('date');
            (0, vitest_1.expect)(res.body.trend[0]).toHaveProperty('avgRisk');
        }
    });
    (0, vitest_1.it)('GET /api/admin/metrics/interventions/effectiveness returns structure', async () => {
        const res = await (0, supertest_1.default)(server_1.app).get('/api/admin/metrics/interventions/effectiveness').set('Authorization', `Bearer ${token}`);
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(res.body.effectiveness).toBeDefined();
        (0, vitest_1.expect)(res.body.effectiveness).toHaveProperty('totals');
    });
});
