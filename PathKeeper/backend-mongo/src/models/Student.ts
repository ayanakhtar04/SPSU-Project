import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IStudent extends Document {
  name: string;
  email: string;
  studentCode: string;
  program?: string | null;
  year?: number | null;
  mentorId?: Types.ObjectId | null;
  attendancePercent?: number | null;
  cgpa?: number | null;
  assignmentsCompleted?: number | null;
  assignmentsTotal?: number | null;
  mentorAcademicNote?: string | null;
  subjects?: { name:string; score?:number }[];
  createdAt: Date;
  updatedAt: Date;
}

const StudentSchema = new Schema<IStudent>({
  name: { type: String, required: true },
  email: { type: String, required: true },
  studentCode: { type: String, required: true, unique: true },
  program: { type: String },
  year: { type: Number },
  mentorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  attendancePercent: { type: Number },
  cgpa: { type: Number },
  assignmentsCompleted: { type: Number },
  assignmentsTotal: { type: Number },
  mentorAcademicNote: { type: String },
  subjects: [{ name: String, score: Number }],
}, { timestamps: true });

export const Student = mongoose.model<IStudent>('Student', StudentSchema);
