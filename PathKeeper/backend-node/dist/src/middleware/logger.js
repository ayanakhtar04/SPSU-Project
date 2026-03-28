"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requestLogger = requestLogger;
exports.logError = logError;
const crypto_1 = require("crypto");
const logger_1 = require("../logging/logger");
function requestLogger(req, res, next) {
    const reqId = (0, crypto_1.randomUUID)();
    req.reqId = reqId;
    const start = Date.now();
    logger_1.logger.debug({ reqId, method: req.method, url: req.originalUrl, msg: 'request:start' });
    res.on('finish', () => {
        const ms = Date.now() - start;
        logger_1.logger.info({ reqId, method: req.method, url: req.originalUrl, status: res.statusCode, ms, msg: 'request:complete' });
    });
    next();
}
function logError(err, req) {
    const reqId = req.reqId || '-';
    logger_1.logger.error({ reqId, err, msg: 'request:error' });
}
