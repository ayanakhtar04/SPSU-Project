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
const adminUser = { id: 'admin-test-2', email: 'admin2@test.local', name: 'Admin2', role: 'admin', passwordHash: 'x' };
(0, vitest_1.beforeAll)(async () => {
    await client_1.prisma.user.upsert({ where: { email: adminUser.email }, update: {}, create: adminUser });
});
(0, vitest_1.describe)('Risk Model Config', () => {
    const token = (0, jwt_1.signUser)(adminUser);
    (0, vitest_1.it)('GET returns a config (auto-created if missing)', async () => {
        const res = await (0, supertest_1.default)(server_1.app).get('/api/admin/config/risk-model').set('Authorization', `Bearer ${token}`);
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(res.body.config).toHaveProperty('weights');
    });
    (0, vitest_1.it)('PUT updates and versions config', async () => {
        const res = await (0, supertest_1.default)(server_1.app).put('/api/admin/config/risk-model')
            .set('Authorization', `Bearer ${token}`)
            .send({ weights: { attendance: 0.25, gpa: 0.45, assignments: 0.2, notes: 0.1 }, thresholds: { high: 0.75, medium: 0.5 } });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(res.body.config.weights.gpa).toBe(0.45);
    });
});
(0, vitest_1.describe)('Notify & Assist', () => {
    const token = (0, jwt_1.signUser)(adminUser);
    (0, vitest_1.it)('AI draft endpoint returns draft', async () => {
        const res = await (0, supertest_1.default)(server_1.app).post('/api/assist/draft').set('Authorization', `Bearer ${token}`).send({ contextType: 'outreach', tone: 'supportive' });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(typeof res.body.draft).toBe('string');
    });
    (0, vitest_1.it)('Notify validates missing recipients', async () => {
        const res = await (0, supertest_1.default)(server_1.app).post('/api/notify').set('Authorization', `Bearer ${token}`).send({ channel: 'email', body: 'Hello' });
        (0, vitest_1.expect)(res.status).toBe(400);
    });
});
