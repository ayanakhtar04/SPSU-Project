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
let adminToken;
async function ensureAdmin() {
    const email = 'admin.importval@pathkeepers.local';
    let user = await client_1.prisma.user.findUnique({ where: { email } });
    if (!user) {
        user = await client_1.prisma.user.create({ data: { id: crypto_1.default.randomUUID(), email, name: 'Import Admin', role: 'admin', passwordHash: await bcryptjs_1.default.hash('Admin@123', 10) } });
    }
    const login = await (0, supertest_1.default)(server_1.app).post('/api/auth/login').send({ email, password: 'Admin@123' }).expect(200);
    adminToken = login.body.token;
}
(0, vitest_1.describe)('CSV Import validation', () => {
    (0, vitest_1.beforeAll)(async () => { await ensureAdmin(); });
    (0, vitest_1.it)('detects duplicate email and invalid year/riskScore', async () => {
        const csv = [
            'studentCode,name,email,program,year,riskScore',
            'DUP1001,Alpha,dup.email@example.edu,B.Tech,2,0.5',
            'DUP1002,Beta,dup.email@example.edu,B.Tech,99,1.2',
            'DUP1001,Gamma,third.email@example.edu,B.Tech,-1,-0.1'
        ].join('\n');
        const res = await (0, supertest_1.default)(server_1.app)
            .post('/api/students/import')
            .set('Authorization', `Bearer ${adminToken}`)
            .set('Content-Type', 'text/csv')
            .send(csv)
            .expect(200);
        (0, vitest_1.expect)(res.body.counts.total).toBe(3);
        (0, vitest_1.expect)(res.body.errors.length).toBeGreaterThan(0);
        // Ensure duplicate and invalid markers present
        const messages = res.body.errors.map((e) => e.error);
        (0, vitest_1.expect)(messages.some((m) => m.includes('Duplicate email'))).toBe(true);
        (0, vitest_1.expect)(messages.some((m) => m.includes('Duplicate studentCode'))).toBe(true);
        (0, vitest_1.expect)(messages.some((m) => m.includes('Invalid year'))).toBe(true);
        (0, vitest_1.expect)(messages.some((m) => m.includes('Invalid riskScore'))).toBe(true);
    });
});
