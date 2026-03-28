"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isAdmin = isAdmin;
exports.isCounselor = isCounselor;
exports.isViewer = isViewer;
exports.isMentor = isMentor;
exports.requireAdmin = requireAdmin;
function isAdmin(role) {
    return role === 'admin';
}
function isCounselor(role) {
    return role === 'counselor';
}
function isViewer(role) {
    return role === 'viewer';
}
function isMentor(role) {
    return role === 'mentor' || role === 'teacher'; // 'teacher' kept for backward-compat tokens
}
function requireAdmin(role) {
    if (!isAdmin(role))
        throw new Error('forbidden');
}
