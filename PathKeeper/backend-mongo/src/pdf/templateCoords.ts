export type DrawTextFn = (text: string, opts: { x: number; y: number }) => void;

export function createTopLeftTextDrawer(params: {
  pageHeight: number;
  drawText: DrawTextFn;
  fontSize: number;
  enabled?: boolean;
}) {
  const { pageHeight, drawText, fontSize, enabled = true } = params;

  const drawFromTop = (value: unknown, x: number, yFromTop: number) => {
    if (!enabled) return;
    if (value === null || value === undefined) return;
    const text = String(value);
    if (!text) return;

    // pdf-lib uses bottom-left origin; most people measure from the top.
    // Also nudge down slightly so the text baseline sits on typical form lines.
    const y = pageHeight - yFromTop - fontSize;
    drawText(text, { x, y });
  };

  return { drawFromTop };
}
