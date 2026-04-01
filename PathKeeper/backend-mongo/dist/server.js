"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const morgan_1 = __importDefault(require("morgan"));
const env_1 = require("./config/env");
const db_1 = require("./config/db");
const auth_1 = __importDefault(require("./routes/auth"));
const students_1 = __importDefault(require("./routes/students"));
const menteeForm_1 = __importDefault(require("./routes/menteeForm"));
const mentorForm_1 = __importDefault(require("./routes/mentorForm"));
const assignments_1 = __importDefault(require("./routes/assignments"));
const mentor_1 = __importDefault(require("./routes/mentor"));
const student_1 = __importDefault(require("./routes/student"));
const users_1 = __importDefault(require("./routes/users"));
const errorHandler_1 = require("./middleware/errorHandler");
async function main() {
    await (0, db_1.connectMongo)();
    const app = (0, express_1.default)();
    app.use((0, helmet_1.default)());
    app.use((0, cors_1.default)());
    app.use(express_1.default.json({ limit: '10mb' }));
    app.use(express_1.default.urlencoded({ extended: true }));
    app.use((0, morgan_1.default)('dev'));
    app.get('/health', (_req, res) => res.json({ ok: true }));
    // Frontend expects this path in some places.
    app.get('/api/health', (_req, res) => res.json({ ok: true }));
    app.use('/api/auth', auth_1.default);
    app.use('/api/students', students_1.default);
    app.use('/api/mentee-form', menteeForm_1.default);
    app.use('/api/mentor-form', mentorForm_1.default);
    app.use('/api/assignments', assignments_1.default);
    app.use('/api/mentor', mentor_1.default);
    app.use('/api/student', student_1.default);
    app.use('/api/users', users_1.default);
    // TODO: mount /api/users, /playbooks, /mentee-form, /mentor-form, /notifications, /admin/metrics, etc.
    app.use(errorHandler_1.notFoundHandler);
    app.use(errorHandler_1.errorHandler);
    app.listen(env_1.CONFIG.PORT, () => {
        console.log(`Backend Mongo server listening on port ${env_1.CONFIG.PORT}`);
    });
}
main().catch((err) => {
    console.error('Fatal startup error', err);
    process.exit(1);
});
