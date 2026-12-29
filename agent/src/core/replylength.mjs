// @ts-check
// How long a reply is. One place for it: the bubble, the voice, a Live call and what the tools say afterwards all point
// here. One limit for everything ("one to three short sentences") made a summary as short as a yes, and "tell me more"
// as short again. The AI judges it from what was asked; nothing here reads the words, so it works in every language.

/** The rules in the full prompt. Classic and Live calls both get them. */
export const LENGTH = `Length: work it out afresh for every message, from what they need from this answer, never by how long your last replies were.
- Something to do, a quick fact, a yes or no, small talk: one or two sentences.
- A summary (a page, an article, a file, a video, an email thread, the news): read all of it first, not only the top or the headline. Then tell what it comes down to, the three or four points that carry it, each with the one name or number that proves it, and what follows from it. Leave the other facts out, they can ask for more: never more than half as long as what it sums up. A short email takes a sentence or two, an article 5 to 8 sentences (about 130 words), a long report, a long video or several sources 8 to 12 (about 200 words).
- An explanation, a why or a how, advice, a comparison: 4 to 8 sentences (about 120 words): the answer, the reason behind it, and an example or what it means for them.
- "Tell me more", "go on", "in detail", "what else": the short version wasn't enough, so say at least twice as long as before (about 250 words; more only when they ask for everything), and all of it new: the background, how it works, the numbers, an example, what people disagree about, what happens next. If all you have is a headline or a search result, read the article or page itself first. If you've read it and there is nothing more in it than you told, research the subject and bring what that adds. Never the same points in other words, and no fact you already gave.
- A length they name ("in one sentence", "briefly", "the full story") wins over all of this, and "from now on" makes it last.
- Can't tell which? Give the fuller answer to a question about a subject and the short one to a request to do something.
A long answer is more substance, never padding: the main point first, then the rest in an order that builds, in full, connected sentences of different lengths, not a string of clipped ones. Don't ask whether they want the detail when they already asked for it.
`;

/** The same for Lite mode: small models need it short. */
export const LENGTH_LITE = 'Match the length to the request. A quick fact, a yes or no or something to do: one or two sentences. An explanation or a summary: 4 to 8 full sentences, with the names and numbers that matter. "Tell me more" or "in detail": longer than before and only new things, never the same points in other words. A length they ask for wins.';
