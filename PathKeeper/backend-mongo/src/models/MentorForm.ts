import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IMentorForm extends Document {
  mentorId: Types.ObjectId;
  data: any;
  createdAt: Date;
  updatedAt: Date;
}

const mentorFormSchema = new Schema<IMentorForm>(
  {
    mentorId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    data: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

export const MentorForm = mongoose.model<IMentorForm>('MentorForm', mentorFormSchema);
