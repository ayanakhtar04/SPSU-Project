"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const client_1 = require("./prisma/client");
const middleware_1 = require("./auth/middleware");
const roles_1 = require("./auth/roles");
const crypto_1 = __importDefault(require("crypto"));
// Because the Prisma schema currently does not successfully generate a RiskModelConfig model
// (JSON fields and relation backrefs pending), we provide a raw-SQL fallback implementation
// against a lightweight table. This keeps the API surface stable for tests and future upgrade.
const ensureTableSQL = `CREATE TABLE IF NOT EXISTS "RiskModelConfig" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "weights" TEXT NOT NULL,
  "thresholds" TEXT NOT NULL,
  "active" INTEGER NOT NULL DEFAULT 1,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME
)`;
async function ensureTable() {
    await client_1.prisma.$executeRawUnsafe(ensureTableSQL);
    // index for active lookups
    await client_1.prisma.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS "RiskModelConfig_active_idx" ON "RiskModelConfig" ("active")');
}
function parseRow(r) {
    return {
        id: r.id,
        version: r.version,
        weights: safeJSON(r.weights),
        thresholds: safeJSON(r.thresholds),
        active: !!r.active,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt
    };
}
function safeJSON(txt) {
    try {
        return JSON.parse(txt);
    }
    catch {
        return {};
    }
}
const riskConfigRouter = (0, express_1.Router)();
// GET /api/admin/config/risk-model  -> returns active config or default
riskConfigRouter.get('/admin/config/risk-model', middleware_1.authRequired, async (req, res) => {
    if (!(0, roles_1.isAdmin)(req.user?.role))
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    try {
        await ensureTable();
        const rows = await client_1.prisma.$queryRawUnsafe("SELECT * FROM 'RiskModelConfig' WHERE active = 1 ORDER BY createdAt DESC LIMIT 1");
        if (rows.length === 0) {
            // Create a default active row
            const id = crypto_1.default.randomUUID();
            const weights = JSON.stringify({ attendance: 0.3, gpa: 0.4, assignments: 0.2, notes: 0.1 });
            const thresholds = JSON.stringify({ high: 0.7, medium: 0.4 });
            await client_1.prisma.$executeRawUnsafe("INSERT INTO 'RiskModelConfig'(id, version, weights, thresholds, active, createdAt) VALUES(?, 1, ?, ?, 1, CURRENT_TIMESTAMP)", id, weights, thresholds);
            const inserted = await client_1.prisma.$queryRawUnsafe("SELECT * FROM 'RiskModelConfig' WHERE id = ?", id);
            return res.json({ ok: true, config: parseRow(inserted[0]) });
        }
        return res.json({ ok: true, config: parseRow(rows[0]) });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: 'Failed to load config', detail: e.message });
    }
});
// PUT /api/admin/config/risk-model  { weights, thresholds }
riskConfigRouter.put('/admin/config/risk-model', middleware_1.authRequired, async (req, res) => {
    if (!(0, roles_1.isAdmin)(req.user?.role))
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    const { weights, thresholds } = req.body || {};
    if (typeof weights !== 'object' || typeof thresholds !== 'object') {
        return res.status(400).json({ ok: false, error: 'weights and thresholds objects required' });
    }
    try {
        await ensureTable();
        // deactivate old
        await client_1.prisma.$executeRawUnsafe("UPDATE 'RiskModelConfig' SET active = 0 WHERE active = 1");
        const id = crypto_1.default.randomUUID();
        const weightsStr = JSON.stringify(weights);
        const thresholdsStr = JSON.stringify(thresholds);
        const prev = await client_1.prisma.$queryRawUnsafe("SELECT MAX(version) as maxVersion FROM 'RiskModelConfig'");
        const maxVersion = prev && prev.length > 0 && typeof prev[0].maxVersion === 'number' ? prev[0].maxVersion : 0;
        const nextVersion = maxVersion + 1;
        await client_1.prisma.$executeRawUnsafe("INSERT INTO 'RiskModelConfig'(id, version, weights, thresholds, active, createdAt, updatedAt) VALUES(?, ?, ?, ?, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", id, nextVersion, weightsStr, thresholdsStr);
        const row = await client_1.prisma.$queryRawUnsafe("SELECT * FROM 'RiskModelConfig' WHERE id = ?", id);
        return res.json({ ok: true, config: parseRow(row[0]) });
    }
    catch (e) {
        console.error('RiskModelConfig PUT error', e);
        return res.status(500).json({ ok: false, error: 'Failed to save config', detail: e.message });
    }
});
exports.default = riskConfigRouter;
