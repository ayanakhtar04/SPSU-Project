import mongoose, { Schema, Document } from 'mongoose';

export type UserRole = 'viewer' | 'student' | 'mentor' | 'teacher' | 'coordinator' | 'counselor' | 'admin';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, index: true },
  passwordHash: { type: String, required: true },
  role: { type: String, required: true, enum: ['viewer','student','mentor','teacher','coordinator','counselor','admin'], default: 'viewer' },
}, { timestamps: true });

export const User = mongoose.model<IUser>('User', UserSchema);
