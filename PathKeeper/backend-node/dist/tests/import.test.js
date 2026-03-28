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
function unique(base) { return base + Math.floor(Math.random() * 1e6).toString(); }
async function ensureAdmin() {
    const email = 'admin@pathkeepers.local';
    const admin = await client_1.prisma.user.findUnique({ where: { email } });
    if (!admin) {
        await client_1.prisma.user.create({
            data: {
                id: crypto_1.default.randomUUID(),
                email,
                name: 'Platform Admin',
                role: 'admin',
                passwordHash: await bcryptjs_1.default.hash('Admin@123', 10)
            }
        });
    }
}
async function createCounselor(email) {
    await client_1.prisma.user.create({
        data: {
            id: crypto_1.default.randomUUID(),
            email,
            name: 'Counselor Temp',
            role: 'counselor',
            passwordHash: await bcryptjs_1.default.hash('Mentor@123', 10)
        }
    });
}
(0, vitest_1.describe)('Student import', () => {
    let adminToken;
    let counselorToken;
    let csv;
    const counselorEmail = `counselor.import.${Date.now()}@example.edu`;
    (0, vitest_1.beforeAll)(async () => {
        await ensureAdmin();
        await createCounselor(counselorEmail);
        const code = unique('BULK');
        const email = `new.student+${code}@example.edu`;
        csv = `studentCode,name,email,program,year,riskScore\n${code},New Student,${email},B.Tech IT,1,0.45`;
        const adminLogin = await (0, supertest_1.default)(server_1.app).post('/api/auth/login').send({ email: 'admin@pathkeepers.local', password: 'Admin@123' });
        adminToken = adminLogin.body.token;
        const counselorLogin = await (0, supertest_1.default)(server_1.app).post('/api/auth/login').send({ email: counselorEmail, password: 'Mentor@123' });
        counselorToken = counselorLogin.body.token;
        (0, vitest_1.expect)(counselorToken).toBeDefined();
    });
    (0, vitest_1.it)('dryRun import returns counts without creating', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .post('/api/students/import')
            .set('Authorization', `Bearer ${adminToken}`)
            .field('dryRun', 'true')
            .attach('file', Buffer.from(csv), { filename: 'students.csv', contentType: 'text/csv' });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.dryRun).toBe(true);
        (0, vitest_1.expect)(res.body.counts.valid).toBe(1);
        (0, vitest_1.expect)(res.body.counts.created).toBe(0);
    });
    (0, vitest_1.it)('real import creates student', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .post('/api/students/import')
            .set('Authorization', `Bearer ${adminToken}`)
            .field('dryRun', 'false')
            .attach('file', Buffer.from(csv), { filename: 'students.csv', contentType: 'text/csv' });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.dryRun).toBe(false);
        (0, vitest_1.expect)(res.body.counts.created).toBe(1);
    });
    (0, vitest_1.it)('non-admin cannot import', async () => {
        const res = await (0, supertest_1.default)(server_1.app)
            .post('/api/students/import')
            .set('Authorization', `Bearer ${counselorToken}`)
            .field('dryRun', 'true')
            .attach('file', Buffer.from(csv), { filename: 'students.csv', contentType: 'text/csv' });
        (0, vitest_1.expect)(res.status).toBe(403);
    });
});
