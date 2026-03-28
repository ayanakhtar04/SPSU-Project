"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.app = void 0;
exports.createServer = createServer;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const helmet_1 = __importDefault(require("helmet"));
const swagger_ui_express_1 = __importDefault(require("swagger-ui-express"));
const yaml_1 = __importDefault(require("yaml"));
const env_1 = require("./config/env");
const logger_1 = require("./logging/logger");
const errorHandler_1 = require("./middleware/errorHandler");
const logger_2 = require("./middleware/logger");
const routes_1 = __importDefault(require("./routes"));
const routes_auth_1 = __importDefault(require("./routes.auth"));
const routes_ml_1 = __importDefault(require("./routes.ml"));
const routes_students_1 = __importDefault(require("./routes.students"));
const routes_auth_extended_1 = __importDefault(require("./routes.auth.extended"));
const routes_users_1 = __importDefault(require("./routes.users"));
const routes_signup_1 = __importDefault(require("./routes.signup"));
const routes_playbooks_1 = __importDefault(require("./routes.playbooks"));
const routes_meetings_1 = __importDefault(require("./routes.meetings"));
const routes_notifications_1 = __importDefault(require("./routes.notifications"));
const routes_riskConfig_1 = __importDefault(require("./routes.riskConfig"));
const routes_admin_metrics_1 = __importDefault(require("./routes.admin.metrics"));
function createServer() {
    const app = (0, express_1.default)();
    // Security headers
    app.use((0, helmet_1.default)());
    const allowlist = env_1.CONFIG.CORS_ORIGINS;
    app.use((0, cors_1.default)({
        origin: (origin, cb) => {
            if (!origin)
                return cb(null, true);
            if (!allowlist.length || allowlist.includes(origin))
                return cb(null, true);
            return cb(new Error('CORS not allowed'), false);
        },
        credentials: true
    }));
    app.use(express_1.default.json({ limit: '100kb' }));
    app.use(express_1.default.text({ type: 'text/csv', limit: '1mb' }));
    app.use(logger_2.requestLogger);
    const loginLimiter = (0, express_rate_limit_1.default)({
        windowMs: 5 * 60 * 1000,
        max: 20,
        standardHeaders: true,
        legacyHeaders: false,
        message: { ok: false, error: 'Too many login attempts, please try later', status: 429 }
    });
    app.use('/api/auth/login', loginLimiter);
    app.use('/api/auth', routes_auth_1.default);
    app.use('/api/auth', routes_auth_extended_1.default); // student & teacher flows
    app.use('/api/signup', routes_signup_1.default); // student invite/activation flows
    app.use('/api/ml', routes_ml_1.default);
    app.use('/api/students', routes_students_1.default);
    app.use('/api/users', routes_users_1.default);
    app.use('/api/playbooks', routes_playbooks_1.default);
    app.use('/api/meetings', routes_meetings_1.default);
    app.use('/api', routes_notifications_1.default); // notify & assist endpoints
    app.use('/api', routes_riskConfig_1.default); // risk model configuration
    app.use('/api', routes_admin_metrics_1.default); // admin metrics endpoints
    try {
        const specPath = path_1.default.join(process.cwd(), 'src', 'openapi.yaml');
        if (fs_1.default.existsSync(specPath)) {
            const raw = fs_1.default.readFileSync(specPath, 'utf8');
            const doc = yaml_1.default.parse(raw);
            app.use('/api/docs', swagger_ui_express_1.default.serve, swagger_ui_express_1.default.setup(doc));
            logger_1.logger.info({ specPath }, 'openapi:loaded');
        }
        else {
            logger_1.logger.warn({ specPath }, 'openapi:missing');
        }
    }
    catch (e) {
        logger_1.logger.error({ err: e }, 'openapi:load-failed');
    }
    app.use('/api', routes_1.default);
    // Health check endpoint for proxy and readiness
    app.get('/api/health', (_req, res) => res.json({ ok: true, ts: Date.now() }));
    app.get('/', (_req, res) => { res.send('PathKeepers Backend API'); });
    app.use(errorHandler_1.notFoundHandler);
    app.use(errorHandler_1.errorHandler);
    return app;
}
const app = createServer();
exports.app = app;
let httpServer;
function start() {
    try {
        httpServer = app.listen(env_1.CONFIG.PORT, '0.0.0.0', () => {
            if (!httpServer)
                return;
            const addr = httpServer.address();
            const corsOriginsCount = env_1.CONFIG.CORS_ORIGINS.length;
            logger_1.logger.info({ addr, port: env_1.CONFIG.PORT, corsOrigins: corsOriginsCount, jwtSecretLen: env_1.CONFIG.JWT_SECRET.length }, 'server:start');
        });
        setInterval(() => logger_1.logger.debug({ ts: Date.now() }, 'heartbeat'), 10000);
        httpServer.on('error', (err) => {
            logger_1.logger.error({ err }, 'server:error');
        });
    }
    catch (err) {
        logger_1.logger.fatal({ err }, 'server:startup-fatal');
    }
}
async function shutdown(signal) {
    logger_1.logger.warn({ signal }, 'shutdown:init');
    const timeoutMs = 8000;
    const deadline = setTimeout(() => {
        logger_1.logger.fatal({ signal }, 'shutdown:forced-exit');
        process.exit(1);
    }, timeoutMs).unref();
    try {
        if (httpServer) {
            await new Promise((resolve) => httpServer?.close(() => resolve()));
            logger_1.logger.info({ signal }, 'shutdown:http-closed');
        }
        // Future: close DB connections, flush metrics, etc.
        clearTimeout(deadline);
        logger_1.logger.info({ signal }, 'shutdown:complete');
        process.exit(0);
    }
    catch (err) {
        logger_1.logger.error({ err, signal }, 'shutdown:error');
        process.exit(1);
    }
}
['SIGINT', 'SIGTERM'].forEach(sig => {
    process.on(sig, () => shutdown(sig));
});
// Avoid automatically starting the HTTP listener during test runs to prevent port conflicts.
if (env_1.CONFIG.NODE_ENV !== 'test') {
    start();
}
