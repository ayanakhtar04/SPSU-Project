"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deriveRiskTierFor = deriveRiskTierFor;
function deriveRiskTierFor(score) {
    if (score == null)
        return 'unknown';
    // High threshold tuned from 0.70 -> 0.65 to better capture severe low-attendance/low-GPA/no-assignments cases
    if (score >= 0.65)
        return 'high';
    if (score >= 0.4)
        return 'medium';
    return 'low';
}
