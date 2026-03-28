"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const risk_1 = require("../src/util/risk");
(0, vitest_1.describe)('deriveRiskTierFor', () => {
    const cases = [
        { score: null, expected: 'unknown' },
        { score: undefined, expected: 'unknown' },
        { score: 0, expected: 'low' },
        { score: 0.39, expected: 'low' },
        { score: 0.4, expected: 'medium' },
        { score: 0.69, expected: 'medium' },
        { score: 0.7, expected: 'high' },
        { score: 0.95, expected: 'high' }
    ];
    cases.forEach(c => {
        (0, vitest_1.it)(`score ${c.score} -> ${c.expected}`, () => {
            (0, vitest_1.expect)((0, risk_1.deriveRiskTierFor)(c.score)).toBe(c.expected);
        });
    });
});
