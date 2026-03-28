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
// Tests for the /api/auth/student/me endpoint (viewer role)
let studentToken;
let studentId;
(0, vitest_1.describe)('Student self endpoint', () => {
    (0, vitest_1.beforeAll)(async () => {
        // Ensure a student with password exists
        const email = 'selftest.student@example.edu';
        let student = await client_1.prisma.student.findUnique({ where: { email } });
        if (!student) {
            student = await client_1.prisma.student.create({
                data: {
                    id: crypto_1.default.randomUUID(),
                    studentCode: 'SELF1001',
                    name: 'Self Test Student',
                    email,
                    passwordHash: await bcryptjs_1.default.hash('Student@123', 10),
                    riskScore: 0.42
                }
            });
        }
        else if (!student.passwordHash) {
            await client_1.prisma.student.update({ where: { id: student.id }, data: { passwordHash: await bcryptjs_1.default.hash('Student@123', 10) } });
        }
        const loginRes = await (0, supertest_1.default)(server_1.app)
            .post('/api/auth/student/login')
            .send({ email, password: 'Student@123' })
            .expect(200);
        studentToken = loginRes.body.token;
        studentId = loginRes.body.student.id;
    });
    (0, vitest_1.it)('returns self student data with risk tier', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .get('/api/auth/student/me')
            .set('Authorization', `Bearer ${studentToken}`)
            .expect(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(res.body.student.id).toBe(studentId);
        (0, vitest_1.expect)(res.body.student).toHaveProperty('riskScore');
        (0, vitest_1.expect)(['high', 'medium', 'low', 'unknown']).toContain(res.body.student.riskTier);
    });
    (0, vitest_1.it)('rejects missing auth header', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .get('/api/auth/student/me')
            .expect(401);
        (0, vitest_1.expect)(res.body.ok).toBe(false);
    });
});
