// @ts-check
/** Whether an address is this computer itself. @param {string | undefined} address */
export const fromHere = (address) => /^(::ffff:)?127\.\d+\.\d+\.\d+$|^::1$/.test(address ?? '');
