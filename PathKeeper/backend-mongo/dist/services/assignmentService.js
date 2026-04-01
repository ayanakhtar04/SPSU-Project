"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assignMentorToStudent = assignMentorToStudent;
exports.listAssignments = listAssignments;
exports.getStudentsWithoutMentor = getStudentsWithoutMentor;
exports.getAssignedStudentsForMentor = getAssignedStudentsForMentor;
exports.getAssignedMentorForStudent = getAssignedMentorForStudent;
const mongoose_1 = require("mongoose");
const MentorAssignment_1 = require("../models/MentorAssignment");
const Student_1 = require("../models/Student");
const User_1 = require("../models/User");
async function assignMentorToStudent(opts) {
    const studentObjectId = new mongoose_1.Types.ObjectId(opts.studentId);
    const mentorObjectId = new mongoose_1.Types.ObjectId(opts.mentorId);
    const assignedByObjectId = new mongoose_1.Types.ObjectId(opts.assignedBy);
    const student = await Student_1.Student.findById(studentObjectId);
    if (!student)
        throw Object.assign(new Error('Student not found'), { status: 404 });
    const mentor = await User_1.User.findById(mentorObjectId);
    if (!mentor)
        throw Object.assign(new Error('Mentor not found'), { status: 404 });
    if (mentor.role !== 'mentor' && mentor.role !== 'teacher') {
        throw Object.assign(new Error('mentorId must be a mentor/teacher'), { status: 400 });
    }
    const assignedByUser = await User_1.User.findById(assignedByObjectId);
    if (!assignedByUser)
        throw Object.assign(new Error('AssignedBy user not found'), { status: 404 });
    if (assignedByUser.role !== 'coordinator' && assignedByUser.role !== 'counselor') {
        throw Object.assign(new Error('Only coordinators can assign mentors'), { status: 403 });
    }
    const assignment = await MentorAssignment_1.MentorAssignment.findOneAndUpdate({ studentId: studentObjectId }, { $set: { mentorId: mentorObjectId, assignedBy: assignedByObjectId } }, { upsert: true, new: true });
    // Backward compatibility: keep Student.mentorId in sync
    student.mentorId = mentorObjectId;
    await student.save();
    return assignment;
}
async function listAssignments() {
    return MentorAssignment_1.MentorAssignment.find().sort({ updatedAt: -1 }).lean();
}
async function getStudentsWithoutMentor() {
    // Prefer MentorAssignment existence; Student.mentorId is kept in sync.
    const students = await Student_1.Student.find({ $or: [{ mentorId: null }, { mentorId: { $exists: false } }] }).lean();
    return students;
}
async function getAssignedStudentsForMentor(mentorUserId) {
    const mentorObjectId = new mongoose_1.Types.ObjectId(mentorUserId);
    const students = await Student_1.Student.find({ mentorId: mentorObjectId }).sort({ createdAt: -1 }).lean();
    return students;
}
async function getAssignedMentorForStudent(studentId) {
    const studentObjectId = new mongoose_1.Types.ObjectId(studentId);
    const assignment = await MentorAssignment_1.MentorAssignment.findOne({ studentId: studentObjectId }).lean();
    if (!assignment)
        return null;
    const mentor = await User_1.User.findById(assignment.mentorId).select('name email role').lean();
    if (!mentor)
        return null;
    return { id: mentor._id.toString(), name: mentor.name, email: mentor.email, role: mentor.role };
}
