"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectMongo = connectMongo;
const mongoose_1 = __importDefault(require("mongoose"));
const env_1 = require("./env");
async function connectMongo() {
    const uri = env_1.CONFIG.MONGO_URI;
    const redacted = uri.replace(/^(mongodb(?:\+srv)?:\/\/)([^@]+)@/i, '$1<redacted>@');
    try {
        await mongoose_1.default.connect(uri, {
            serverSelectionTimeoutMS: 8000,
            connectTimeoutMS: 8000,
        });
        console.log(`[mongo] connected: ${redacted}`);
        return mongoose_1.default.connection;
    }
    catch (err) {
        const msg = String(err?.message || err);
        console.error(`[mongo] failed to connect: ${redacted}`);
        if (/whitelist|ip/i.test(msg) && /atlas/i.test(msg)) {
            console.error('[mongo] Atlas IP whitelist likely blocking this machine. In Atlas: Security → Network Access → Add IP Address (or temporarily allow 0.0.0.0/0).');
        }
        throw err;
    }
}
