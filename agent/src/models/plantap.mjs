// @ts-check
// Listens to the replies of the models that run on an API key or a ChatGPT plan, for the letters of a tool call as they
// are written: the library only says how many there were. Only replies that can use act_in_app; nothing in them changes.
// (With Claude sign-in the same letters come from claudecode.mjs.)

/** @typedef {(id: string, name: string, json: string) => void} Piece */

/** @param {{ list(): string[], get(name: string): any, register(name: string, entry: any): void }} registry gg-ai's providers
 *  @param {() => Piece} newReply called as a reply starts; what it gives gets that reply's tool call letters */
export function tapPlans(registry, newReply) {
  for (const name of registry.list()) {
    const entry = registry.get(name);
    registry.register(name, { ...entry, stream: (/** @type {any} */ o) => {
      const result = entry.stream(o);
      if (!o?.tools?.some((/** @type {any} */ t) => t.name === 'act_in_app')) return result;
      const piece = newReply(), read = result[Symbol.asyncIterator].bind(result);
      result[Symbol.asyncIterator] = async function* () {
        for await (const e of read()) {
          if (e.type === 'toolcall_delta') try { piece(String(e.id), String(e.name), String(e.argsJson ?? '')); } catch { /* the reply goes on */ }
          yield e;
        }
      };
      return result;
    } });
  }
}
