# Pearl Current · 90-second remake

The requested round is one 90-second hunt, with a fresh grid or a same-grid replay. The earlier ten-reef game in 48c5fce divided attention among collecting pearls, steering the next fall and finding words. On its seed 2468 opening, FAN and INN scored 4 and 2 and the tiles shifted twice. Replaying the same paths on the same initial letters now scores 6 and 3. The board stays fixed and the two words appear in the log. Repeating FAN is rejected. Pink pearls mark a successful trace without claiming a tile.

One useful design check would have been to play the simplest complete round first. A player who has spotted a second word should get to use that discovery. Check what each additional rule takes away from the core skill, and preserve a short natural round when immediate replay is part of the appeal.

## Checks on the remake

- In headless Chromium on Windows, a normal-speed scripted run on seed 10 entered 19 familiar answers for 99 points. Results appeared 90.54 seconds after starting the browser click, including automation overhead. No board changed after an entry. Same grid restarted at 1:30 with no finds. This used known answers and scripted pauses, not human solve times. Rules tests cover the deadline to the millisecond.
- On 100 separate seeds (101–200), the built-in short list alone yielded 25–58 familiar answers per board, mean 34.72. Choosing ten shortest words with traversal-order tie breaks yielded a mean 45.06 points, versus 94.93 for the ten highest scoring familiar words. The two scores were 39/86 for seed 101, 47/79 for 102 and 45/101 for 110. These are retrospective searches at equal word count. Longer and rarer words take more spotting time. The score gap indicates what that extra effort buys, not which strategy wins in real time.
- Played with desktop mouse, keyboard and emulated touch. Checked quick diagonal strokes, tap submission, Space and arrows, typed words, undo, rejected input, pause and reload, sound persistence, no storage, reduced motion, expansion, scoring at expiry, both replay choices and ending. Compared layouts at 1366×768, 390×844, 320×568 and 568×320. A final production touch replay of the last 5.9 seconds on the original grid returned FAN +6, INN +3, top word FAN and 9 points. Replayed the same board and started an unfamiliar one.
- During the FAN pearl animation, 35 frame callbacks over 567 ms gave 26 distinct transforms and 16.7/16.8 ms median/95th percentile frame intervals at 1366×768, DPR 1. Listened to a browser Web Audio recording of selection, FEAR, its rejected duplicate and ZEBRA, including the rising long-word chime. Muted taps created no voices. No physical phone, hardware speaker, actual display refresh or screen-reader speech testing. More play by new players would help identify everyday nouns missing from the list and compare quick short finds against deliberate searches.
- Ran `npm run test -- experiments/pearl-current`, `npm run check` (142 tests, 21 files) and `npm run visual -- pearl-current`. Inspected both production captures, the gallery thumbnail and active and result states. A separate sprint save restores paused. Legacy voyage data stays untouched and supplies the initial mute preference. Old voyage scores and unfinished routes cannot be played under the new rules.

## Local dictionary

The 50,225-entry plain list is adapted from the [English Speller Database](https://github.com/en-wl/wordlist). Its [permission notice](https://github.com/en-wl/wordlist/blob/92f7c7b7943e0f51d29a267cb5f402d5ed78f28b/Copyright) is preserved through the first separator in `assets/WORDS-LICENSE.txt` and displayed in the game. No runtime service or package is needed.

Use [scowl.txt at fb126c0](https://raw.githubusercontent.com/en-wl/wordlist-diff/fb126c0b3666c73ee6e2e76a0302c3725cca0ac7/scowl.txt) as `source.txt` in this folder. The input SHA-256 was `3eb95041753bd9caf6ee73f0d1f7e08c6b8e16371ec497886ae588d3d6ce0cd3`. Run the following one-time extraction with Node in module mode and discard the input. It filters to size 60 or smaller, lowercase noun and verb entries and listed noun plurals. It omits Australian-only entries, name and abbreviation tags, marked dubious spellings and selected lowercase acronyms and other problematic forms. Some lexicalized acronyms are removed even if in ordinary lowercase usage. Independent noun senses still count, such as RAM for the animal or SAW for the tool. Nominal forms such as SWIMMING count where the source gives them an independent noun entry. Tagging and the exclusion list are imperfect. A spelling alone cannot identify what sense the player had in mind.

```js
import fs from 'node:fs';

// Run in this folder with node --input-type=module on stdin.
const words = new Set();
const skip = new Set(('aah abs aids aka asap captcha cdrom cpu dna dvd faq fomo gif gps hiv html http ' +
  'inc jpeg laser lidar lol lsd maser milf modem nato nasa pdf png radar rna scuba sim snafu sonar taser tty ufo url usb wifi yolo zipfile ' +
  'are when then where here may shall ought must would could should cum dago fag faggot gook gyp how kike new nigger old pah pow spic there wog wop wot why yid yep yup').split(' '));
const rows = fs.readFileSync('source.txt', 'utf8').split(/\r?\n/);
let lemma;
for (const line of rows) {
  if (!line) lemma = undefined;
  const m = line.match(/^(35|40|50|60)\b([^:]*): (?:([^:<>]+): )?([a-z]{3,25}|-) <(n|v|n_v|pl)>/);
  if (!m || /^ (AU|hacker)\b/.test(m[2]) || m[3] && !/(^| )[_ABZC][v~=]?( |$)/.test(m[3])) continue;
  if (m[4] !== '-') lemma = m[4];
  if (!lemma || skip.has(lemma)) continue;
  words.add(lemma);
  if (!['n', 'n_v'].includes(m[5])) continue;
  // Noun plurals precede possessives. For combined verb/noun entries
  // the joint plural/3rd person slot follows the participles.
  const fields = line.slice(m[0].length).replace(/^ \{[^}]*\}/, '').split('#')[0]
    .replace(/^: /, '').trim().split(', ').filter(f => !f.includes("'"));
  const plural = m[5] === 'n' ? fields[0] : fields.at(-1);
  for (const form of (plural ?? '').replace(/[()†*]/g, '').split(' | ')) {
    const w = form.replace(/^[v~?]: /, '');
    if (/^[a-z]{3,25}$/.test(w) && !skip.has(w)) words.add(w);
  }
}
for (const w of ["oxen", "ads", "exes", "thanks"]) words.add(w);
fs.writeFileSync('assets/words.txt', [...words].sort().join('\n') + '\n');
```
