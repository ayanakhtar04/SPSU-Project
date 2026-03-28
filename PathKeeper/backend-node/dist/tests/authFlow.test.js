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
const basePassword = 'TestPass123!';
const initialEmail = `auth.user.${Date.now()}@test.local`;
let currentEmail = initialEmail; // track email after updates
(0, vitest_1.beforeAll)(async () => {
    const hash = await bcryptjs_1.default.hash(basePassword, 10);
    await client_1.prisma.user.create({ data: { id: `authu_${Date.now()}`, email: initialEmail, name: 'Auth User', role: 'mentor', passwordHash: hash } });
});
(0, vitest_1.describe)('Auth Flow', () => {
    let token;
    (0, vitest_1.it)('login success returns token', async () => {
        const res = await (0, supertest_1.default)(server_1.app).post('/api/auth/login').send({ email: currentEmail, password: basePassword });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(res.body.token).toBeDefined();
        token = res.body.token;
    });
    (0, vitest_1.it)('login failure wrong password', async () => {
        const res = await (0, supertest_1.default)(server_1.app).post('/api/auth/login').send({ email: currentEmail, password: 'WrongPass!' });
        (0, vitest_1.expect)(res.status).toBe(401);
    });
    (0, vitest_1.it)('/auth/me returns profile', async () => {
        const res = await (0, supertest_1.default)(server_1.app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.user.email).toBe(currentEmail);
    });
    (0, vitest_1.it)('PATCH /auth/me updates name', async () => {
        const res = await (0, supertest_1.default)(server_1.app).patch('/api/auth/me').set('Authorization', `Bearer ${token}`).send({ name: 'Updated Name' });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.user.name).toBe('Updated Name');
        (0, vitest_1.expect)(res.body.requireRelogin).toBe(false);
    });
    (0, vitest_1.it)('PATCH /auth/me changing email sets requireRelogin', async () => {
        const newEmail = `changed.${Date.now()}@test.local`;
        const res = await (0, supertest_1.default)(server_1.app).patch('/api/auth/me').set('Authorization', `Bearer ${token}`).send({ email: newEmail });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.user.email).toBe(newEmail);
        (0, vitest_1.expect)(res.body.requireRelogin).toBe(true);
        currentEmail = newEmail; // update tracked email
    });
    let newPassword = 'NewPass456!';
    (0, vitest_1.it)('rejects short new password', async () => {
        const res = await (0, supertest_1.default)(server_1.app).post('/api/auth/me/password').set('Authorization', `Bearer ${token}`).send({ currentPassword: basePassword, newPassword: 'short' });
        (0, vitest_1.expect)(res.status).toBe(400);
    });
    (0, vitest_1.it)('changes password successfully', async () => {
        const res = await (0, supertest_1.default)(server_1.app).post('/api/auth/me/password').set('Authorization', `Bearer ${token}`).send({ currentPassword: basePassword, newPassword: newPassword });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.requireRelogin).toBe(true);
    });
    (0, vitest_1.it)('login with old password fails', async () => {
        const res = await (0, supertest_1.default)(server_1.app).post('/api/auth/login').send({ email: currentEmail, password: basePassword });
        (0, vitest_1.expect)(res.status).toBe(401);
    });
    (0, vitest_1.it)('login with new password succeeds', async () => {
        const res = await (0, supertest_1.default)(server_1.app).post('/api/auth/login').send({ email: currentEmail, password: newPassword });
        (0, vitest_1.expect)(res.status).toBe(200);
    });
});
