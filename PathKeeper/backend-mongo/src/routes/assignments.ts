import { Router } from 'express';
import { authRequired, requireCounselor } from '../middleware/auth';
import { postAssignment, getAssignments } from '../controllers/assignmentController';

const router = Router();

// Counselor-only
router.post('/', authRequired, requireCounselor, postAssignment);
router.get('/', authRequired, requireCounselor, getAssignments);

export default router;
