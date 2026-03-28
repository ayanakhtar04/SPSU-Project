import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IMentorAssignment extends Document {
  studentId: Types.ObjectId;
  mentorId: Types.ObjectId;
  assignedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const MentorAssignmentSchema = new Schema<IMentorAssignment>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true, index: true, unique: true },
    mentorId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    assignedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true }
);

export const MentorAssignment = mongoose.model<IMentorAssignment>('MentorAssignment', MentorAssignmentSchema);
