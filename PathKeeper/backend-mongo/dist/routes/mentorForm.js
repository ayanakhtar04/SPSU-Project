"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const auth_1 = require("../middleware/auth");
const MentorForm_1 = require("../models/MentorForm");
const User_1 = require("../models/User");
const Student_1 = require("../models/Student");
const pdf_lib_1 = require("pdf-lib");
const router = express_1.default.Router();
function isMentorRole(role) {
    return role === 'mentor' || role === 'admin' || role === 'teacher' || role === 'coordinator' || role === 'counselor';
}
// Save or update mentor form (mentor only)
router.post('/', auth_1.authRequired, async (req, res) => {
    try {
        const userCtx = req.user;
        if (!isMentorRole(userCtx.role)) {
            return res.status(403).json({ ok: false, error: 'Only mentors may submit form' });
        }
        const payload = req.body || {};
        await MentorForm_1.MentorForm.findOneAndUpdate({ mentorId: userCtx.id }, { $set: { data: payload } }, { upsert: true, new: true });
        return res.json({ ok: true, data: payload });
    }
    catch (err) {
        console.error('mentor-form POST / error', err);
        return res.status(500).json({ ok: false, error: String(err) });
    }
});
// Get mentor form (mentor themselves, admin, or their assigned students)
router.get('/:mentorId', auth_1.authRequired, async (req, res) => {
    try {
        const userCtx = req.user;
        const { mentorId } = req.params;
        let allow = false;
        if (userCtx.id === mentorId)
            allow = true;
        else if (userCtx.role === 'admin' || userCtx.role === 'coordinator' || userCtx.role === 'counselor')
            allow = true;
        else if (userCtx.role === 'viewer') {
            const u = await User_1.User.findById(userCtx.id).lean();
            if (u) {
                const s = await Student_1.Student.findOne({ email: u.email }).lean();
                const assignedMentorId = s?.mentorId ? s.mentorId.toString() : null;
                if (assignedMentorId && assignedMentorId === mentorId)
                    allow = true;
            }
        }
        if (!allow)
            return res.status(403).json({ ok: false, error: 'Forbidden' });
        const mf = await MentorForm_1.MentorForm.findOne({ mentorId }).lean();
        if (!mf)
            return res.status(404).json({ ok: false, error: 'Not found' });
        return res.json({ ok: true, data: mf.data || {} });
    }
    catch (err) {
        console.error('mentor-form GET error', err);
        return res.status(500).json({ ok: false, error: String(err) });
    }
});
// Download mentor form as a simple PDF (mentor themselves, admin/coordinator, or their assigned students)
router.get('/:mentorId/pdf', auth_1.authRequired, async (req, res) => {
    try {
        const userCtx = req.user;
        const { mentorId } = req.params;
        let allow = false;
        if (userCtx.id === mentorId)
            allow = true;
        else if (userCtx.role === 'admin' || userCtx.role === 'coordinator' || userCtx.role === 'counselor')
            allow = true;
        else if (userCtx.role === 'viewer') {
            const u = await User_1.User.findById(userCtx.id).lean();
            if (u) {
                const s = await Student_1.Student.findOne({ email: u.email }).lean();
                const assignedMentorId = s?.mentorId ? s.mentorId.toString() : null;
                if (assignedMentorId && assignedMentorId === mentorId)
                    allow = true;
            }
        }
        if (!allow)
            return res.status(403).json({ ok: false, error: 'Forbidden' });
        const mf = await MentorForm_1.MentorForm.findOne({ mentorId }).lean();
        const data = mf?.data || {};
        const pdfDoc = await pdf_lib_1.PDFDocument.create();
        const page = pdfDoc.addPage();
        const font = await pdfDoc.embedFont(pdf_lib_1.StandardFonts.Helvetica);
        const fontBold = await pdfDoc.embedFont(pdf_lib_1.StandardFonts.HelveticaBold);
        const margin = 48;
        const lineH = 16;
        let y = page.getHeight() - margin;
        const drawLine = (label, value) => {
            const v = value === null || value === undefined ? '' : String(value);
            page.drawText(label, { x: margin, y, font: fontBold, size: 11, color: (0, pdf_lib_1.rgb)(0, 0, 0) });
            page.drawText(v, { x: margin + 160, y, font, size: 11, color: (0, pdf_lib_1.rgb)(0, 0, 0) });
            y -= lineH;
        };
        page.drawText('Mentor Profile Form', { x: margin, y, font: fontBold, size: 16, color: (0, pdf_lib_1.rgb)(0, 0, 0) });
        y -= 24;
        drawLine('Full Name', data.fullName);
        drawLine('Department', data.department);
        drawLine('Expertise / Domain', data.expertise);
        drawLine('Experience (Years)', data.experienceYears);
        drawLine('Max Mentees', data.maxMentees);
        drawLine('Availability', data.availability);
        drawLine('Contact Preference', data.contactPreference);
        drawLine('LinkedIn', data.linkedIn);
        drawLine('Office Location', data.officeLocation);
        y -= 8;
        page.drawText('Bio / About Me', { x: margin, y, font: fontBold, size: 11, color: (0, pdf_lib_1.rgb)(0, 0, 0) });
        y -= 16;
        const bio = (data.bio === null || data.bio === undefined) ? '' : String(data.bio);
        const maxWidth = page.getWidth() - margin * 2;
        const words = bio.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
        let line = '';
        const pushLine = (text) => {
            if (!text)
                return;
            page.drawText(text, { x: margin, y, font, size: 11, color: (0, pdf_lib_1.rgb)(0, 0, 0), maxWidth });
            y -= lineH;
        };
        for (const w of words) {
            const next = line ? `${line} ${w}` : w;
            if (font.widthOfTextAtSize(next, 11) <= maxWidth) {
                line = next;
            }
            else {
                pushLine(line);
                line = w;
            }
            if (y < margin + 40)
                break;
        }
        pushLine(line);
        const pdfBytes = await pdfDoc.save();
        const safeName = String(data.fullName || 'mentor').replace(/[^a-zA-Z0-9._-]/g, '_');
        const filename = `mentor-form-${safeName}.pdf`;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Length', pdfBytes.length);
        return res.end(Buffer.from(pdfBytes));
    }
    catch (err) {
        console.error('mentor-form pdf error', err);
        return res.status(500).json({ ok: false, error: String(err) });
    }
});
exports.default = router;
