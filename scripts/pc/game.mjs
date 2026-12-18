// A solo Take-turns game in Chrome on this PC's screen, traced (chrome.mjs):
// the start page, New game, Versus (Take turns), Begin, then each turn's category,
// answer and next, the pointer travelling to each button as a player's
// would. Each step is a mark, so read.py gives each its frames and the GPU's
// raster time. The mark is made as the pointer sets off, so a step's last
// second (read.py's at rest) is the screen lying still, the pointer resting
// where it last clicked: the travel and the hover it passes through are the
// next step's.
//   node scripts/pc/game.mjs <url> <label> [turns]
//   python scripts/pc/read.py .pc/runs/<label>.json
// GAMES=<n> plays n games one after another in the same page, leaving each
// by the header's Leave: what only a page's first game pays shows against
// the next. Each game's steps are marked "g1 begin", "g2 begin" and so on.
// DELVE=1 plays a solo Delve run instead, guessing its answers.

import { mark, open, sleep, trace } from './chrome.mjs';

const [url, label, turnsArg] = process.argv.slice(2);
if (!url || !label) {
  console.error('usage: node scripts/pc/game.mjs <url> <label> [turns]');
  process.exit(2);
}
const turns = Number(turnsArg ?? 4);

const { ctx, page } = await open();
await page.goto('about:blank');
const end = await trace(ctx, page, label);
await page.goto(url, { waitUntil: 'load' });
await sleep(4000);

/** Marks the step, then the pointer travels to the first visible, enabled button whose name matches and clicks it. */
async function press(re, step) {
  const name = `${prefix}${step}`;
  const box = await page.evaluate((src) => {
    const re = new RegExp(src, 'i');
    const el = [...document.querySelectorAll('button, [role=button], [role=radio]')].find((b) => re.test((b.getAttribute('aria-label') || b.textContent || '').trim()) && b.getBoundingClientRect().width > 0 && !b.disabled);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40) };
  }, re.source);
  if (!box) {
    console.log(`!! no button for ${name}`);
    return false;
  }
  await mark(page, name);
  // (Which category was picked: a picture never drawn before can stall the GPU on its first draw.)
  if (step.startsWith('category')) console.log(`${name}: ${box.text}`);
  await page.mouse.move(box.x, box.y, { steps: 25 });
  await sleep(250);
  await page.mouse.click(box.x, box.y);
  return true;
}

const CATEGORY = /^(One-Handed|Two-Handed|Gloves|Off-Hands|Body Armours|Helmets|Boots|Rings|Amulets|Belts|Jewels|Flasks|Quivers|Shields|Charms|Foci|Relics|Talismans|Tablets|Waystones|Sceptres|Wands|Staves|Bows|Crossbows|Spears|Maces|Quarterstaves)/;

const games = Number(process.env.GAMES ?? 1);
/** DELVE=1: a solo Delve run, as a new room opens, in place of Take turns (most games are Delve). Its answers are guesses, so three wrong ones end it early. */
const delve = !!process.env.DELVE;
/** The steps' names' start: none for one game, as before; "g1 ", "g2 " for more. */
let prefix = '';

for (let g = 1; g <= games; g++) {
  if (games > 1) prefix = `g${g} `;
  await press(/^New game$/, 'new game');
  await sleep(2500);
  if (!delve) {
    // A new room opens on Delve: Versus's card (the step keeps its name, for older runs). The card goes back to the
    // Versus game this profile last hosted, so a Race left there by hand is switched back to Take turns.
    await press(/^Versus$/, 'take turns');
    await page.evaluate(() => {
      const t = document.querySelector('button.game-toggle');
      if (t?.getAttribute('aria-checked') === 'true') t.click();
    });
    await sleep(1500);
  }
  // (Only the mode's own Begin: if the Versus card didn't take, no turns are played, rather than a Delve run traced as Take turns.)
  await press(delve ? /^Begin the descent$/ : /^Begin the hunt$/, 'begin');
  await sleep(3000);
  console.log('auras on screen:', await page.evaluate(() => document.querySelectorAll('.aura-under').length));
  for (let i = 0; i < turns; i++) {
    // (Delve after a miss may ask again at the same depth with no cards to pick.)
    if (await press(CATEGORY, `category ${i}`)) await sleep(3000);
    else if (!delve) break;
    if (!(await press(/^[1-6]( |$)/, `answer ${i}`))) break;
    await sleep(4000);
    if (!(await press(/^(Next turn|Next|Continue|Delve deeper)/, `next ${i}`))) break;
    await sleep(3000);
  }
  if (g === games) break;
  // Back to the start page, as a player leaving to play again would.
  await press(/^Leave game$/, 'leave');
  await sleep(1000);
  await press(/^Leave$/, 'leave, sure');
  await sleep(3000);
}
await mark(page, 'end');
const kept = await end();
prefix = '';
await press(/^Leave game$/, 'leave');
await sleep(1000);
await ctx.close();

const ft = kept.frames.map((f) => f[1]).slice(5);
const sorted = [...ft].sort((a, b) => a - b);
console.log(`${kept.vw}x${kept.vh} at ${kept.dpr}x: ${ft.length} frames, median ${sorted[sorted.length >> 1]} ms, worst ${sorted.at(-1)} ms, over 25 ms ${ft.filter((x) => x > 25).length}, over 50 ms ${ft.filter((x) => x > 50).length}`);
