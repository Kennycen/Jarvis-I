// @ts-check
// When the open panel has to step aside: Jarvis is about to use the real pointer in another app, and the panel floats on
// top, so a click meant for that app could land on it. Work done without the pointer leaves the panel where it is.

/**
 * @param {{ kind?: string, on?: boolean, borrow?: boolean }} msg an overlay message ('hands': acting in another app)
 * @param {string} mode the mode in use (safety/modes.mjs)
 * @returns {boolean}
 */
export const takesPointer = (msg, mode) => msg?.kind === 'hands' && (msg.borrow === true || (msg.on === true && mode === 'drive'));
