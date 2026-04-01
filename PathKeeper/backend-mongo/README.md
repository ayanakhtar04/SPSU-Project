# PathKeeper Backend (Mongo + Express + TypeScript)

This backend is a fresh Node.js + Express + TypeScript + MongoDB implementation designed to work with the existing React frontend under `PathKeeper/frontend`, without changing the UI.

- No ML or risk-analysis endpoints are implemented.
- All authentication is JWT-based with role support (viewer/student, mentor, teacher, coordinator, admin). (`counselor` is supported as a legacy alias.)

## Quick start

1. Install dependencies:

```bash
cd "PathKeeper/backend-mongo"
npm install
```

2. Create a `.env` file in this folder:

```bash
MONGO_URI=mongodb://localhost:27017/pathkeeper
JWT_SECRET=change-me
PORT=5000
```

3. Run the dev server:

```bash
npm run dev
```

4. Point the frontend to this backend by setting (in `PathKeeper/frontend/.env.local` or similar):

```bash
VITE_BACKEND_URL=http://localhost:5000
```

## Implemented routes (initial)

- `POST /api/auth/student/signup`
- `POST /api/auth/student/login`
- `POST /api/auth/mentor/signup`
- `POST /api/auth/mentor/login`
- `POST /api/auth/teacher/signup`
- `POST /api/auth/teacher/login`
- `POST /api/auth/login` (admin/other roles)
- `GET /api/auth/me`
- `PATCH /api/auth/me`
- `POST /api/auth/me/password`

More routes for students, mentor-mentee assignment, forms, notifications, and admin dashboards will be added to match the existing frontend usage.
