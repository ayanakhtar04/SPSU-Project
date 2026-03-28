"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const assignmentController_1 = require("../controllers/assignmentController");
const router = (0, express_1.Router)();
// Counselor-only
router.post('/', auth_1.authRequired, auth_1.requireCounselor, assignmentController_1.postAssignment);
router.get('/', auth_1.authRequired, auth_1.requireCounselor, assignmentController_1.getAssignments);
exports.default = router;
