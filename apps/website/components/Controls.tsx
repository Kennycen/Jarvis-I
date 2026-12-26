// How much Jarvis may do, how to stop it, and what it always asks about. The one red part of the page.
import { Modes } from './Modes.tsx';

const ASKS = ['Sending a message, until you allow it for that app', 'Paying for anything', 'Typing a password or a card number', 'Deleting something for good', 'Handing over your contacts, photos or location'];

export function Controls() {
  return (
    <section className="armour" id="control">
      <div className="wrap">
        <div className="head"><h2>You stay in command</h2><p>Four modes set how much Jarvis may do. A safety check on your own computer enforces them, whatever the AI suggests.</p></div>
        <div className="plates">
          <article className="plate modes"><h3>Four modes, from pointing to driving</h3><Modes /></article>
          <article className="plate stop"><h3>Two presses stop everything</h3><p className="keys" aria-hidden="true"><kbd>esc</kbd><kbd>esc</kbd></p><p>Press Esc twice in any app. The clicks, the voice and the background jobs all stop.</p></article>
          <article className="plate asks-first"><h3>It asks before</h3><ul>{ASKS.map((a) => <li key={a}>{a}</li>)}</ul></article>
        </div>
      </div>
    </section>
  );
}
