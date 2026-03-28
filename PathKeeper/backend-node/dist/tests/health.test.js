"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const helmet_1 = __importDefault(require("helmet"));
const supertest_1 = __importDefault(require("supertest"));
const vitest_1 = require("vitest");
const errorHandler_1 = require("../src/middleware/errorHandler");
const logger_1 = require("../src/middleware/logger");
const routes_1 = __importDefault(require("../src/routes"));
const routes_auth_1 = __importDefault(require("../src/routes.auth"));
const routes_ml_1 = __importDefault(require("../src/routes.ml"));
// Build an app instance mirroring production middleware order (minus rate limiting for speed)
function buildApp() {
    const app = (0, express_1.default)();
    app.use((0, helmet_1.default)());
    app.use((0, cors_1.default)());
    app.use(express_1.default.json());
    app.use(logger_1.requestLogger);
    app.use('/api/auth', routes_auth_1.default);
    app.use('/api/ml', routes_ml_1.default);
    app.use('/api', routes_1.default);
    app.use(errorHandler_1.notFoundHandler);
    app.use(errorHandler_1.errorHandler);
    return app;
}
(0, vitest_1.describe)('Health & basic routes', () => {
    const app = buildApp();
    (0, vitest_1.it)('GET /api/health returns ok', async () => {
        const res = await (0, supertest_1.default)(app).get('/api/health');
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body).toHaveProperty('status', 'ok');
        (0, vitest_1.expect)(res.body).toHaveProperty('usersSeeded');
    });
    (0, vitest_1.it)('POST /api/auth/login succeeds with seed admin password', async () => {
        const res = await (0, supertest_1.default)(app)
            .post('/api/auth/login')
            .send({ email: 'admin@pathkeepers.local', password: 'Admin@123' });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body).toHaveProperty('token');
    });
    (0, vitest_1.it)('POST /api/ml/predict returns a prediction', async () => {
        const res = await (0, supertest_1.default)(app)
            .post('/api/ml/predict')
            .send({ features: [1, 2, 3] });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.ok).toBe(true);
        (0, vitest_1.expect)(res.body.prediction).toHaveProperty('riskScore');
    });
    (0, vitest_1.it)('POST /api/ml/train requires auth', async () => {
        const res = await (0, supertest_1.default)(app)
            .post('/api/ml/train')
            .send({});
        (0, vitest_1.expect)(res.status).toBe(401);
    });
});
