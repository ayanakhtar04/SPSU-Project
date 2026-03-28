"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const supertest_1 = __importDefault(require("supertest"));
const server_1 = require("../src/server");
const client_1 = require("../src/prisma/client");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const crypto_1 = __importDefault(require("crypto"));
// Minimal integration tests for student listing and detail
let token;
let firstStudentId;
(0, vitest_1.describe)('Students API', () => {
    (0, vitest_1.beforeAll)(async () => {
        // Ensure at least one user and one student exist
        const adminEmail = 'admin@pathkeepers.local';
        let admin = await client_1.prisma.user.findUnique({ where: { email: adminEmail } });
        if (!admin) {
            admin = await client_1.prisma.user.create({
                data: {
                    id: crypto_1.default.randomUUID(),
                    email: adminEmail,
                    name: 'Platform Admin',
                    role: 'admin',
                    passwordHash: await bcryptjs_1.default.hash('Admin@123', 10)
                }
            });
        }
        const studentCount = await client_1.prisma.student.count();
        if (studentCount === 0) {
            await client_1.prisma.student.create({
                data: {
                    id: crypto_1.default.randomUUID(),
                    studentCode: 'TST1000',
                    name: 'Test Student',
                    email: 'test.student@example.edu',
                    riskScore: 0.5
                }
            });
        }
        const loginRes = await (0, supertest_1.default)(server_1.app)
            .post('/api/auth/login')
            .send({ email: adminEmail, password: 'Admin@123' })
            .expect(200);
        token = loginRes.body.token;
    });
    (0, vitest_1.it)('lists students', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .get('/api/students')
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(Array.isArray(res.body.data)).toBe(true);
        if (res.body.data.length) {
            firstStudentId = res.body.data[0].id;
        }
    });
    (0, vitest_1.it)('fetches student detail', async () => {
        if (!firstStudentId) {
            const list = await (0, supertest_1.default)(server_1.app)
                .get('/api/students')
                .set('Authorization', `Bearer ${token}`)
                .expect(200);
            firstStudentId = list.body.data[0]?.id;
        }
        if (!firstStudentId)
            return; // Skip if still no student
        const res = await (0, supertest_1.default)(server_1.app)
            .get(`/api/students/${firstStudentId}`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(res.body.student.id).toBe(firstStudentId);
    });
    (0, vitest_1.it)('returns 404 for unknown student', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .get('/api/students/non-existent-id')
            .set('Authorization', `Bearer ${token}`)
            .expect(404);
        (0, vitest_1.expect)(res.body.ok).toBe(false);
    });
});
