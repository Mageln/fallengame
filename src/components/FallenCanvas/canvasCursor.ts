import type { ButtonPosition } from './canvasTypes';

/** Returns the canvas hit target under a point, if it is a clickable button. */
export const canvasButtonAtPoint = (
  buttons: readonly ButtonPosition[],
  x: number,
  y: number,
): ButtonPosition | undefined => buttons.find(
  button => x > button.x && x < button.x + button.width && y > button.y && y < button.y + button.height,
);
