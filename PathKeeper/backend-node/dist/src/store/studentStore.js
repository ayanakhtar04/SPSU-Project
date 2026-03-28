"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listStudents = listStudents;
const client_1 = require("../prisma/client");
const risk_1 = require("../util/risk");
async function listStudents(params) {
    const { page, pageSize, search, mentorId } = params;
    // SQLite in Prisma does not support 'mode: insensitive'. We'll do a basic case-sensitive search at DB layer
    // and fallback to in-memory case-insensitive filter if needed.
    const baseWhere = {};
    if (mentorId)
        baseWhere.mentorId = mentorId;
    const where = search
        ? {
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
        }
        : baseWhere;
    const [total, rows] = await Promise.all([
        client_1.prisma.student.count({ where }),
        client_1.prisma.student.findMany({
            where,
            orderBy: { createdAt: 'asc' },
            skip: (page - 1) * pageSize,
            take: pageSize
        })
    ]);
    // If search provided, refine results case-insensitively client-side
    const filtered = search
        ? rows.filter(r => {
            const needle = search.toLowerCase();
            return (r.name.toLowerCase().includes(needle) ||
                r.email.toLowerCase().includes(needle) ||
                r.studentCode.toLowerCase().includes(needle));
        })
        : rows;
    // Fetch academic columns via raw SQL (Prisma model may not include them yet)
    let extrasById = {};
    try {
        const ids = filtered.map(r => r.id);
        if (ids.length) {
            const placeholders = ids.map(() => '?').join(',');
            const raw = await client_1.prisma.$queryRawUnsafe(`SELECT id, attendancePercent, cgpa, assignmentsCompleted, assignmentsTotal, mentorAcademicNote, subjectsJson, lastAcademicUpdate FROM "Student" WHERE id IN (${placeholders})`, ...ids);
            extrasById = Object.fromEntries(raw.map((row) => [
                row.id,
                {
                    attendancePercent: typeof row.attendancePercent === 'number' ? row.attendancePercent : (row.attendancePercent != null ? Number(row.attendancePercent) : null),
                    cgpa: typeof row.cgpa === 'number' ? row.cgpa : (row.cgpa != null ? Number(row.cgpa) : null),
                    assignmentsCompleted: row.assignmentsCompleted != null ? Number(row.assignmentsCompleted) : null,
                    assignmentsTotal: row.assignmentsTotal != null ? Number(row.assignmentsTotal) : null,
                    mentorAcademicNote: row.mentorAcademicNote ?? null,
                    lastAcademicUpdate: row.lastAcademicUpdate ? new Date(row.lastAcademicUpdate) : null,
                    subjects: (() => { try {
                        return row.subjectsJson ? JSON.parse(row.subjectsJson) : null;
                    }
                    catch {
                        return null;
                    } })()
                }
            ]));
        }
    }
    catch {
        // swallow extras errors; proceed without academic fields
        extrasById = {};
    }
    const data = filtered.map(r => {
        const extra = extrasById[r.id] || {};
        return {
            id: r.id,
            studentCode: r.studentCode,
            name: r.name,
            email: r.email,
            program: r.program,
            year: r.year,
            riskScore: r.riskScore,
            lastRiskUpdated: r.lastRiskUpdated,
            mentorId: r.mentorId,
            riskTier: (0, risk_1.deriveRiskTierFor)(r.riskScore),
            attendancePercent: extra.attendancePercent ?? null,
            cgpa: extra.cgpa ?? null,
            assignmentsCompleted: extra.assignmentsCompleted ?? null,
            assignmentsTotal: extra.assignmentsTotal ?? null,
            mentorAcademicNote: extra.mentorAcademicNote ?? null,
            lastAcademicUpdate: extra.lastAcademicUpdate ?? null,
            subjects: extra.subjects ?? null
        };
    });
    return {
        data,
        total: search ? filtered.length : total,
        page,
        pageSize,
        totalPages: Math.ceil((search ? filtered.length : total) / pageSize) || 1
    };
}
