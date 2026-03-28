"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const assignmentController_1 = require("../controllers/assignmentController");
const router = (0, express_1.Router)();
// Mentor/teacher APIs
router.get('/students', auth_1.authRequired, auth_1.requireMentorOrTeacher, assignmentController_1.getMentorStudents);
exports.default = router;
