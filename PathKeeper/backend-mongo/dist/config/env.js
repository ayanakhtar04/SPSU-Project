"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CONFIG = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
exports.CONFIG = {
    PORT: parseInt(process.env.PORT || '5000', 10),
    MONGO_URI: process.env.MONGO_URI || 'mongodb://localhost:27017/pathkeeper',
    JWT_SECRET: process.env.JWT_SECRET || 'dev-secret-change-me',
    // Role rename: counselor -> coordinator. Keep both env vars supported.
    COORDINATOR_SIGNUP_SECRET: process.env.COORDINATOR_SIGNUP_SECRET || process.env.COUNSELOR_SIGNUP_SECRET || '',
    COUNSELOR_SIGNUP_SECRET: process.env.COUNSELOR_SIGNUP_SECRET || '',
};
