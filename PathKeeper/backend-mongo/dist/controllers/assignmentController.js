"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.postAssignment = postAssignment;
exports.getAssignments = getAssignments;
exports.getMentorStudents = getMentorStudents;
exports.getStudentMentor = getStudentMentor;
const assignmentService_1 = require("../services/assignmentService");
async function postAssignment(req, res, next) {
    try {
        const body = (req.body || {});
        const studentId = body.studentId || body.studentID || body.student_id;
        const mentorId = body.mentorId || body.mentorID || body.mentor_id;
        if (!studentId || !mentorId) {
            return res.status(400).json({
                ok: false,
                error: 'Missing studentId or mentorId',
            });
        }
        const assignment = await (0, assignmentService_1.assignMentorToStudent)({ studentId, mentorId, assignedBy: req.user.id });
        return res.json({
            ok: true,
            assignment: {
                id: assignment._id.toString(),
                studentId: assignment.studentId.toString(),
                mentorId: assignment.mentorId.toString(),
                assignedBy: assignment.assignedBy.toString(),
                createdAt: assignment.createdAt,
                updatedAt: assignment.updatedAt,
            },
        });
    }
    catch (e) {
        next(e);
    }
}
async function getAssignments(_req, res, next) {
    try {
        const list = await (0, assignmentService_1.listAssignments)();
        return res.json({
            ok: true,
            data: list.map((a) => ({
                id: a._id.toString(),
                studentId: a.studentId.toString(),
                mentorId: a.mentorId.toString(),
                assignedBy: a.assignedBy.toString(),
                createdAt: a.createdAt,
                updatedAt: a.updatedAt,
            })),
        });
    }
    catch (e) {
        next(e);
    }
}
async function getMentorStudents(req, res, next) {
    try {
        const students = await (0, assignmentService_1.getAssignedStudentsForMentor)(req.user.id);
        return res.json({ ok: true, data: students.map((s) => ({ ...s, id: s._id.toString() })) });
    }
    catch (e) {
        next(e);
    }
}
async function getStudentMentor(req, res, next) {
    try {
        // studentId is resolved elsewhere (route), this controller expects it injected
        const studentId = req.studentId;
        if (!studentId)
            return res.status(400).json({ ok: false, error: 'Missing studentId' });
        const mentor = await (0, assignmentService_1.getAssignedMentorForStudent)(studentId);
        return res.json({ ok: true, mentor });
    }
    catch (e) {
        next(e);
    }
}
