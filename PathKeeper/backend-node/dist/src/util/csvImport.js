"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseAndValidateCSV = parseAndValidateCSV;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { parse } = require('csv-parse/sync');
function parseAndValidateCSV(csv, opts) {
    const records = parse(csv, {
        columns: true,
        skip_empty_lines: true,
        trim: true
    });
    const errors = [];
    const rows = [];
    const seenCodes = new Set();
    const seenEmails = new Set();
    records.forEach((rec, idx) => {
        const line = idx + 2; // header is line 1
        const rowErrors = [];
        const code = rec.studentCode?.trim();
        const name = rec.name?.trim();
        const emailRaw = rec.email?.trim();
        const email = emailRaw?.toLowerCase();
        if (!code || !name || !email) {
            rowErrors.push('Missing required studentCode|name|email');
        }
        // Duplicate checks (still record all other validation errors for visibility)
        if (code && (opts.existingCodes.has(code) || seenCodes.has(code))) {
            rowErrors.push('Duplicate studentCode');
        }
        if (email && (opts.existingEmails.has(email) || seenEmails.has(email))) {
            rowErrors.push('Duplicate email');
        }
        let year = null;
        if (rec.year) {
            const y = Number(rec.year);
            if (!Number.isNaN(y) && y >= 0 && y <= 12)
                year = y;
            else
                rowErrors.push('Invalid year');
        }
        let riskScore = null;
        if (rec.riskScore) {
            const r = Number(rec.riskScore);
            if (!Number.isNaN(r) && r >= 0 && r <= 1)
                riskScore = r;
            else
                rowErrors.push('Invalid riskScore');
        }
        // Academic metrics (all optional)
        let attendancePercent = null;
        if (rec.attendancePercent) {
            const a = Number(rec.attendancePercent);
            if (!Number.isNaN(a) && a >= 0 && a <= 100)
                attendancePercent = a;
            else
                rowErrors.push('Invalid attendancePercent');
        }
        let cgpa = null;
        if (rec.cgpa) {
            const g = Number(rec.cgpa);
            if (!Number.isNaN(g) && g >= 0 && g <= 10)
                cgpa = g;
            else
                rowErrors.push('Invalid cgpa');
        }
        let assignmentsCompleted = null;
        if (rec.assignmentsCompleted) {
            const ac = Number(rec.assignmentsCompleted);
            if (!Number.isNaN(ac) && ac >= 0)
                assignmentsCompleted = ac;
            else
                rowErrors.push('Invalid assignmentsCompleted');
        }
        let assignmentsTotal = null;
        if (rec.assignmentsTotal) {
            const at = Number(rec.assignmentsTotal);
            if (!Number.isNaN(at) && at >= 0)
                assignmentsTotal = at;
            else
                rowErrors.push('Invalid assignmentsTotal');
        }
        const subjectsArr = rec.subjects ? rec.subjects.split(/[;,]/).map(s => s.trim()).filter(Boolean).slice(0, 50) : null;
        const mentorAcademicNote = rec.mentorAcademicNote ? rec.mentorAcademicNote.slice(0, 5000) : null;
        if (rowErrors.length === 0) {
            rows.push({
                studentCode: code,
                name: name,
                email: email,
                program: rec.program?.trim() || null,
                year,
                riskScore,
                attendancePercent,
                cgpa,
                assignmentsCompleted,
                assignmentsTotal,
                subjects: subjectsArr,
                mentorAcademicNote
            });
            seenCodes.add(code);
            seenEmails.add(email);
        }
        else {
            // Emit one error entry per error to satisfy tests expecting distinct messages
            rowErrors.forEach(err => errors.push({ line, error: err }));
        }
    });
    const valid = rows.length;
    return {
        ok: errors.length === 0,
        dryRun: true,
        counts: {
            total: records.length,
            valid,
            created: 0,
            skipped: records.length - valid,
            errors: errors.length
        },
        errors,
        rows
    };
}
