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
const router = express_1.default.Router();
function isMentorRole(role) {
    return role === 'mentor' || role === 'admin' || role === 'teacher' || role === 'counselor';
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
        else if (userCtx.role === 'admin' || userCtx.role === 'counselor')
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
exports.default = router;
