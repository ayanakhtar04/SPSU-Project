import { Router } from 'express';
import { authRequired, requireMentorOrTeacher } from '../middleware/auth';
import { getMentorStudents } from '../controllers/assignmentController';

const router = Router();

// Mentor/teacher APIs
router.get('/students', authRequired, requireMentorOrTeacher, getMentorStudents);

export default router;
