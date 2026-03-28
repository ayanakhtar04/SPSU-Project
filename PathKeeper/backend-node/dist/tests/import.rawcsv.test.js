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
async function ensureAdminUnified() {
    const email = 'admin@pathkeepers.local';
    let admin = await client_1.prisma.user.findUnique({ where: { email } });
    if (!admin) {
        admin = await client_1.prisma.user.create({
            data: {
                id: crypto_1.default.randomUUID(),
                email,
                name: 'Platform Admin',
                role: 'admin',
                passwordHash: await bcryptjs_1.default.hash('Admin@123', 10)
            }
        });
    }
    return { email, password: 'Admin@123' };
}
async function getAdminToken(app) {
    const { email, password } = await ensureAdminUnified();
    const res = await (0, supertest_1.default)(app)
        .post('/api/auth/login')
        .send({ email, password });
    return res.body.token;
}
function unique(codeBase) {
    return codeBase + Math.floor(Math.random() * 1e6).toString();
}
(0, vitest_1.describe)('Raw text/csv import fallback', () => {
    const app = (0, server_1.createServer)();
    (0, vitest_1.it)('accepts raw text/csv body in dryRun (default) mode', async () => {
        const token = await getAdminToken(app);
        const c1 = unique('S9001');
        const c2 = unique('S9002');
        const csv = `studentCode,name,email,program,year\n${c1},Test User 1,testuser1+${c1}@example.com,Science,1\n${c2},Test User 2,testuser2+${c2}@example.com,Arts,2`;
        const res = await (0, supertest_1.default)(app)
            .post('/api/students/import')
            .set('Authorization', `Bearer ${token}`)
            .set('Content-Type', 'text/csv')
            .send(csv);
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(res.body.dryRun).toBe(true);
        (0, vitest_1.expect)(res.body.counts.total).toBe(2);
        (0, vitest_1.expect)(res.body.errors.length).toBe(0);
    });
    (0, vitest_1.it)('persists when dryRun=false via query param', async () => {
        const token = await getAdminToken(app);
        const c = unique('S9101');
        const csv = `studentCode,name,email,program,year\n${c},Real User 1,realuser1+${c}@example.com,Science,1`;
        const res = await (0, supertest_1.default)(app)
            .post('/api/students/import?dryRun=false')
            .set('Authorization', `Bearer ${token}`)
            .set('Content-Type', 'text/csv')
            .send(csv);
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(res.body.dryRun).toBe(false);
        (0, vitest_1.expect)(res.body.counts.created).toBe(1);
        const student = await client_1.prisma.student.findFirst({ where: { studentCode: c } });
        (0, vitest_1.expect)(student).not.toBeNull();
    });
});
