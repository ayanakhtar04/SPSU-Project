"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const User_1 = require("../models/User");
const Student_1 = require("../models/Student");
const assignmentController_1 = require("../controllers/assignmentController");
const router = (0, express_1.Router)();
// Student APIs
router.get('/mentor', auth_1.authRequired, async (req, res, next) => {
    try {
        if (req.user?.role !== 'viewer' && req.user?.kind !== 'student') {
            return res.status(403).json({ ok: false, error: 'Student role required' });
        }
        // Prefer JWT sub (Student._id). Fallback: resolve by email.
        let studentId = req.user?.sub;
        if (!studentId) {
            const u = await User_1.User.findById(req.user.id).lean();
            if (!u)
                return res.status(404).json({ ok: false, error: 'User not found' });
            const s = await Student_1.Student.findOne({ email: u.email }).lean();
            if (!s?._id)
                return res.status(404).json({ ok: false, error: 'Student record not found' });
            studentId = s._id.toString();
        }
        req.studentId = studentId;
        return (0, assignmentController_1.getStudentMentor)(req, res, next);
    }
    catch (e) {
        next(e);
    }
});
exports.default = router;
