"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.users = void 0;
exports.findUserByEmail = findUserByEmail;
const crypto_1 = __importDefault(require("crypto"));
// Simple in-memory user store for initial scaffolding only.
// This will be replaced by a real database layer in later phases.
const now = new Date();
exports.users = [
    {
        id: crypto_1.default.randomUUID(),
        email: 'admin@pathkeepers.local',
        name: 'Platform Admin',
        role: 'admin',
        // password: Admin@123 (seed)
        passwordHash: '$2a$10$8hKj1p.cq3TB4OxkHT6YpOivH0b3bNncX7Sn5BsMI9mqlJp7Yyn2G',
        createdAt: now
    }
];
function findUserByEmail(email) {
    return exports.users.find(u => u.email.toLowerCase() === email.toLowerCase());
}
