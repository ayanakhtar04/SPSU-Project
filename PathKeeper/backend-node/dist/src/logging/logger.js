"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = void 0;
exports.childLogger = childLogger;
const pino_1 = __importDefault(require("pino"));
const env_1 = require("../config/env");
const isDev = env_1.CONFIG.NODE_ENV !== 'production';
exports.logger = (0, pino_1.default)({
    level: process.env.LOG_LEVEL || (isDev ? 'debug' : 'info'),
    redact: {
        paths: ['req.headers.authorization', 'password', '*.password'],
        remove: true
    },
    transport: isDev ? {
        target: 'pino-pretty',
        options: {
            colorize: true,
            translateTime: 'SYS:standard',
            singleLine: true
        }
    } : undefined,
    base: {
        service: 'pathkeepers-backend',
        env: env_1.CONFIG.NODE_ENV
    }
});
function childLogger(bindings) {
    return exports.logger.child(bindings);
}
