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
function makeCSV(opts) {
    // Purposely omit riskScore when not provided to trigger inference
    const base = 'studentCode,name,email,program,year,attendancePercent,cgpa,assignmentsCompleted,assignmentsTotal,subjects,mentorAcademicNote,riskScore';
    const row = [
        opts.code,
        'Risk Import Student',
        `risk.import.${opts.code}@example.edu`,
        'B.Tech CSE',
        '2',
        '72', // attendance
        '6.5', // cgpa
        '3', // assignmentsCompleted
        '8', // assignmentsTotal
        'Math;Physics;Chemistry',
        'Student struggling with math assignments',
        opts.riskScore ?? ''
    ].join(',');
    return base + '\n' + row;
}
async function createActiveConfig() {
    // Raw SQL ensure table + insert active config if missing
    await client_1.prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "RiskModelConfig" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "weights" TEXT NOT NULL,
    "thresholds" TEXT NOT NULL,
    "active" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME
  )`);
    const rows = await client_1.prisma.$queryRawUnsafe("SELECT * FROM 'RiskModelConfig' WHERE active = 1 ORDER BY createdAt DESC LIMIT 1");
    if (!rows.length) {
        const id = crypto_1.default.randomUUID();
        await client_1.prisma.$executeRawUnsafe("INSERT INTO 'RiskModelConfig'(id, version, weights, thresholds, active, createdAt) VALUES(?, 1, ?, ?, 1, CURRENT_TIMESTAMP)", id, JSON.stringify({ attendance: 0.4, gpa: 0.3, assignments: 0.2, notes: 0.1 }), JSON.stringify({ high: 0.7, medium: 0.4 }));
    }
}
(0, vitest_1.describe)('Student import with academic metrics & risk inference', () => {
    let adminToken;
    const code = 'ACAD' + Math.floor(Math.random() * 1e6).toString();
    let inferredScore;
    (0, vitest_1.beforeAll)(async () => {
        await ensureAdmin();
        await createActiveConfig();
        const adminLogin = await (0, supertest_1.default)(server_1.app).post('/api/auth/login').send({ email: 'admin@pathkeepers.local', password: 'Admin@123' });
        adminToken = adminLogin.body.token;
    });
    (0, vitest_1.it)('dryRun infers riskScore from academics when missing', async () => {
        const csv = makeCSV({ code });
        const res = await (0, supertest_1.default)(server_1.app)
            .post('/api/students/import')
            .set('Authorization', `Bearer ${adminToken}`)
            .field('dryRun', 'true')
            .attach('file', Buffer.from(csv), { filename: 'students_acad.csv', contentType: 'text/csv' });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.dryRun).toBe(true);
        (0, vitest_1.expect)(res.body.rows[0].riskScore).toBeDefined();
        inferredScore = res.body.rows[0].riskScore;
        (0, vitest_1.expect)(typeof inferredScore).toBe('number');
    });
    (0, vitest_1.it)('real import persists inferred risk and academic metrics', async () => {
        const csv = makeCSV({ code });
        const res = await (0, supertest_1.default)(server_1.app)
            .post('/api/students/import')
            .set('Authorization', `Bearer ${adminToken}`)
            .field('dryRun', 'false')
            .attach('file', Buffer.from(csv), { filename: 'students_acad.csv', contentType: 'text/csv' });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.dryRun).toBe(false);
        (0, vitest_1.expect)(res.body.counts.created).toBe(1);
        // Fetch student list and assert riskScore present
        const list = await client_1.prisma.student.findMany({ where: { studentCode: code } });
        (0, vitest_1.expect)(list.length).toBe(1);
        const student = list[0];
        (0, vitest_1.expect)(student.riskScore).toBeDefined();
        if (inferredScore != null) {
            // difference tolerance due to floating rounding
            (0, vitest_1.expect)(Math.abs(student.riskScore - inferredScore)).toBeLessThan(0.0001);
        }
        // Academic columns existence (raw query PRAGMA to confirm columns added)
        const pragma = await client_1.prisma.$queryRawUnsafe("PRAGMA table_info('Student')");
        const names = pragma.map(c => c.name);
        for (const col of ['attendancePercent', 'cgpa', 'assignmentsCompleted', 'assignmentsTotal', 'subjectsJson', 'mentorAcademicNote', 'lastAcademicUpdate']) {
            (0, vitest_1.expect)(names).toContain(col);
        }
    });
});
