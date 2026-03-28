"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const middleware_1 = require("./auth/middleware");
const studentStore_1 = require("./store/studentStore");
const roles_1 = require("./auth/roles");
const multer_1 = __importDefault(require("multer"));
const csvImport_1 = require("./util/csvImport");
const client_1 = require("./prisma/client");
const risk_1 = require("./util/risk");
const crypto_1 = __importDefault(require("crypto"));
// Runtime column ensure (for environments where migration failed) – SQLite only
async function ensureAcademicColumns() {
    try {
        const cols = await client_1.prisma.$queryRawUnsafe("PRAGMA table_info('Student')");
        const have = new Set(cols.map(c => c.name));
        const statements = [];
        if (!have.has('attendancePercent'))
            statements.push("ALTER TABLE 'Student' ADD COLUMN 'attendancePercent' REAL");
        if (!have.has('cgpa'))
            statements.push("ALTER TABLE 'Student' ADD COLUMN 'cgpa' REAL");
        if (!have.has('subjectsJson'))
            statements.push("ALTER TABLE 'Student' ADD COLUMN 'subjectsJson' TEXT");
        if (!have.has('assignmentsCompleted'))
            statements.push("ALTER TABLE 'Student' ADD COLUMN 'assignmentsCompleted' INTEGER");
        if (!have.has('assignmentsTotal'))
            statements.push("ALTER TABLE 'Student' ADD COLUMN 'assignmentsTotal' INTEGER");
        if (!have.has('mentorAcademicNote'))
            statements.push("ALTER TABLE 'Student' ADD COLUMN 'mentorAcademicNote' TEXT");
        if (!have.has('lastAcademicUpdate'))
            statements.push("ALTER TABLE 'Student' ADD COLUMN 'lastAcademicUpdate' DATETIME");
        for (const sql of statements) {
            try {
                await client_1.prisma.$executeRawUnsafe(sql);
            }
            catch { /* ignore */ }
        }
    }
    catch { /* ignore */ }
}
// Ensure extra mentor assessment columns exist (fees/behavior/motivation)
async function ensureMentorAssessmentColumns() {
    try {
        const cols = await client_1.prisma.$queryRawUnsafe("PRAGMA table_info('Student')");
        const have = new Set(cols.map(c => c.name));
        const statements = [];
        if (!have.has('feesStatus'))
            statements.push("ALTER TABLE 'Student' ADD COLUMN 'feesStatus' TEXT");
        if (!have.has('behaviorScore'))
            statements.push("ALTER TABLE 'Student' ADD COLUMN 'behaviorScore' INTEGER");
        if (!have.has('motivationScore'))
            statements.push("ALTER TABLE 'Student' ADD COLUMN 'motivationScore' INTEGER");
        if (!have.has('lastMentorAssessment'))
            statements.push("ALTER TABLE 'Student' ADD COLUMN 'lastMentorAssessment' DATETIME");
        for (const sql of statements) {
            try {
                await client_1.prisma.$executeRawUnsafe(sql);
            }
            catch { /* ignore */ }
        }
    }
    catch { /* ignore */ }
}
async function ensureRiskSnapshotTable() {
    try {
        await client_1.prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "RiskSnapshot" (
      id TEXT PRIMARY KEY NOT NULL,
      studentId TEXT NOT NULL,
      riskScore REAL NOT NULL,
      createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      source TEXT,
      FOREIGN KEY(studentId) REFERENCES Student(id) ON DELETE CASCADE
    )`);
        await client_1.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS RiskSnapshot_student_idx ON "RiskSnapshot" (studentId, createdAt)`);
    }
    catch { /* ignore */ }
}
const studentsRouter = (0, express_1.Router)();
// Rate limiter specifically for import endpoint (protect heavy bulk operations)
const importLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10, // up to 10 import attempts per window per IP
    standardHeaders: true,
    legacyHeaders: false,
    message: { ok: false, error: 'Too many import attempts, please try later', status: 429 }
});
// GET /api/students?page=1&pageSize=20&search=term
studentsRouter.get('/', middleware_1.authRequired, async (req, res) => {
    await ensureAcademicColumns();
    // Access control: admins see all, counselors & mentors are scoped to their own assigned students unless includeUnassigned flag is set.
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role))) {
        return res.status(403).json({ ok: false, error: 'Forbidden', status: 403 });
    }
    const page = Math.max(parseInt(String(req.query.page || '1'), 10) || 1, 1);
    const pageSizeRaw = parseInt(String(req.query.pageSize || '20'), 10) || 20;
    const pageSize = Math.min(Math.max(pageSizeRaw, 1), 100);
    const search = req.query.search ? String(req.query.search) : undefined;
    const includeUnassigned = String(req.query.includeUnassigned || '0') === '1';
    const scoped = ((0, roles_1.isMentor)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role));
    const mentorId = scoped ? req.user?.id : undefined;
    try {
        if (scoped && includeUnassigned) {
            const result = await (0, studentStore_1.listStudents)({ page, pageSize, search }); // unfiltered result has shape { data, total, ... }
            const filtered = result.data.filter((s) => !s.mentorId || s.mentorId === mentorId);
            return res.json({ ok: true, data: filtered, total: filtered.length, page, pageSize, totalPages: Math.ceil(filtered.length / pageSize) });
        }
        const result = await (0, studentStore_1.listStudents)({ page, pageSize, search, mentorId });
        return res.json({ ok: true, ...result });
    }
    catch (err) {
        return res.status(500).json({ ok: false, error: 'Failed to list students', status: 500 });
    }
});
// GET /api/students/export.csv?search=term
// Admin: all students. Mentor: only their assigned students. (Counselor currently treated like admin for consistency with list endpoint.)
studentsRouter.get('/export.csv', middleware_1.authRequired, async (req, res) => {
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role))) {
        return res.status(403).json({ ok: false, error: 'Forbidden', status: 403 });
    }
    const search = req.query.search ? String(req.query.search) : undefined;
    const mentorId = (0, roles_1.isMentor)(req.user?.role) ? req.user?.id : undefined;
    try {
        // Build where clause similar to listStudents (without pagination)
        const baseWhere = {};
        if (mentorId)
            baseWhere.mentorId = mentorId;
        let where = baseWhere;
        if (search) {
            where = {
                AND: [
                    baseWhere,
                    {
                        OR: [
                            { name: { contains: search } },
                            { email: { contains: search } },
                            { studentCode: { contains: search } }
                        ]
                    }
                ]
            };
        }
        const rows = await client_1.prisma.student.findMany({ where, orderBy: { createdAt: 'asc' } });
        // Case-insensitive refine like listStudents
        const filtered = search
            ? rows.filter(r => {
                const needle = search.toLowerCase();
                return (r.name.toLowerCase().includes(needle) ||
                    r.email.toLowerCase().includes(needle) ||
                    r.studentCode.toLowerCase().includes(needle));
            })
            : rows;
        // CSV serialization
        function esc(value) {
            if (value == null)
                return '';
            const str = String(value);
            if (/[",\n]/.test(str)) {
                return '"' + str.replace(/"/g, '""') + '"';
            }
            return str;
        }
        const header = [
            'id',
            'studentCode',
            'name',
            'email',
            'program',
            'year',
            'riskScore',
            'riskTier',
            'lastRiskUpdated',
            'mentorId',
            'createdAt'
        ];
        const lines = [header.join(',')];
        for (const r of filtered) {
            lines.push([
                esc(r.id),
                esc(r.studentCode),
                esc(r.name),
                esc(r.email),
                esc(r.program ?? ''),
                esc(r.year ?? ''),
                esc(r.riskScore != null ? r.riskScore : ''),
                esc((0, risk_1.deriveRiskTierFor)(r.riskScore)),
                esc(r.lastRiskUpdated ? r.lastRiskUpdated.toISOString() : ''),
                esc(r.mentorId ?? ''),
                esc(r.createdAt.toISOString())
            ].join(','));
        }
        const csv = lines.join('\n');
        const ts = new Date();
        const pad = (n) => n.toString().padStart(2, '0');
        const filename = `students_export_${ts.getFullYear()}${pad(ts.getMonth() + 1)}${pad(ts.getDate())}_${pad(ts.getHours())}${pad(ts.getMinutes())}${pad(ts.getSeconds())}.csv`;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        return res.status(200).send(csv);
    }
    catch (err) {
        return res.status(500).json({ ok: false, error: 'Failed to export CSV', status: 500 });
    }
});
exports.default = studentsRouter;
// PATCH /api/students/:id  (mentor can update academic indicators of their assigned students; admins can update any)
studentsRouter.patch('/:id', middleware_1.authRequired, async (req, res) => {
    await ensureAcademicColumns();
    await ensureRiskSnapshotTable();
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role))) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }
    const { id } = req.params;
    const body = req.body || {};
    const allowed = ['attendancePercent', 'cgpa', 'subjects', 'assignmentsCompleted', 'assignmentsTotal', 'mentorAcademicNote'];
    const update = {};
    for (const k of allowed)
        if (k in body)
            update[k] = body[k];
    if (Object.keys(update).length === 0)
        return res.status(400).json({ ok: false, error: 'No editable fields provided' });
    try {
        const student = await client_1.prisma.student.findUnique({ where: { id } });
        if (!student)
            return res.status(404).json({ ok: false, error: 'Not found' });
        // Relaxed: mentors can edit if student is unassigned OR assigned to them. Still blocked if owned by someone else.
        if ((0, roles_1.isMentor)(req.user?.role) && student.mentorId && student.mentorId !== req.user?.id) {
            return res.status(403).json({ ok: false, error: 'Forbidden' });
        }
        // Normalize inputs
        const attendance = typeof update.attendancePercent === 'number'
            ? Math.min(100, Math.max(0, update.attendancePercent))
            : student.attendancePercent;
        const cgpa = typeof update.cgpa === 'number'
            ? Math.min(10, Math.max(0, update.cgpa))
            : student.cgpa;
        const assignmentsCompleted = Number.isInteger(update.assignmentsCompleted)
            ? Math.max(0, update.assignmentsCompleted)
            : student.assignmentsCompleted;
        const assignmentsTotal = Number.isInteger(update.assignmentsTotal)
            ? Math.max(0, update.assignmentsTotal)
            : student.assignmentsTotal;
        const subjectsArr = Array.isArray(update.subjects) ? update.subjects.slice(0, 50) : undefined; // limit size
        const note = typeof update.mentorAcademicNote === 'string' ? update.mentorAcademicNote.slice(0, 5000) : undefined;
        // Compute new risk if any academic indicator changed
        const currentAttendance = student.attendancePercent ?? 0;
        const currentCgpa = student.cgpa ?? 0;
        const currentAC = student.assignmentsCompleted ?? 0;
        const currentAT = student.assignmentsTotal ?? 0;
        const changed = (typeof attendance === 'number' && attendance !== student.attendancePercent)
            || (typeof cgpa === 'number' && cgpa !== student.cgpa)
            || (typeof assignmentsCompleted === 'number' && assignmentsCompleted !== currentAC)
            || (typeof assignmentsTotal === 'number' && assignmentsTotal !== currentAT)
            || !!subjectsArr || note !== undefined;
        const cgpaScale = Number(process.env.CGPA_SCALE) === 5 ? 5 : 10; // default scale 10 unless explicitly set to 5
        let riskScore = student.riskScore ?? 0.5;
        if (changed) {
            const attComponent = (typeof attendance === 'number') ? (1 - attendance / 100) : (1 - currentAttendance / 100);
            const cgpaComponent = (typeof cgpa === 'number') ? (1 - cgpa / cgpaScale) : (1 - currentCgpa / cgpaScale);
            const comp = (typeof assignmentsCompleted === 'number') ? assignmentsCompleted : currentAC;
            const tot = (typeof assignmentsTotal === 'number') ? assignmentsTotal : currentAT;
            const assignComponent = 1 - (tot > 0 ? comp / Math.max(1, tot) : 0);
            let notePenalty = 0;
            const text = note ?? student.mentorAcademicNote ?? '';
            if (/fail|risk|struggl|drop|absent/i.test(text))
                notePenalty = 0.1;
            riskScore = Math.max(0, Math.min(1, (attComponent * 0.35 + cgpaComponent * 0.35 + assignComponent * 0.2 + notePenalty)));
        }
        const tier = (0, risk_1.deriveRiskTierFor)(riskScore);
        // Build update SQL fallback (since Prisma client lacks new fields until schema regen). We attempt dynamic column presence.
        const cols = [];
        const params = [];
        function push(col, val) { cols.push(`${col} = ?`); params.push(val); }
        if (typeof update.attendancePercent === 'number')
            push('attendancePercent', attendance);
        if (typeof update.cgpa === 'number')
            push('cgpa', cgpa);
        if (subjectsArr)
            push('subjectsJson', JSON.stringify(subjectsArr));
        if (Number.isInteger(update.assignmentsCompleted))
            push('assignmentsCompleted', assignmentsCompleted);
        if (Number.isInteger(update.assignmentsTotal))
            push('assignmentsTotal', assignmentsTotal);
        if (note !== undefined)
            push('mentorAcademicNote', note);
        if (changed) {
            push('riskScore', riskScore);
            push('lastRiskUpdated', new Date().toISOString());
        }
        push('lastAcademicUpdate', new Date().toISOString());
        if (cols.length === 0)
            return res.json({ ok: true, student: { id: student.id, riskScore, riskTier: tier } });
        params.push(id);
        await client_1.prisma.$executeRawUnsafe(`UPDATE "Student" SET ${cols.join(', ')} WHERE id = ?`, ...params);
        if (changed) {
            try {
                await client_1.prisma.$executeRawUnsafe(`INSERT INTO "RiskSnapshot" (id, studentId, riskScore, source) VALUES (?, ?, ?, ?)`, crypto_1.default.randomUUID(), id, riskScore, 'academic_update');
            }
            catch { /* ignore snapshot errors */ }
        }
        return res.json({ ok: true, student: { id: student.id, riskScore, riskTier: tier, attendancePercent: attendance, cgpa, assignmentsCompleted, assignmentsTotal } });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: 'Update failed', detail: e.message });
    }
});
// Detail endpoint placed after export to keep list first (Express order doesn't matter for different paths)
// NOTE: Specific routes like '/risk-trend' must come BEFORE '/:id' to avoid being captured by the param route.
// GET /api/students/risk-trend?days=30 - aggregated daily counts from snapshots (fallback synth if none)
studentsRouter.get('/risk-trend', middleware_1.authRequired, async (req, res) => {
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role))) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }
    await ensureRiskSnapshotTable();
    const days = Math.min(120, Math.max(7, parseInt(String(req.query.days || '30'), 10) || 30));
    const since = new Date(Date.now() - days * 24 * 3600 * 1000);
    try {
        const rows = await client_1.prisma.$queryRawUnsafe("SELECT studentId, riskScore, createdAt FROM 'RiskSnapshot' WHERE datetime(createdAt) >= datetime(?) ORDER BY datetime(createdAt) ASC", since.toISOString());
        const byDay = {};
        for (const r of rows) {
            const d = (new Date(r.createdAt)).toISOString().split('T')[0];
            if (!byDay[d])
                byDay[d] = { scores: [], high: 0, medium: 0, low: 0 };
            const score = typeof r.riskScore === 'number' ? r.riskScore : Number(r.riskScore);
            if (!isNaN(score)) {
                byDay[d].scores.push(score);
                const tier = (0, risk_1.deriveRiskTierFor)(score);
                if (tier === 'high')
                    byDay[d].high++;
                else if (tier === 'medium')
                    byDay[d].medium++;
                else if (tier === 'low')
                    byDay[d].low++;
            }
        }
        // If no snapshots, synthesize from current distribution (graceful fallback)
        if (!Object.keys(byDay).length) {
            const students = await client_1.prisma.student.findMany({ select: { riskScore: true } });
            const today = new Date();
            for (let i = days - 1; i >= 0; i--) {
                const d = new Date(today.getTime() - i * 24 * 3600 * 1000).toISOString().split('T')[0];
                let high = 0, medium = 0, low = 0;
                const scores = [];
                for (const s of students) {
                    const base = s.riskScore ?? 0.45;
                    const pseudo = Math.max(0, Math.min(1, base + Math.sin((i + 1) * 0.35 + base * 2) * 0.07 - i * 0.0005));
                    scores.push(pseudo);
                    const tier = (0, risk_1.deriveRiskTierFor)(pseudo);
                    if (tier === 'high')
                        high++;
                    else if (tier === 'medium')
                        medium++;
                    else if (tier === 'low')
                        low++;
                }
                byDay[d] = { scores, high, medium, low };
            }
        }
        const trend = Object.keys(byDay).sort().map(date => {
            const entry = byDay[date];
            const avgRisk = entry.scores.length ? entry.scores.reduce((a, b) => a + b, 0) / entry.scores.length : null;
            return { date, avgRisk, highCount: entry.high, mediumCount: entry.medium, lowCount: entry.low };
        });
        return res.json({ ok: true, trend });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: 'Trend build failed', detail: e.message });
    }
});
studentsRouter.get('/:id', middleware_1.authRequired, async (req, res) => {
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role))) {
        return res.status(403).json({ ok: false, error: 'Forbidden', status: 403 });
    }
    const { id } = req.params;
    try {
        const student = await client_1.prisma.student.findUnique({ where: { id } });
        if (!student) {
            return res.status(404).json({ ok: false, error: 'Student not found', status: 404 });
        }
        if ((0, roles_1.isCounselor)(req.user?.role) && student.mentorId !== req.user?.id) {
            return res.status(403).json({ ok: false, error: 'Forbidden', status: 403 });
        }
        const payload = {
            id: student.id,
            studentCode: student.studentCode,
            name: student.name,
            email: student.email,
            program: student.program,
            year: student.year,
            riskScore: student.riskScore,
            riskTier: (0, risk_1.deriveRiskTierFor)(student.riskScore),
            lastRiskUpdated: student.lastRiskUpdated,
            mentorId: student.mentorId,
            createdAt: student.createdAt
        };
        return res.json({ ok: true, student: payload });
    }
    catch (err) {
        return res.status(500).json({ ok: false, error: 'Failed to fetch student', status: 500 });
    }
});
// Multer memory storage for CSV
const upload = (0, multer_1.default)({ storage: multer_1.default.memoryStorage(), limits: { fileSize: 512 * 1024 } });
// POST /api/students/import  (multipart form-data: file=students.csv, optional field dryRun=true)
studentsRouter.post('/import', middleware_1.authRequired, importLimiter, upload.single('file'), async (req, res) => {
    if (!(0, roles_1.isAdmin)(req.user?.role)) {
        return res.status(403).json({ ok: false, error: 'Forbidden', status: 403 });
    }
    await ensureAcademicColumns();
    await ensureRiskSnapshotTable();
    // Determine CSV source: multipart file OR raw text/csv body
    let csvContent;
    if (req.file) {
        csvContent = req.file.buffer.toString('utf8');
    }
    else if (req.is('text/csv') && typeof req.body === 'string') {
        csvContent = req.body;
    }
    if (!csvContent) {
        return res.status(400).json({ ok: false, error: 'Missing file or text/csv body', status: 400 });
    }
    // dryRun can come from query (?dryRun=false) or form field/body
    const dryRunParam = (req.query.dryRun ?? (typeof req.body === 'object' ? req.body?.dryRun : undefined));
    const dryRun = String(dryRunParam != null ? dryRunParam : (req.file ? req.body?.dryRun : 'true')).toLowerCase() === 'true';
    // Gather existing codes/emails for duplicate detection
    const existingStudents = await client_1.prisma.student.findMany({ select: { studentCode: true, email: true } });
    const existingCodes = new Set(existingStudents.map(s => s.studentCode));
    const existingEmails = new Set(existingStudents.map(s => s.email.toLowerCase()));
    const parsed = (0, csvImport_1.parseAndValidateCSV)(csvContent, { existingCodes, existingEmails });
    parsed.dryRun = dryRun;
    if (parsed.errors.length) {
        return res.status(200).json(parsed); // Return validation feedback even if errors
    }
    if (dryRun) {
        // If riskScore missing but academic metrics present, simulate inferred risk for preview
        await maybeAttachInferredRisk(parsed.rows);
        return res.json(parsed);
    }
    let created = 0;
    try {
        await client_1.prisma.$transaction(async (tx) => {
            await maybeAttachInferredRisk(parsed.rows, tx);
            for (const row of parsed.rows) {
                const createdStudent = await tx.student.create({
                    data: {
                        studentCode: row.studentCode,
                        name: row.name,
                        email: row.email,
                        program: row.program,
                        year: row.year ?? null,
                        riskScore: row.riskScore ?? null,
                        lastRiskUpdated: row.riskScore != null ? new Date() : null
                    }
                });
                created++;
                // Persist academic columns via raw update (Prisma schema not yet extended) if any provided
                const cols = [];
                const params = [];
                function push(col, val) { cols.push(`${col} = ?`); params.push(val); }
                if (typeof row.attendancePercent === 'number')
                    push('attendancePercent', row.attendancePercent);
                if (typeof row.cgpa === 'number')
                    push('cgpa', row.cgpa);
                if (typeof row.assignmentsCompleted === 'number')
                    push('assignmentsCompleted', row.assignmentsCompleted);
                if (typeof row.assignmentsTotal === 'number')
                    push('assignmentsTotal', row.assignmentsTotal);
                if (row.subjects && row.subjects.length)
                    push('subjectsJson', JSON.stringify(row.subjects));
                if (typeof row.mentorAcademicNote === 'string' && row.mentorAcademicNote.length)
                    push('mentorAcademicNote', row.mentorAcademicNote);
                if (cols.length) {
                    push('lastAcademicUpdate', new Date().toISOString());
                    if (row.riskScore != null) {
                        push('lastRiskUpdated', new Date().toISOString());
                    }
                    params.push(createdStudent.id);
                    try {
                        await tx.$executeRawUnsafe(`UPDATE "Student" SET ${cols.join(', ')} WHERE id = ?`, ...params);
                    }
                    catch { /* ignore */ }
                }
                if (row.riskScore != null) {
                    try {
                        await tx.$executeRawUnsafe(`INSERT INTO "RiskSnapshot" (id, studentId, riskScore, source) VALUES (?, ?, ?, ?)`, crypto_1.default.randomUUID(), createdStudent.id, row.riskScore, 'import');
                    }
                    catch { /* ignore */ }
                }
            }
        });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: 'Import failed (rolled back)', status: 500 });
    }
    return res.json({
        ok: true,
        dryRun: false,
        counts: { ...parsed.counts, created, skipped: parsed.counts.total - created },
        errors: [],
        rows: parsed.rows
    });
});
// Helper: infer riskScore for rows missing it using active RiskModelConfig weights
async function maybeAttachInferredRisk(rows, tx) {
    // Load active config (raw SQL fallback) else use defaults
    const client = tx || client_1.prisma;
    // Slightly rebalance default weights to emphasize attendance and assignments more
    let weights = { attendance: 0.4, gpa: 0.3, assignments: 0.25, notes: 0.05 };
    try {
        await client.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "RiskModelConfig" (
      "id" TEXT PRIMARY KEY NOT NULL,
      "version" INTEGER NOT NULL DEFAULT 1,
      "weights" TEXT NOT NULL,
      "thresholds" TEXT NOT NULL,
      "active" INTEGER NOT NULL DEFAULT 1,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME
    )`);
        const rowsCfg = await client.$queryRawUnsafe("SELECT * FROM 'RiskModelConfig' WHERE active = 1 ORDER BY createdAt DESC LIMIT 1");
        if (rowsCfg.length) {
            try {
                const parsed = JSON.parse(rowsCfg[0].weights);
                if (parsed && typeof parsed === 'object') {
                    weights = { ...weights, ...parsed };
                }
            }
            catch { /* ignore parse */ }
        }
    }
    catch { /* ignore */ }
    const totalW = weights.attendance + weights.gpa + weights.assignments + weights.notes;
    function safeDiv(n, d) { return d === 0 ? 0 : n / d; }
    const cgpaScale = Number(process.env.CGPA_SCALE) === 5 ? 5 : 10;
    for (const r of rows) {
        if (r.riskScore == null) {
            // Build components as risk contributions (higher => higher risk)
            const attComp = (typeof r.attendancePercent === 'number') ? (1 - (r.attendancePercent / 100)) : 0.5; // unknown -> neutral 0.5
            const gpaComp = (typeof r.cgpa === 'number') ? (1 - (r.cgpa / cgpaScale)) : 0.5;
            let assignComp = 0.5;
            if (typeof r.assignmentsCompleted === 'number' && typeof r.assignmentsTotal === 'number' && r.assignmentsTotal > 0) {
                assignComp = 1 - safeDiv(r.assignmentsCompleted, Math.max(1, r.assignmentsTotal));
            }
            let notePenalty = 0;
            if (typeof r.mentorAcademicNote === 'string' && /fail|risk|struggl|drop|absent/i.test(r.mentorAcademicNote))
                notePenalty = 0.2; // moderate boost
            const weighted = (attComp * weights.attendance) + (gpaComp * weights.gpa) + (assignComp * weights.assignments) + (notePenalty * weights.notes);
            const score = Math.max(0, Math.min(1, weighted / (totalW || 1)));
            r.riskScore = score;
        }
    }
}
// GET /api/students/import/template  (returns sample CSV and metadata)
studentsRouter.get('/import/template', middleware_1.authRequired, async (req, res) => {
    if (!(0, roles_1.isAdmin)(req.user?.role)) {
        return res.status(403).json({ ok: false, error: 'Forbidden', status: 403 });
    }
    const sampleCsv = [
        'studentCode,name,email,program,year,riskScore',
        'S1001,Jane Doe,jane.doe@example.edu,B.Tech CSE,1,0.42',
        'S1002,John Smith,john.smith@example.edu,BBA,2,0.15'
    ].join('\n');
    return res.json({
        ok: true,
        filenameSuggestion: 'students_import_template.csv',
        sampleCsv,
        columns: [
            { name: 'studentCode', required: true, notes: 'Unique identifier (string)' },
            { name: 'name', required: true },
            { name: 'email', required: true },
            { name: 'program', required: false },
            { name: 'year', required: false, notes: 'Integer 0-12' },
            { name: 'riskScore', required: false, notes: '0-1 decimal, optional initial risk' }
        ],
        dryRunDefault: true,
        rateLimit: { windowMinutes: 15, maxImportsPerWindow: 10 },
        transaction: true
    });
});
// GET /api/students/:id/360  (aggregated profile: student, assignments, notes, meetings, simple trend)
studentsRouter.get('/:id/360', middleware_1.authRequired, async (req, res) => {
    // Ensure dynamic academic columns exist (added at runtime outside Prisma schema)
    await ensureAcademicColumns();
    const { id } = req.params;
    // Allow mentors/counselors/admins, and allow student (viewer) to access ONLY their own record
    const isPrivileged = ((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isCounselor)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role));
    const isSelfViewer = (req.user?.role === 'viewer' && req.user?.id === id);
    if (!(isPrivileged || isSelfViewer)) {
        return res.status(403).json({ ok: false, error: 'Forbidden', status: 403 });
    }
    try {
        const student = await client_1.prisma.student.findUnique({ where: { id } });
        if (!student)
            return res.status(404).json({ ok: false, error: 'Not found' });
        // Fetch academic fields via raw SQL because Prisma schema may not include these runtime-added columns
        let extra = {};
        try {
            const rows = await client_1.prisma.$queryRawUnsafe(`SELECT attendancePercent, cgpa, assignmentsCompleted, assignmentsTotal, subjectsJson, mentorAcademicNote, lastAcademicUpdate FROM "Student" WHERE id = ? LIMIT 1`, id);
            if (rows && rows.length)
                extra = rows[0] || {};
        }
        catch { /* ignore extras failure; fall back to nulls */ }
        // Basic risk trend synthetic (will be replaced by historical table later)
        const baseScore = student.riskScore ?? 0.4;
        const trend = Array.from({ length: 8 }).map((_, i) => ({
            idx: i,
            score: Math.max(0, Math.min(1, baseScore + Math.sin((i + 1) * 0.8) * 0.08 - i * 0.01))
        }));
        let assignments = [];
        try {
            assignments = await client_1.prisma.$queryRawUnsafe("SELECT status, createdAt, completedAt, notes, playbookId FROM 'StudentPlaybookAssignment' WHERE studentId = ? ORDER BY datetime(createdAt) DESC", id);
        }
        catch { }
        let notes = [];
        try {
            notes = await client_1.prisma.$queryRawUnsafe("SELECT note, createdAt, mentorId FROM 'MentorNote' WHERE studentId = ? ORDER BY datetime(createdAt) DESC", id);
        }
        catch { }
        let meetings = [];
        try {
            meetings = await client_1.prisma.$queryRawUnsafe("SELECT title, startsAt, endsAt, status FROM 'Meeting' WHERE studentId = ? ORDER BY datetime(startsAt) DESC LIMIT 20", id);
        }
        catch { }
        // Fetch mentor name if assigned (best-effort)
        let mentorName = null;
        try {
            if (student.mentorId) {
                const mentor = await client_1.prisma.user.findUnique({ where: { id: student.mentorId }, select: { name: true } });
                mentorName = mentor?.name || null;
            }
        }
        catch { }
        return res.json({ ok: true, student: {
                id: student.id,
                studentCode: student.studentCode,
                name: student.name,
                email: student.email,
                program: student.program,
                year: student.year,
                mentorId: student.mentorId ?? null,
                mentorName,
                phone: student.phone ?? null,
                guardianName: student.guardianName ?? null,
                guardianEmail: student.guardianEmail ?? null,
                guardianPhone: student.guardianPhone ?? null,
                riskScore: student.riskScore,
                riskTier: (0, risk_1.deriveRiskTierFor)(student.riskScore),
                lastRiskUpdated: student.lastRiskUpdated
            },
            academics: {
                attendancePercent: (typeof extra.attendancePercent === 'number') ? Number(extra.attendancePercent) : (extra.attendancePercent != null ? Number(extra.attendancePercent) : null),
                cgpa: (typeof extra.cgpa === 'number') ? Number(extra.cgpa) : (extra.cgpa != null ? Number(extra.cgpa) : null),
                assignmentsCompleted: (extra.assignmentsCompleted != null) ? Number(extra.assignmentsCompleted) : null,
                assignmentsTotal: (extra.assignmentsTotal != null) ? Number(extra.assignmentsTotal) : null,
                subjects: (() => { try {
                    return extra.subjectsJson ? JSON.parse(extra.subjectsJson) : [];
                }
                catch {
                    return [];
                } })(),
                mentorAcademicNote: extra.mentorAcademicNote ?? null,
                lastAcademicUpdate: extra.lastAcademicUpdate ?? null
            },
            trend, assignments, notes, meetings });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: 'Failed to build profile' });
    }
});
// POST /api/students/:id/dropout-assess
// Accepts mentor-provided factors and computes/updates risk score; returns suggested counseling messages
studentsRouter.post('/:id/dropout-assess', middleware_1.authRequired, async (req, res) => {
    await ensureAcademicColumns();
    await ensureMentorAssessmentColumns();
    await ensureRiskSnapshotTable();
    if (!((0, roles_1.isAdmin)(req.user?.role) || (0, roles_1.isMentor)(req.user?.role))) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }
    const { id } = req.params;
    const body = req.body || {};
    try {
        const student = await client_1.prisma.student.findUnique({ where: { id } });
        if (!student)
            return res.status(404).json({ ok: false, error: 'Not found' });
        if ((0, roles_1.isMentor)(req.user?.role) && student.mentorId && student.mentorId !== req.user?.id) {
            return res.status(403).json({ ok: false, error: 'Forbidden' });
        }
        // Inputs: can be partial; fall back to existing
        const cgpaScale = Number(process.env.CGPA_SCALE) === 5 ? 5 : 10;
        const att = (typeof body.attendancePercent === 'number') ? Math.min(100, Math.max(0, body.attendancePercent)) : student.attendancePercent ?? null;
        const gpa = (typeof body.cgpa === 'number') ? Math.min(cgpaScale, Math.max(0, body.cgpa)) : student.cgpa ?? null;
        const fees = typeof body.fees === 'string' ? String(body.fees).toLowerCase() : (student.feesStatus ?? null);
        const behavior = (typeof body.behavior === 'number') ? Math.min(10, Math.max(0, body.behavior)) : student.behaviorScore ?? null;
        const motivation = (typeof body.motivation === 'number') ? Math.min(10, Math.max(0, body.motivation)) : student.motivationScore ?? null;
        // Optional AI integration via external predictor
        let aiScore = null;
        let aiTier = null;
        const aiUrl = process.env.AI_PREDICT_URL || process.env.PK_AI_PREDICT_URL;
        if (aiUrl) {
            try {
                // Map available data to ML service features
                const avgTestScore = (typeof gpa === 'number') ? (gpa / cgpaScale) * 100 : (student.avgTestScore ?? 60);
                const ac = (typeof student.assignmentsCompleted === 'number') ? student.assignmentsCompleted : 0;
                const at = (typeof student.assignmentsTotal === 'number') ? student.assignmentsTotal : 1;
                const controller = new AbortController();
                const t = setTimeout(() => controller.abort(), 1500);
                const resp = await fetch(String(aiUrl), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        students: [{
                                attendance_percentage: typeof att === 'number' ? att : (student.attendancePercent ?? 70),
                                avg_test_score: avgTestScore,
                                assignments_submitted: ac,
                                total_assignments: at || 1,
                                fees_paid: fees === 'clear' ? 1 : 0
                            }]
                    }),
                    signal: controller.signal
                });
                clearTimeout(t);
                if (resp.ok) {
                    const js = await resp.json().catch(() => null);
                    const first = js?.results?.[0];
                    if (first) {
                        const label = String(first.predicted_risk || '').toLowerCase();
                        // Map labels to tier
                        if (/high/.test(label))
                            aiTier = 'high';
                        else if (/medium/.test(label))
                            aiTier = 'medium';
                        else if (/low/.test(label))
                            aiTier = 'low';
                        // Derive a score from probabilities if available, else tier-based default
                        const probs = first.probabilities || {};
                        const pHigh = Number(probs['High Risk'] ?? probs['high'] ?? 0);
                        const pMed = Number(probs['Medium Risk'] ?? probs['medium'] ?? 0);
                        const pLow = Number(probs['Low Risk'] ?? probs['low'] ?? 0);
                        if (pHigh + pMed + pLow > 0) {
                            aiScore = Math.max(0, Math.min(1, pHigh * 0.85 + pMed * 0.55 + pLow * 0.2));
                        }
                        else if (aiTier) {
                            aiScore = aiTier === 'high' ? 0.8 : aiTier === 'medium' ? 0.55 : 0.2;
                        }
                    }
                }
            }
            catch { /* ignore AI errors, fallback to heuristic */ }
        }
        // Heuristic fallback if AI not configured or failed
        let score;
        if (typeof aiScore === 'number') {
            score = aiScore;
        }
        else {
            const attComp = att == null ? 0.5 : (1 - (att / 100));
            const gpaComp = gpa == null ? 0.5 : (1 - (gpa / cgpaScale));
            const feesComp = fees == null ? 0.2 : (fees === 'clear' ? 0 : fees === 'due' ? 0.35 : 0.65);
            const behaviorComp = behavior == null ? 0.4 : ((10 - behavior) / 10); // lower behavior => higher risk
            const motivationComp = motivation == null ? 0.4 : ((10 - motivation) / 10); // lower motivation => higher risk
            const weights = { attendance: 0.25, gpa: 0.25, fees: 0.2, behavior: 0.15, motivation: 0.15 };
            score = attComp * weights.attendance + gpaComp * weights.gpa + feesComp * weights.fees + behaviorComp * weights.behavior + motivationComp * weights.motivation;
            score = Math.max(0, Math.min(1, score));
        }
        const tier = aiTier || (0, risk_1.deriveRiskTierFor)(score);
        // Persist back to Student via raw SQL (columns may not exist in Prisma schema)
        const cols = [];
        const params = [];
        function push(col, val) { cols.push(`${col} = ?`); params.push(val); }
        if (att != null)
            push('attendancePercent', att);
        if (gpa != null)
            push('cgpa', gpa);
        if (fees != null)
            push('feesStatus', fees);
        if (behavior != null)
            push('behaviorScore', behavior);
        if (motivation != null)
            push('motivationScore', motivation);
        push('riskScore', score);
        push('lastRiskUpdated', new Date().toISOString());
        push('lastMentorAssessment', new Date().toISOString());
        params.push(id);
        if (cols.length) {
            try {
                await client_1.prisma.$executeRawUnsafe(`UPDATE "Student" SET ${cols.join(', ')} WHERE id = ?`, ...params);
            }
            catch { }
        }
        try {
            await client_1.prisma.$executeRawUnsafe(`INSERT INTO "RiskSnapshot" (id, studentId, riskScore, source) VALUES (?, ?, ?, ?)`, crypto_1.default.randomUUID(), id, score, 'mentor_assess');
        }
        catch { }
        // Counseling messages by tier (randomize a few)
        const pool = {
            high: [
                'Schedule an immediate one-on-one meeting to understand blockers and create a recovery plan.',
                'Engage parents/guardians and academic support services within this week.',
                'Prioritize attendance and essential coursework; set weekly checkpoints.',
                'Offer counseling and time-management workshop enrollment.'
            ],
            medium: [
                'Set short-term goals for attendance and assignments; review progress next week.',
                'Recommend study group or peer mentor pairing.',
                'Encourage regular check-ins and provide targeted resources for weak subjects.',
                'Share motivational tips and track consistency for two weeks.'
            ],
            low: [
                'Acknowledge good progress and suggest maintaining current routines.',
                'Encourage participation in extracurriculars to build confidence.',
                'Share strategies to sustain momentum before exam period.',
                'Invite to optional skill-building workshop.'
            ],
            unknown: ['Insufficient data; collect academic indicators and reassess.']
        };
        const msgs = (pool[tier] || pool.unknown);
        // pick up to 3 unique messages
        const shuffled = [...msgs].sort(() => Math.random() - 0.5);
        const counseling = shuffled.slice(0, Math.min(3, shuffled.length));
        return res.json({ ok: true, student: { id, riskScore: score, riskTier: tier, lastRiskUpdated: new Date().toISOString() }, counseling });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: 'Assessment failed', detail: e.message });
    }
});
// POST /api/students/:id/claim  (mentor claims an unassigned student)
studentsRouter.post('/:id/claim', middleware_1.authRequired, async (req, res) => {
    if (!(0, roles_1.isMentor)(req.user?.role) && !(0, roles_1.isAdmin)(req.user?.role)) {
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    }
    const { id } = req.params;
    try {
        const student = await client_1.prisma.student.findUnique({ where: { id } });
        if (!student)
            return res.status(404).json({ ok: false, error: 'Not found' });
        if (student.mentorId && student.mentorId !== req.user?.id && !(0, roles_1.isAdmin)(req.user?.role)) {
            return res.status(409).json({ ok: false, error: 'Already assigned' });
        }
        if (student.mentorId === req.user?.id) {
            return res.json({ ok: true, student: { id: student.id, mentorId: student.mentorId } });
        }
        await client_1.prisma.student.update({ where: { id }, data: { mentorId: req.user?.id } });
        return res.json({ ok: true, student: { id, mentorId: req.user?.id } });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: 'Claim failed', detail: e.message });
    }
});
// POST /api/students/risk-snapshots/capture (admin only) - captures a snapshot for all students' current risk scores
studentsRouter.post('/risk-snapshots/capture', middleware_1.authRequired, async (req, res) => {
    if (!(0, roles_1.isAdmin)(req.user?.role))
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    await ensureRiskSnapshotTable();
    try {
        const students = await client_1.prisma.student.findMany({ select: { id: true, riskScore: true } });
        const now = new Date();
        let inserted = 0;
        for (const s of students) {
            if (s.riskScore == null)
                continue;
            try {
                await client_1.prisma.$executeRawUnsafe(`INSERT INTO "RiskSnapshot" (id, studentId, riskScore, createdAt, source) VALUES (?, ?, ?, ?, ?)`, crypto_1.default.randomUUID(), s.id, s.riskScore, now.toISOString(), 'manual_capture');
                inserted++;
            }
            catch { /* ignore per-row errors */ }
        }
        return res.json({ ok: true, inserted, at: now.toISOString() });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: 'Capture failed', detail: e.message });
    }
});
// PATCH /api/students/:id/assign-mentor  { mentorId: string|null }
studentsRouter.patch('/:id/assign-mentor', middleware_1.authRequired, async (req, res) => {
    if (!(0, roles_1.isAdmin)(req.user?.role))
        return res.status(403).json({ ok: false, error: 'Forbidden' });
    const { id } = req.params;
    const { mentorId } = req.body || {};
    try {
        const student = await client_1.prisma.student.findUnique({ where: { id } });
        if (!student)
            return res.status(404).json({ ok: false, error: 'Not found' });
        // Accept null to unassign
        await client_1.prisma.student.update({ where: { id }, data: { mentorId: mentorId || null } });
        return res.json({ ok: true, student: { id, mentorId: mentorId || null } });
    }
    catch (e) {
        return res.status(500).json({ ok: false, error: 'Mentor assign failed', detail: e.message });
    }
});
