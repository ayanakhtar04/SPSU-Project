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
let counselorToken;
let foreignStudentId;
let ownedStudentId;
const counselorEmail = `counselor.scope.${Date.now()}@example.edu`;
const counselorPassword = 'Couns3lor@123';
async function seedData() {
    // Create counselor user (role=counselor)
    await client_1.prisma.user.create({
        data: {
            id: crypto_1.default.randomUUID(),
            email: counselorEmail,
            name: 'Scope Counselor',
            role: 'counselor',
            passwordHash: await bcryptjs_1.default.hash(counselorPassword, 10)
        }
    });
    // Create owned + foreign students
    const owned = await client_1.prisma.student.create({
        data: {
            id: crypto_1.default.randomUUID(),
            studentCode: 'SCOPEDOWNED_' + Date.now(),
            name: 'Scope Owned',
            email: `scope.owned.${Date.now()}@example.edu`,
            mentorId: (await client_1.prisma.user.findUnique({ where: { email: counselorEmail } })).id
        }
    });
    const foreign = await client_1.prisma.student.create({
        data: {
            id: crypto_1.default.randomUUID(),
            studentCode: 'SCOPEFOREIGN_' + Date.now(),
            name: 'Scope Foreign',
            email: `scope.foreign.${Date.now()}@example.edu`
        }
    });
    ownedStudentId = owned.id;
    foreignStudentId = foreign.id;
}
(0, vitest_1.describe)('Counselor scoping', () => {
    (0, vitest_1.beforeAll)(async () => {
        await seedData();
        const login = await (0, supertest_1.default)(server_1.app)
            .post('/api/auth/login')
            .send({ email: counselorEmail, password: counselorPassword })
            .expect(200);
        counselorToken = login.body.token;
    });
    (0, vitest_1.it)('lists only owned students for counselor', async () => {
        const list = await (0, supertest_1.default)(server_1.app)
            .get('/api/students?pageSize=200')
            .set('Authorization', `Bearer ${counselorToken}`)
            .expect(200);
        const all = list.body.data;
        // Ensure at least one owned present and none unowned appear
        (0, vitest_1.expect)(all.some((s) => s.id === ownedStudentId)).toBe(true);
        (0, vitest_1.expect)(all.some((s) => s.id === foreignStudentId)).toBe(false);
    });
    (0, vitest_1.it)('forbids access to non-owned student detail', async () => {
        if (!foreignStudentId)
            throw new Error('missing foreign student');
        await (0, supertest_1.default)(server_1.app)
            .get(`/api/students/${foreignStudentId}`)
            .set('Authorization', `Bearer ${counselorToken}`)
            .expect(403);
    });
});
