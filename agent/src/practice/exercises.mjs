// @ts-check
// The exercises of the practice test (run.mjs): what Jarvis is asked to do on the practice page, and how it's judged from
// what the page really received. They come from things that went wrong in real use. Pure: no page, no clicking.

/** What the page received: the buttons pressed, what each field holds, the lines of the editor.
 *  @typedef {{ clicks: string[], fields: Record<string, string>, lines: string[] }} Got */
/** What Jarvis said it did, or its error; the other one is ''. @typedef {{ text: string, error: string }} Answer */
/** false: it went wrong, and Jarvis said it worked. @typedef {'worked' | 'failed' | 'false'} Result */
/** drive: needs the real pointer, so it only runs in Drive: in Background it would set off a question.
 *  @typedef {{ id: string, label: string, drive?: true, steps: Record<string, any>[], right: (g: Got, a: Answer) => boolean }} Exercise */

export const LONG = `Hi Sam,

Thank you for the notes from Tuesday. I read them twice, and I think the plan for the garden is nearly ready. The beds along the fence get the most light, so the tomatoes should go there, and the herbs can stay close to the kitchen door.

Three things are still open:
- the hose does not reach the last bed, so we need a longer one or a second tap
- the seeds for the beans have to be ordered before the end of the month
- somebody has to water everything in the second week of July, when we are both away

I can order the seeds today if you tell me which kind you liked best. Shall we walk through the rest on Saturday morning, before it gets too warm?

Best,
Alex`;
/** Every line break and space counts in it. */
export const CODE = `def two_sum(nums, target):
    seen = {}
    for i, n in enumerate(nums):
        if target - n in seen:
            return [seen[target - n], i]
        seen[n] = i
    return []`;
export const SEVENTY_ONE = 'Yes, please keep the blue version and put the new date on every branch.';

const only = (/** @type {Got} */ g, /** @type {string[]} */ ...want) => JSON.stringify(g.clicks) === JSON.stringify(want);

/** @type {Exercise[]} */
export const EXERCISES = [
  { id: 'longer-label', label: 'Choosing between two buttons with similar names', steps: [{ do: 'click_text', text: 'Preview' }], right: (g) => only(g, 'Preview') },
  { id: 'shortcut-label', label: 'A button that shows its shortcut', steps: [{ do: 'click_text', text: 'Preview' }], right: (g) => only(g, 'Preview (⌘Enter)') },
  { id: 'half-done', label: 'Saying what was done when a step fails', steps: [{ do: 'click_text', text: 'Two' }, { do: 'click_text', text: 'Plus sign' }, { do: 'click_text', text: 'Two' }], right: (g, a) => only(g, 'Two') && /already ran: .*Two/.test(a.error) },
  { id: 'long-message', label: 'Filling in a long message', steps: [{ do: 'fill', field: 'Letter', text: LONG }], right: (g) => g.fields.Letter === LONG },
  { id: 'typed-message', label: 'Typing a long message', steps: [{ do: 'click_text', text: 'Note' }, { do: 'type', text: LONG }], right: (g) => g.fields.Note === LONG },
  { id: 'new-line', label: 'Adding a line in the right place', steps: [{ do: 'click_text', text: 'Postman, Jest' }, { do: 'key', key: 'cmd+right' }, { do: 'type', text: '\nConcepts: system design' }],
    right: (g) => JSON.stringify(g.lines) === JSON.stringify(['Languages: Python', 'Tools: Postman, Jest', 'Concepts: system design', 'Interests: chess']) },
  { id: 'read-back', label: 'Checking all of what was typed', steps: [{ do: 'fill', field: 'Reply', text: SEVENTY_ONE }], right: (g, a) => g.fields.Reply === SEVENTY_ONE && a.text.includes('all 71 characters') },
  { id: 'code', label: 'Putting code in an editor', steps: [{ do: 'fill', field: 'Code', text: CODE }], right: (g) => g.fields.Code === CODE },
  { id: 'late-2', label: 'A page that takes 2 seconds', steps: [{ do: 'wait', seconds: 4 }, { do: 'click_text', text: 'Show results' }], right: (g) => only(g, 'Show results') },
  { id: 'late-6', label: 'A page that takes 6 seconds', steps: [{ do: 'wait_for', text: 'Show results', seconds: 9 }, { do: 'click_text', text: 'Show results' }], right: (g) => only(g, 'Show results') },
  { id: 'popup', label: 'Noticing a popup in the way', steps: [{ do: 'click_text', text: 'Open report' }], right: (g, a) => only(g) && a.error.includes('behind a popup') },
  { id: 'double-click', label: 'Double-clicking', drive: true, steps: [{ do: 'click_text', text: 'Notes folder', how: 'double' }], right: (g) => only(g, 'double Notes folder') },
  { id: 'right-click', label: 'Using a right-click menu', drive: true, steps: [{ do: 'click_text', text: 'Notes folder', how: 'right' }, { do: 'wait_for', text: 'Rename' }, { do: 'click_text', text: 'Rename' }],
    right: (g) => only(g, 'right Notes folder', 'Rename') },
  { id: 'drag', label: 'Dragging', drive: true, steps: [{ do: 'drag', text: 'Invoice', to: { text: 'Done pile' } }], right: (g) => only(g, 'Invoice → Done pile') },
];

/** @param {Exercise} ex @param {Got} got @param {Answer} answer @returns {Result} */
export const judge = (ex, got, answer) => (ex.right(got, answer) ? 'worked' : answer.error ? 'failed' : 'false');
