// @ts-check
// show_visual: how the AI that talks asks for a visual. It says what to show; another request makes it (desk.mjs).
import { z } from 'zod';

const QUICK = 'Answer with a quick card (draw) or in words instead, and say in one line that the visual didn\'t work out.';

/** @param {{ desk: Pick<ReturnType<typeof import('./desk.mjs').createVisualDesk>, 'run' | 'close' | 'up'>, here: () => boolean, ready: () => string | null, call?: () => ((news: string) => void) | null }} o
 *  here: they're at this computer, not on the phone. ready: null, or where an AI is connected when there is none. call: in a Live call, what
 *  tells it news: talking over a tool that is running would stop it, so there the answer comes at once and the picture later. */
export function visualTool({ desk, here, ready, call = () => null }) {
  return {
    name: 'show_visual',
    description: 'Makes a new moving picture for this one question, in its own window: numbers being sorted, a chart with a slider, a scene, a process step by step. For how something works or happens, or what changes when a number changes. It takes 10 to 40 seconds: say so first. '
      + 'Not for marks on their screen or a quick list, table or map, or anything in 3D or to turn round, like a hologram (draw). op change alters the one that is up, close closes it.',
    parameters: z.object({
      op: z.enum(['show', 'change', 'close']).default('show'),
      what: z.string().max(400).optional().describe('What to show, in their language, with a small example'),
      goal: z.string().max(300).optional().describe('What they should understand'),
      facts: z.string().max(2000).optional().describe('Facts and numbers it must use. Nothing private'),
      change: z.string().max(400).optional().describe('For change: what should be different'),
    }),
    /** @param {{ op?: 'show' | 'change' | 'close', what?: string, goal?: string, facts?: string, change?: string }} args @param {{ signal?: AbortSignal }} [ctx] */
    async execute({ op = 'show', what, goal, facts, change }, ctx) {
      if (!here()) return "They're on their phone, where a visual can't be seen. Answer in words.";
      if (op === 'close') return desk.close() ? 'Closed.' : 'There is no visual up.';
      if (op === 'change' && !desk.up) return 'There is no visual up to change. Use op show and say what to show.';
      if (op === 'change' ? !change : !what) return `Say ${op === 'change' ? 'what should be different (change)' : 'what to show (what)'}.`;
      const page = ready();
      if (page) return `No AI that can make one is connected. Tell them it's set up in ${page}, and answer in words for now.`;
      const brief = op === 'change' ? { change } : { what, goal, facts }, tell = call();
      if (!tell) return outcome(op, await desk.run(brief, { signal: ctx?.signal }), !!desk.up);
      desk.run(brief, {}).then((r) => { if (r.ok || !GONE[r.why]) tell(outcome(op, r, !!desk.up)); }, () => tell(outcome(op, { ok: false, why: 'problems' }, !!desk.up)));
      return "It's being drawn now, which takes 10 to 40 seconds. Say so in a few words and go on with the call; you'll be told when it's up.";
    },
  };
}

/** @type {Record<string, string>} */
const GONE = { closed: 'They closed it while it was being made.', replaced: 'They asked for something else meanwhile.', stopped: 'They stopped it.' };
/** What the talking AI is told about how it went. @param {'show' | 'change'} op @param {import('./desk.mjs').Result} r @param {boolean} up one is on the screen */
function outcome(op, r, up) {
  if (r.ok) return `It's on the screen now: “${r.title}”. ${r.summary}\nThey can see it, so don't describe the picture: say what matters about it and why, as long as the Length rules say for what they asked, or what to try.`;
  if (GONE[r.why]) return `${GONE[r.why]} Do nothing more about it.`;
  return op === 'change' && up ? "The change didn't work out, and the visual they had is still up. Say so in one line." : `The visual didn't work out. ${QUICK}`;
}
