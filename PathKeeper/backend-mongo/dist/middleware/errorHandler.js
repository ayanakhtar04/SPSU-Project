"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notFoundHandler = notFoundHandler;
exports.errorHandler = errorHandler;
function notFoundHandler(_req, res) {
    res.status(404).json({ ok: false, error: 'Not found' });
}
function errorHandler(err, _req, res, _next) {
    console.error('Unhandled error', err);
    const status = err.status || 500;
    res.status(status).json({ ok: false, error: err.message || 'Internal error' });
}
