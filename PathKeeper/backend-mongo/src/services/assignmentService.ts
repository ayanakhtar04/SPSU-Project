import { Types } from 'mongoose';
import { MentorAssignment } from '../models/MentorAssignment';
import { Student } from '../models/Student';
import { User } from '../models/User';

export async function assignMentorToStudent(opts: {
  studentId: string;
  mentorId: string;
  assignedBy: string;
}) {
  const studentObjectId = new Types.ObjectId(opts.studentId);
  const mentorObjectId = new Types.ObjectId(opts.mentorId);
  const assignedByObjectId = new Types.ObjectId(opts.assignedBy);

  const student = await Student.findById(studentObjectId);
  if (!student) throw Object.assign(new Error('Student not found'), { status: 404 });

  const mentor = await User.findById(mentorObjectId);
  if (!mentor) throw Object.assign(new Error('Mentor not found'), { status: 404 });
  if (mentor.role !== 'mentor' && mentor.role !== 'teacher') {
    throw Object.assign(new Error('mentorId must be a mentor/teacher'), { status: 400 });
  }

  const assignedByUser = await User.findById(assignedByObjectId);
  if (!assignedByUser) throw Object.assign(new Error('AssignedBy user not found'), { status: 404 });
  if (assignedByUser.role !== 'coordinator' && assignedByUser.role !== 'counselor') {
    throw Object.assign(new Error('Only coordinators can assign mentors'), { status: 403 });
  }

  const assignment = await MentorAssignment.findOneAndUpdate(
    { studentId: studentObjectId },
    { $set: { mentorId: mentorObjectId, assignedBy: assignedByObjectId } },
    { upsert: true, new: true }
  );

  // Backward compatibility: keep Student.mentorId in sync
  student.mentorId = mentorObjectId;
  await student.save();

  return assignment;
}

export async function listAssignments() {
  return MentorAssignment.find().sort({ updatedAt: -1 }).lean();
}

export async function getStudentsWithoutMentor() {
  // Prefer MentorAssignment existence; Student.mentorId is kept in sync.
  const students = await Student.find({ $or: [{ mentorId: null }, { mentorId: { $exists: false } }] }).lean();
  return students;
}

export async function getAssignedStudentsForMentor(mentorUserId: string) {
  const mentorObjectId = new Types.ObjectId(mentorUserId);
  const students = await Student.find({ mentorId: mentorObjectId }).sort({ createdAt: -1 }).lean();
  return students;
}

export async function getAssignedMentorForStudent(studentId: string) {
  const studentObjectId = new Types.ObjectId(studentId);
  const assignment = await MentorAssignment.findOne({ studentId: studentObjectId }).lean();
  if (!assignment) return null;
  const mentor = await User.findById(assignment.mentorId).select('name email role').lean();
  if (!mentor) return null;
  return { id: mentor._id.toString(), name: mentor.name, email: mentor.email, role: mentor.role };
}
