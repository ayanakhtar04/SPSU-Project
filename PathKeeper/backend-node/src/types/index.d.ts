export interface User {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'coordinator' | 'counselor' | 'viewer' | 'mentor';
  passwordHash: string; // Placeholder until real auth
  createdAt: Date;
}
