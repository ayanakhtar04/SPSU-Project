"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTopLeftTextDrawer = createTopLeftTextDrawer;
function createTopLeftTextDrawer(params) {
    const { pageHeight, drawText, fontSize, enabled = true } = params;
    const drawFromTop = (value, x, yFromTop) => {
        if (!enabled)
            return;
        if (value === null || value === undefined)
            return;
        const text = String(value);
        if (!text)
            return;
        // pdf-lib uses bottom-left origin; most people measure from the top.
        // Also nudge down slightly so the text baseline sits on typical form lines.
        const y = pageHeight - yFromTop - fontSize;
        drawText(text, { x, y });
    };
    return { drawFromTop };
}
