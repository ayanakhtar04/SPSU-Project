"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notFoundHandler = notFoundHandler;
exports.errorHandler = errorHandler;
const logger_1 = require("./logger");
function notFoundHandler(_req, res) {
    res.status(404).json({
        ok: false,
        error: 'Not Found',
        status: 404
    });
}
function errorHandler(err, req, res, _next) {
    (0, logger_1.logError)(err, req);
    res.status(err.status || 500).json({
        ok: false,
        error: err.message || 'Internal Server Error',
        status: err.status || 500
    });
}
