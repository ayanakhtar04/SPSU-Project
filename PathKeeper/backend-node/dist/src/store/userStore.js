"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.userStore = void 0;
const client_1 = require("../prisma/client");
class PrismaUserStore {
    async getByEmail(email) {
        const u = await client_1.prisma.user.findUnique({ where: { email } });
        return u ? this.map(u) : undefined;
    }
    async list(opts = {}) {
        const { skip = 0, take = 50, search, role } = opts;
        const where = {};
        if (search) {
            where.OR = [
                { name: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } }
            ];
        }
        if (role)
            where.role = role;
        const [rows, total] = await Promise.all([
            client_1.prisma.user.findMany({ where, orderBy: { createdAt: 'asc' }, skip, take }),
            client_1.prisma.user.count({ where })
        ]);
        return { users: rows.map(this.map), total };
    }
    async add(user) {
        const created = await client_1.prisma.user.create({
            data: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role,
                passwordHash: user.passwordHash
            }
        });
        return this.map(created);
    }
    async getById(id) {
        const u = await client_1.prisma.user.findUnique({ where: { id } });
        return u ? this.map(u) : undefined;
    }
    async delete(id) {
        await client_1.prisma.user.delete({ where: { id } });
    }
    async updatePassword(id, passwordHash) {
        await client_1.prisma.user.update({ where: { id }, data: { passwordHash } });
    }
    async updateRole(id, role) {
        await client_1.prisma.user.update({ where: { id }, data: { role } });
    }
    async updateProfile(id, data) {
        const patch = {};
        if (data.name !== undefined)
            patch.name = data.name;
        if (data.email !== undefined)
            patch.email = data.email;
        if (Object.keys(patch).length === 0) {
            // No-op: return current user
            const current = await client_1.prisma.user.findUnique({ where: { id } });
            if (!current)
                throw new Error('User not found');
            return this.map(current);
        }
        const updated = await client_1.prisma.user.update({ where: { id }, data: patch });
        return this.map(updated);
    }
    map(db) {
        return {
            id: db.id,
            email: db.email,
            name: db.name,
            role: db.role,
            passwordHash: db.passwordHash,
            createdAt: db.createdAt
        };
    }
}
exports.userStore = new PrismaUserStore();
