"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ENV = exports.CONFIG = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
const validate_1 = require("./validate");
dotenv_1.default.config();
exports.CONFIG = (0, validate_1.loadConfig)(process.env);
// Backwards compatibility export (will phase out ENV usage later)
exports.ENV = exports.CONFIG;
