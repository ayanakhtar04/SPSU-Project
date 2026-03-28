import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IMenteeForm extends Document {
  studentId: Types.ObjectId;
  data: any;
  createdAt: Date;
  updatedAt: Date;
}

const menteeFormSchema = new Schema<IMenteeForm>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true, unique: true },
    data: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

export const MenteeForm = mongoose.model<IMenteeForm>('MenteeForm', menteeFormSchema);
