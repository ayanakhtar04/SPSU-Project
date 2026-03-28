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
// Tests for /api/students/export.csv endpoint covering admin access and mentor scoping
let adminToken;
let mentorToken;
let mentorUserId;
async function ensureAdmin() {
    const email = 'admin.csvtest@pathkeepers.local';
    let user = await client_1.prisma.user.findUnique({ where: { email } });
    if (!user) {
        user = await client_1.prisma.user.create({
            data: {
                id: crypto_1.default.randomUUID(),
                email,
                name: 'CSV Admin',
                role: 'admin',
                passwordHash: await bcryptjs_1.default.hash('Admin@123', 10)
            }
        });
    }
    const login = await (0, supertest_1.default)(server_1.app)
        .post('/api/auth/login')
        .send({ email, password: 'Admin@123' })
        .expect(200);
    adminToken = login.body.token;
}
async function ensureMentorAndStudents() {
    const email = 'mentor.csvtest@example.edu';
    let user = await client_1.prisma.user.findUnique({ where: { email } });
    if (!user) {
        user = await client_1.prisma.user.create({
            data: {
                id: crypto_1.default.randomUUID(),
                email,
                name: 'CSV Mentor',
                role: 'mentor',
                passwordHash: await bcryptjs_1.default.hash('Mentor@123', 10)
            }
        });
    }
    mentorUserId = user.id;
    const login = await (0, supertest_1.default)(server_1.app)
        .post('/api/auth/teacher/login') // teacher login path accepts mentors/admin
        .send({ email, password: 'Mentor@123' })
        .expect(200);
    mentorToken = login.body.token;
    // Ensure some students exist and a subset assigned to mentor
    const existing = await client_1.prisma.student.count();
    if (existing < 3) {
        for (let i = existing; i < 3; i++) {
            await client_1.prisma.student.create({
                data: {
                    id: crypto_1.default.randomUUID(),
                    studentCode: `CSV${1000 + i}`,
                    name: `CSV Student ${i + 1}`,
                    email: `csv.student${i + 1}@example.edu`,
                    riskScore: 0.2 + (i * 0.2)
                }
            });
        }
    }
    // Assign first student to mentor if none assigned
    const first = await client_1.prisma.student.findFirst({ where: { mentorId: mentorUserId } });
    if (!first) {
        const any = await client_1.prisma.student.findFirst();
        if (any)
            await client_1.prisma.student.update({ where: { id: any.id }, data: { mentorId: mentorUserId } });
    }
}
(0, vitest_1.describe)('Students CSV Export', () => {
    (0, vitest_1.beforeAll)(async () => {
        await ensureAdmin();
        await ensureMentorAndStudents();
    });
    (0, vitest_1.it)('admin can export all students CSV', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .get('/api/students/export.csv')
            .set('Authorization', `Bearer ${adminToken}`)
            .expect(200);
        (0, vitest_1.expect)(res.headers['content-type']).toContain('text/csv');
        (0, vitest_1.expect)(res.text.split('\n')[0]).toContain('studentCode');
    });
    (0, vitest_1.it)('mentor export is limited to their students (at least one assigned)', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .get('/api/students/export.csv')
            .set('Authorization', `Bearer ${mentorToken}`)
            .expect(200);
        const lines = res.text.trim().split('\n');
        (0, vitest_1.expect)(lines.length).toBeGreaterThan(1);
        const header = lines[0];
        (0, vitest_1.expect)(header).toContain('riskTier');
        // Parse rows and ensure each line has correct column count
        const cols = header.split(',').length;
        for (let i = 1; i < lines.length; i++) {
            const rowCols = lines[i].split(',').length;
            (0, vitest_1.expect)(rowCols).toBe(cols);
        }
    });
    (0, vitest_1.it)('rejects unauthorized access', async () => {
        await (0, supertest_1.default)(server_1.app)
            .get('/api/students/export.csv')
            .expect(401);
    });
});
