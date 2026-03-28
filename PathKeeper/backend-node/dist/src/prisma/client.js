"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prisma = void 0;
const client_1 = require("@prisma/client");
// Singleton pattern to avoid creating multiple Prisma instances in dev (watch mode)
const globalForPrisma = global;
exports.prisma = globalForPrisma.prisma ||
    new client_1.PrismaClient({
        log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']
    });
if (process.env.NODE_ENV === 'development') {
    globalForPrisma.prisma = exports.prisma;
}
