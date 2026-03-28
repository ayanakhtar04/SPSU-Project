"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const supertest_1 = __importDefault(require("supertest"));
const vitest_1 = require("vitest");
const server_1 = require("../src/server");
const client_1 = require("../src/prisma/client");
// Use unique email each run
const uniqueEmail = `mentor_${Date.now()}@example.com`;
(0, vitest_1.describe)('Mentor signup smoke', () => {
    const app = (0, server_1.createServer)();
    (0, vitest_1.afterAll)(async () => {
        await client_1.prisma.user.deleteMany({ where: { email: uniqueEmail } });
        await client_1.prisma.$disconnect();
    });
    (0, vitest_1.it)('signs up a mentor and returns token', async () => {
        const res = await (0, supertest_1.default)(app)
            .post('/api/auth/mentor/signup')
            .send({ name: 'Test Mentor', email: uniqueEmail, password: 'Password123!' });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(res.body.token).toBeTruthy();
        (0, vitest_1.expect)(res.body.user?.role).toBe('mentor');
    });
});
