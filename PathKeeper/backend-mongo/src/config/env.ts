import dotenv from 'dotenv';

dotenv.config();

export const CONFIG = {
  PORT: parseInt(process.env.PORT || '5000', 10),
  MONGO_URI: process.env.MONGO_URI || 'mongodb://localhost:27017/pathkeeper',
  JWT_SECRET: process.env.JWT_SECRET || 'dev-secret-change-me',
  COUNSELOR_SIGNUP_SECRET: process.env.COUNSELOR_SIGNUP_SECRET || '',
};
