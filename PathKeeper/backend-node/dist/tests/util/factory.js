"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createUser = createUser;
exports.createStudent = createStudent;
const client_1 = require("../../src/prisma/client");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const crypto_1 = __importDefault(require("crypto"));
async function createUser(opts) {
    const email = opts.email || `${opts.role}.${Date.now()}@example.edu`;
    const password = opts.password || 'Passw0rd@123';
    const user = await client_1.prisma.user.create({
        data: {
            id: crypto_1.default.randomUUID(),
            email,
            name: opts.name || email.split('@')[0],
            role: opts.role,
            passwordHash: await bcryptjs_1.default.hash(password, 10)
        }
    });
    return { user, password };
}
async function createStudent(opts) {
    const stu = await client_1.prisma.student.create({
        data: {
            id: crypto_1.default.randomUUID(),
            studentCode: 'STU_' + crypto_1.default.randomUUID().slice(0, 8),
            name: 'Student ' + Date.now(),
            email: `student.${Date.now()}_${Math.floor(Math.random() * 1e5)}@example.edu`,
            mentorId: opts.mentorId || null,
            riskScore: opts.riskScore ?? null,
            lastRiskUpdated: opts.riskScore != null ? new Date() : null
        }
    });
    return stu;
}
