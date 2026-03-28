"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const pdf_lib_1 = require("pdf-lib");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const auth_1 = require("../middleware/auth");
const templateCoords_1 = require("../pdf/templateCoords");
const MenteeForm_1 = require("../models/MenteeForm");
const Student_1 = require("../models/Student");
const User_1 = require("../models/User");
const router = express_1.default.Router();
function isMentorRole(role) {
    return role === 'mentor' || role === 'admin' || role === 'teacher' || role === 'counselor';
}
// Save or update mentee form (student only, resolves studentId from current user)
router.post('/', auth_1.authRequired, async (req, res) => {
    try {
        const userCtx = req.user;
        if (!userCtx || userCtx.role !== 'viewer') {
            return res.status(403).json({ ok: false, error: 'Only student accounts may submit form' });
        }
        const user = await User_1.User.findById(userCtx.id).lean();
        if (!user)
            return res.status(404).json({ ok: false, error: 'User not found' });
        const student = await Student_1.Student.findOne({ email: user.email }).lean();
        if (!student?._id)
            return res.status(404).json({ ok: false, error: 'Student record not found' });
        const payload = req.body || {};
        await MenteeForm_1.MenteeForm.findOneAndUpdate({ studentId: student._id }, { $set: { data: payload } }, { upsert: true, new: true });
        return res.json({ ok: true, data: payload });
    }
    catch (err) {
        console.error('mentee-form POST / error', err);
        return res.status(500).json({ ok: false, error: String(err) });
    }
});
// Save or update mentee form (mentor/admin override)
router.post('/:studentId', auth_1.authRequired, async (req, res) => {
    try {
        const userCtx = req.user;
        if (!isMentorRole(userCtx.role)) {
            return res.status(403).json({ ok: false, error: 'forbidden' });
        }
        const { studentId } = req.params;
        const payload = req.body || {};
        await MenteeForm_1.MenteeForm.findOneAndUpdate({ studentId }, { $set: { data: payload } }, { upsert: true, new: true });
        return res.json({ ok: true, data: payload });
    }
    catch (err) {
        console.error('mentee-form POST /:studentId error', err);
        return res.status(500).json({ ok: false, error: String(err) });
    }
});
// Get mentee form (mentor or owner)
router.get('/:studentId', auth_1.authRequired, async (req, res) => {
    try {
        const userCtx = req.user;
        const { studentId: paramId } = req.params;
        let allow = false;
        // This will be the actual key we use to look up the form in Mongo.
        // For students, we always use their own Student._id, ignoring any mismatched path ID.
        let lookupStudentId = paramId;
        if (userCtx.role === 'viewer') {
            const user = await User_1.User.findById(userCtx.id).lean();
            if (user) {
                const student = await Student_1.Student.findOne({ email: user.email }).lean();
                if (student?._id) {
                    allow = true;
                    lookupStudentId = student._id.toString();
                }
            }
        }
        else if (isMentorRole(userCtx.role)) {
            allow = true;
        }
        if (!allow)
            return res.status(403).json({ ok: false, error: 'forbidden' });
        const mf = await MenteeForm_1.MenteeForm.findOne({ studentId: lookupStudentId }).lean();
        if (!mf)
            return res.status(404).json({ ok: false, error: 'not found' });
        return res.json({ ok: true, data: mf.data || {} });
    }
    catch (err) {
        console.error('mentee-form GET error', err);
        return res.status(500).json({ ok: false, error: String(err) });
    }
});
// Download PDF (mentor or owner)
router.get('/:studentId/pdf', auth_1.authRequired, async (req, res) => {
    try {
        const userCtx = req.user;
        const { studentId: paramId } = req.params;
        let allow = false;
        let lookupStudentId = paramId;
        if (userCtx.role === 'viewer') {
            const user = await User_1.User.findById(userCtx.id).lean();
            if (user) {
                const student = await Student_1.Student.findOne({ email: user.email }).lean();
                if (student?._id) {
                    allow = true;
                    lookupStudentId = student._id.toString();
                }
            }
        }
        else if (isMentorRole(userCtx.role)) {
            allow = true;
        }
        if (!allow)
            return res.status(403).json({ ok: false, error: 'forbidden' });
        const mf = await MenteeForm_1.MenteeForm.findOne({ studentId: lookupStudentId }).lean();
        if (!mf)
            return res.status(404).json({ ok: false, error: 'not found' });
        const data = mf.data || {};
        const filename = `${data.enrollment || 'NA'}_${data.course || 'NA'}_${data.semester || 'NA'}.pdf`.replace(/[^a-zA-Z0-9._-]/g, '_');
        // ------------------------------------------------------------------
        // PDF-Lib Template Injection
        // ------------------------------------------------------------------
        const templatePath = path_1.default.join(__dirname, '../../templates/blank_mentee_form.pdf');
        let pdfBytes;
        try {
            if (fs_1.default.existsSync(templatePath)) {
                // Load the provided template
                const templateBytes = fs_1.default.readFileSync(templatePath);
                const pdfDoc = await pdf_lib_1.PDFDocument.load(templateBytes);
                const pages = pdfDoc.getPages();
                const firstPage = pages[0]; // Assuming one page or we draw on first
                // Setup font
                const fontSize = 10;
                const font = await pdfDoc.embedFont(pdf_lib_1.StandardFonts.Helvetica);
                const drawOpts = { font, size: fontSize, color: (0, pdf_lib_1.rgb)(0, 0, 0) };
                const pageHeight = firstPage.getHeight();
                const { drawFromTop } = (0, templateCoords_1.createTopLeftTextDrawer)({
                    pageHeight,
                    fontSize,
                    drawText: (text, pos) => firstPage.drawText(text, { ...pos, ...drawOpts }),
                });
                // ---------------------------------------------------------------------------------
                // IMPORTANT: Use coordinates measured from the TOP of the page.
                // Most PDF editors show coordinates this way; this helper converts to pdf-lib's
                // bottom-left coordinate system automatically.
                //
                // Example: drawFromTop(value, X, Y_FROM_TOP)
                // ---------------------------------------------------------------------------------
                const debug = String(req.query.debug ?? '').trim() === '1' ||
                    String(req.query.debug ?? '').trim().toLowerCase() === 'true';
                // pdf-lib draws text from the font baseline.
                // Use font metrics to place the baseline relative to the printed line.
                const textHeight = font.heightAtSize(fontSize);
                const BASELINE_TUNE = 2;
                const toBottomY = (yFromTop) => pageHeight - yFromTop;
                const debugMark = (label, x, yFromTop, opts) => {
                    if (!debug)
                        return;
                    const y = toBottomY(yFromTop);
                    const size = 5;
                    const color = opts?.color ?? (0, pdf_lib_1.rgb)(1, 0, 0);
                    const thickness = 0.75;
                    firstPage.drawLine({ start: { x: x - size, y }, end: { x: x + size, y }, thickness, color });
                    firstPage.drawLine({ start: { x, y: y - size }, end: { x, y: y + size }, thickness, color });
                    firstPage.drawText(label, { x: x + 6, y: y + 2, font, size: 7, color });
                };
                const truncateToWidth = (text, maxWidth) => {
                    let t = text;
                    while (t.length > 0 && font.widthOfTextAtSize(t, fontSize) > maxWidth) {
                        t = t.slice(0, -1);
                    }
                    return t;
                };
                const wrapText = (text, maxWidth) => {
                    const words = text.replace(/\s+/g, ' ').trim().split(' ');
                    const lines = [];
                    let line = '';
                    for (const word of words) {
                        const next = line ? `${line} ${word}` : word;
                        if (font.widthOfTextAtSize(next, fontSize) <= maxWidth) {
                            line = next;
                            continue;
                        }
                        if (line)
                            lines.push(line);
                        // If a single word is too long, hard-truncate it.
                        if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
                            lines.push(truncateToWidth(word, maxWidth));
                            line = '';
                        }
                        else {
                            line = word;
                        }
                    }
                    if (line)
                        lines.push(line);
                    return lines;
                };
                // True blank-line starts (top-left coordinate system)
                const LINE_MAP = {
                    name: { x: 360, y: 135, maxWidth: 240 },
                    enrollment: { x: 360, y: 160, maxWidth: 240 },
                    blood_group: { x: 200, y: 200, maxWidth: 140 },
                    gender: { x: 380, y: 200, maxWidth: 140 },
                    student_email: { x: 260, y: 230, maxWidth: 320 },
                    course: { x: 120, y: 280, maxWidth: 140 },
                    branch: { x: 300, y: 280, maxWidth: 160 },
                    semester: { x: 480, y: 280, maxWidth: 100 },
                    career_aspirations: { x: 120, y: 500, multiline: true, maxWidth: 420, maxLines: 6, lineHeight: 12 },
                    disciplinary_record: { x: 120, y: 670, multiline: true, maxWidth: 420, maxLines: 4, lineHeight: 12 },
                };
                const drawLineField = (key, value) => {
                    const cfg = LINE_MAP[key];
                    if (!cfg)
                        return;
                    if (value === null || value === undefined) {
                        debugMark(String(key), cfg.x, cfg.y, { color: (0, pdf_lib_1.rgb)(0, 0.35, 1) });
                        return;
                    }
                    const raw = String(value).trim();
                    if (!raw) {
                        debugMark(String(key), cfg.x, cfg.y, { color: (0, pdf_lib_1.rgb)(0, 0.35, 1) });
                        return;
                    }
                    const finalY = cfg.y;
                    const drawY = finalY - textHeight + BASELINE_TUNE;
                    // Anchor marker (blue) and draw position (red)
                    debugMark(String(key), cfg.x, cfg.y, { color: (0, pdf_lib_1.rgb)(0, 0.35, 1) });
                    debugMark(String(key), cfg.x, drawY);
                    if (cfg.multiline) {
                        const maxWidth = cfg.maxWidth ?? 420;
                        const lineHeight = cfg.lineHeight ?? 12;
                        const maxLines = cfg.maxLines ?? 6;
                        const lines = wrapText(raw, maxWidth);
                        for (let i = 0; i < Math.min(lines.length, maxLines); i++) {
                            drawFromTop(lines[i], cfg.x, drawY + i * lineHeight);
                        }
                        return;
                    }
                    const maxWidth = cfg.maxWidth;
                    const text = maxWidth ? truncateToWidth(raw, maxWidth) : raw;
                    drawFromTop(text, cfg.x, drawY);
                };
                // Tip: download with `?debug=1` to see anchor (blue) and final (red) markers.
                drawLineField('name', data.name);
                drawLineField('enrollment', data.enrollment);
                drawLineField('blood_group', data.blood_group);
                drawLineField('gender', data.gender);
                drawLineField('student_email', data.student_email);
                drawLineField('course', data.course);
                drawLineField('branch', data.branch);
                drawLineField('semester', data.semester);
                drawLineField('career_aspirations', data.career_aspirations);
                drawLineField('disciplinary_record', data.disciplinary_record);
                pdfBytes = await pdfDoc.save();
            }
            else {
                // Fallback: Generate a blank PDF with just text if template is missing
                const pdfDoc = await pdf_lib_1.PDFDocument.create();
                const page = pdfDoc.addPage();
                const font = await pdfDoc.embedFont(pdf_lib_1.StandardFonts.Helvetica);
                let y = page.getHeight() - 50;
                const x = 50;
                page.drawText('Mentee Registration Form (Template Missing!)', { x, y, font, size: 16 });
                y -= 30;
                const dumpField = (label, val) => {
                    page.drawText(`${label}: ${val ?? ''}`, { x, y, font, size: 11 });
                    y -= 20;
                    if (y < 50) {
                        // pagination stub
                    }
                };
                dumpField('Name', data.name);
                dumpField('Enrollment', data.enrollment);
                pdfBytes = await pdfDoc.save();
            }
        }
        catch (e) {
            console.error('Error generating PDF from template:', e);
            throw e;
        }
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Length', pdfBytes.length);
        res.end(Buffer.from(pdfBytes));
    }
    catch (err) {
        console.error('mentee-form pdf error', err);
        return res.status(500).json({ ok: false, error: String(err) });
    }
});
exports.default = router;
