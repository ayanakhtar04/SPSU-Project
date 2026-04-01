import { Request, Response, NextFunction } from 'express';
import { AuthedRequest } from '../middleware/auth';
import {
  assignMentorToStudent,
  listAssignments,
  getAssignedStudentsForMentor,
  getAssignedMentorForStudent,
} from '../services/assignmentService';

export async function postAssignment(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const body = (req.body || {}) as any;
    const studentId = body.studentId || body.studentID || body.student_id;
    const mentorId = body.mentorId || body.mentorID || body.mentor_id;
    if (!studentId || !mentorId) {
      return res.status(400).json({
        ok: false,
        error: 'Missing studentId or mentorId',
      });
    }

    const assignment = await assignMentorToStudent({ studentId, mentorId, assignedBy: req.user!.id });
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
  } catch (e) {
    next(e);
  }
}

export async function getAssignments(_req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const list = await listAssignments();
    return res.json({
      ok: true,
      data: list.map((a: any) => ({
        id: a._id.toString(),
        studentId: a.studentId.toString(),
        mentorId: a.mentorId.toString(),
        assignedBy: a.assignedBy.toString(),
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
      })),
    });
  } catch (e) {
    next(e);
  }
}

export async function getMentorStudents(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const students = await getAssignedStudentsForMentor(req.user!.id);
    return res.json({ ok: true, data: students.map((s: any) => ({ ...s, id: s._id.toString() })) });
  } catch (e) {
    next(e);
  }
}

export async function getStudentMentor(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    // studentId is resolved elsewhere (route), this controller expects it injected
    const studentId = (req as any).studentId as string | undefined;
    if (!studentId) return res.status(400).json({ ok: false, error: 'Missing studentId' });

    const mentor = await getAssignedMentorForStudent(studentId);
    return res.json({ ok: true, mentor });
  } catch (e) {
    next(e);
  }
}
