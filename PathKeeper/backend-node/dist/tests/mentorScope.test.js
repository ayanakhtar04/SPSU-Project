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
let mentorAToken;
let mentorAId;
let mentorBToken;
let mentorBId;
async function createMentor(email, password) {
    const user = await client_1.prisma.user.create({ data: { id: crypto_1.default.randomUUID(), email, name: email.split('@')[0], role: 'mentor', passwordHash: await bcryptjs_1.default.hash(password, 10) } });
    const login = await (0, supertest_1.default)(server_1.app).post('/api/auth/teacher/login').send({ email, password }).expect(200);
    return { token: login.body.token, id: user.id };
}
(0, vitest_1.describe)('Mentor scoping in /api/students', () => {
    (0, vitest_1.beforeAll)(async () => {
        // Use fresh mentors each run to avoid cross-test contamination
        const mA = await createMentor(`mentor.scope.a.${Date.now()}@example.edu`, 'MentorA@123');
        mentorAToken = mA.token;
        mentorAId = mA.id;
        const mB = await createMentor(`mentor.scope.b.${Date.now()}@example.edu`, 'MentorB@123');
        mentorBToken = mB.token;
        mentorBId = mB.id;
        // Seed students explicitly assigned to each mentor
        const stuA = await client_1.prisma.student.create({ data: { id: crypto_1.default.randomUUID(), studentCode: 'MSCOPA_' + Date.now(), name: 'Mentor A Student', email: `mscopa.${Date.now()}@example.edu`, mentorId: mentorAId } });
        const stuB = await client_1.prisma.student.create({ data: { id: crypto_1.default.randomUUID(), studentCode: 'MSCOPB_' + (Date.now() + 1), name: 'Mentor B Student', email: `mscopb.${Date.now()}@example.edu`, mentorId: mentorBId } });
        // Unassigned student (should NOT appear for mentors now that strict filtering applied)
        await client_1.prisma.student.create({ data: { id: crypto_1.default.randomUUID(), studentCode: 'MSCOPU_' + (Date.now() + 2), name: 'Unassigned Student', email: `mscupu.${Date.now()}@example.edu` } });
        // Keep created references to avoid TS unused variable removal (optional)
        if (!stuA || !stuB)
            throw new Error('Seeding failed');
    });
    (0, vitest_1.it)('mentor A only sees students assigned to them', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .get('/api/students?page=1&pageSize=50')
            .set('Authorization', `Bearer ${mentorAToken}`)
            .expect(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        const data = res.body.data;
        (0, vitest_1.expect)(data.length).toBeGreaterThan(0);
        data.forEach(s => {
            (0, vitest_1.expect)(s.mentorId).toBe(mentorAId);
        });
    });
    (0, vitest_1.it)('mentor B only sees students assigned to them', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .get('/api/students?page=1&pageSize=50')
            .set('Authorization', `Bearer ${mentorBToken}`)
            .expect(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        const data = res.body.data;
        (0, vitest_1.expect)(data.length).toBeGreaterThan(0);
        data.forEach(s => {
            (0, vitest_1.expect)(s.mentorId).toBe(mentorBId);
        });
    });
});
