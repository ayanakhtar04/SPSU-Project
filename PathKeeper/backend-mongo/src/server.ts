import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import { CONFIG } from './config/env';
import { connectMongo } from './config/db';
import authRouter from './routes/auth';
import studentsRouter from './routes/students';
import menteeFormRouter from './routes/menteeForm';
import mentorFormRouter from './routes/mentorForm';
import assignmentsRouter from './routes/assignments';
import mentorRouter from './routes/mentor';
import studentRouter from './routes/student';
import usersRouter from './routes/users';
import { notFoundHandler, errorHandler } from './middleware/errorHandler';

async function main() {
  await connectMongo();
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(morgan('dev'));

  app.get('/health', (_req, res) => res.json({ ok: true }));
  // Frontend expects this path in some places.
  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  app.use('/api/auth', authRouter);
  app.use('/api/students', studentsRouter);
    app.use('/api/mentee-form', menteeFormRouter);
    app.use('/api/mentor-form', mentorFormRouter);
  app.use('/api/assignments', assignmentsRouter);
  app.use('/api/mentor', mentorRouter);
  app.use('/api/student', studentRouter);
  app.use('/api/users', usersRouter);
  // TODO: mount /api/users, /playbooks, /mentee-form, /mentor-form, /notifications, /admin/metrics, etc.

  app.use(notFoundHandler);
  app.use(errorHandler);

  app.listen(CONFIG.PORT, () => {
    console.log(`Backend Mongo server listening on port ${CONFIG.PORT}`);
  });
}

main().catch((err) => {
  console.error('Fatal startup error', err);
  process.exit(1);
});
