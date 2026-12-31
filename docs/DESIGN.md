# Design system

For anybody who draws or builds a screen in this app. Approved by the owner on 30 December 2026. When a page and this document disagree, say so and settle it; don't quietly follow the page.

**Contents:** [Two inks](#two-inks) · [Principles](#principles) · [Colour](#colour) · [Materials](#materials) · [Type](#type) · [Space and size](#space-and-size) · [Motion](#motion) · [Parts](#parts) · [Phone](#phone) · [Words](#words) · [Accessibility](#accessibility) · [Adding something new](#adding-something-new) · [Not there yet](#not-there-yet)

## Two inks

The app prepares the work of a small business: it writes the answer, finds the customer, keeps the dates. A person decides. The design has one job: to keep those two apart at a glance.

- **Ink blue on glass is a proposal.** The assistant (today called Wayland) wrote it and nobody has approved it.
- **Oxblood, and solid, is a decision.** The filled oxblood button is the next decision, and there is one in a view.

A draft is see-through until somebody approves it. Then it becomes solid. Everything else stays quiet so that this can be seen.

## Principles

When two good ideas disagree, the one higher on this list wins.

1. **A person decides.** Nothing looks sent, booked or paid before it is.
2. **One thing next.** Each view has one filled button and one place to start reading.
3. **Say it in words.** Colour, icon and motion support a word, never replace it.
4. **Calm by default.** Something can stand out because everything around it does not.
5. **Works for everybody.** Keyboard, screen reader, large text, one thumb, no glass.

## Colour

### The decided colours

| Colour | Value | Step | Its part |
| --- | --- | --- | --- |
| Oxblood | `#701f27` | oxblood-700 | Decisions |
| Ink blue | `#1f3f70` | ink-700 | Proposals |
| Light shade | `#705255` | dusk-600 | Tints every neutral |
| Dark shade | `#2b0c0f` | oxblood-950 | What is read |

Ink blue is oxblood turned 38% of the colour wheel. The shades keep 38% of its saturation and 38% of its brightness. `fern`, `amber` and `ember` mean done, waiting and late, and nothing else.

### Two tiers, one rule

A **ramp** is eleven steps of one colour, all ramps on the same scale of lightness. A **role** says what a colour is for and points at a step, once for light and once for dark. **Parts and pages use roles only.** A ramp step or a colour value in a page is a mistake, because it will be wrong in the other theme.

| Role | For |
| --- | --- |
| `text-strong`, `text-default`, `text-muted` | Names and headings; running text; hints and dates |
| `text-action` | A link, the words of a soft button |
| `text-draft`, `text-done`, `text-wait`, `text-late` | Words that say how something stands |
| `fill-decide` (and `-hover`, `-pressed`) | The one filled button, a switch that is on, a count that waits |
| `fill-draft` | The mark of the assistant. Never a button |
| `fill-done` | The tick after a send, the "up to date" dot |
| `surface-page`, `surface-frame`, `surface-card`, `surface-solid`, `surface-draft`, `surface-float` | The six [materials](#materials) |
| `surface-sunken`, `surface-raised` | A track, and the chosen part in it |
| `surface-chosen` | The chosen row of a list, today in the calendar |
| `surface-soft` | A soft button and the chosen filter |
| `surface-done`, `surface-wait`, `surface-late` | Behind a badge or a banner |
| `surface-disabled` | A control that can't be used. Grey, never a pale brand colour |
| `border-line`, `border-control`, `border-field`, `border-draft`, `border-focus`, `border-error` | Between rows; a plain button; a box to type in; a draft; the focus ring; a field to correct |

The full list, with a line on each, is `src/app/tokens.css`. The older style sheets use short names for the same roles (`--ink` for `text-strong`, `--brand` for `fill-decide`, `--card` for `surface-card`). They are listed at the top of `src/app/app.css`. In new styles, prefer the role's own name.

### Changing a colour

1. Change it in `design/tokens.mjs`. If no role fits, add a role there and say what it is for.
2. Run `npm run tokens`. It checks the contrast of every pair in both themes and writes `src/app/tokens.css`. If a pair is too low, nothing is written.
3. The public enquiry form (`src/public/form.css`), the browser bar colour (`public/theme.js`), `public/manifest.webmanifest`, `public/loader.css` and the app icons hold the values by hand. Change them too.

Never edit `src/app/tokens.css` yourself. A test compares it with its source.

### Light, Dark and Auto

- Auto follows the device and is where everybody starts. The choice is kept on the device, not in the account.
- `public/theme.js` sets the theme before the first paint. The switch is `Theme` in `src/app/theme.tsx`. The new look opens like a light turned on at the switch that was pressed: a wide soft edge and a faint glow that is added to what is under it, never a ring or a band of colour laid over it; when Auto comes out the same as now, or the device itself changes, nothing moves.
- Only roles change between themes, never a part. Dark is designed, not inverted: a dark grey ground, stronger light, fills one step lighter.

## Materials

Every surface is one of six materials. Pick the material first: it decides the fill, the edge, the shadow and the blur.

| Material | Means | Used for |
| --- | --- | --- |
| Light | The room | The ground of every page, with four still glows |
| Frame | Always there | Rail, top bar, side panel |
| Card | Belongs together | A person, a figure, a list |
| Solid | Settled, or yours to touch | Sent messages, fields, plain buttons |
| Draft | Proposed by the assistant | Anything nobody has approved |
| Float | Wants an answer now | Dialog, sheet, menu, notice |

- Order from the back: light, frame, card, then solid or draft. Float is above all.
- A card never holds a card. Divide it with space first, then with `border-line`.
- Blur belongs to what lies over something that moves: float, and a bar that content scrolls under.
- A corner inside a corner is smaller: 24 holds 16, 16 holds 12 or 8.
- Without glass (less transparency or more contrast on the device) frame, card and float turn solid. No meaning may rest on glass alone.

**A trap:** an element with a filter, an opacity, a blur of its own or a `view-transition-name` stops a blur inside it from seeing the page behind. Sharp words then show through. Put the blur of a bar on its `::before`, and test a menu that opens from it.

## Type

Mona Sans, served by the app itself. Four sizes and three weights (400, 600, 700). The width of the letters does the rest: wide opens a page, narrow is for data.

| For | Size on line | Weight | Width |
| --- | --- | --- | --- |
| Page title, one on each page | 28 on 36 | 700 | wide, 113% |
| The number on a figure card | 28 on 36 | 600 | wide |
| Heading of a card, section or dialog | 20 on 28 | 700 | wide |
| Names, buttons, field labels | 16 on 24 | 600 | normal |
| Reading | 16 on 24 | 400 | normal |
| Hints, places | 13 on 20 | 400 | normal |
| Dates, badges, table heads, counts | 13 on 20 | 600 | narrow, 88% |

- The sizes are `--f1` to `--f4`, the widths `--wide` and `--narrow`. No other size.
- Two neighbours differ in size, or in weight and width. Never by a shade of grey alone.
- Left aligned; numbers in a column align right. At most 65 characters on a line of reading.
- Sentence case. No capitals for labels.
- Heights are minimums, so text can grow to 200% without being cut.

## Space and size

- Spaces are **4, 8, 12, 16, 24, 32, 40 and 48**. Closer means related: 8 inside a pair, 16 inside a group and between cards, 24 between groups, 40 between sections.
- Controls are 40 high with a mouse and 48 under a thumb (`--tap`), small ones 32 and 40 (`--tap-sm`). Use the variables: they change by themselves.
- Corners: 8 badges, 12 fields and rows, 16 cards and menus, 24 dialogs. What is pressed is round (999).
- Pages are left aligned. The assistant's panel makes the page narrower, it covers nothing on a laptop. So lay a page out with **container queries** on `stage`, not with the width of the window.

| Width | What changes |
| --- | --- |
| Window up to 960 | The assistant's panel covers the page |
| App up to 860 | The rail becomes the foot bar, controls grow to 48 |
| Window up to 760 | Dialogs and menus become sheets |
| Page (`stage`) up to 720 | One column |

## Motion

Motion answers a press. It shows what changed or where something went. It never decorates and never holds a page back.

**A new part moves by itself.** All motion is in `src/app/motion.css`, and its first half works by what a thing is, not by its class. Build with the right element and add no motion of your own:

| You build | With | It does by itself |
| --- | --- | --- |
| Anything to press | `<button>`, `<a>`, `<summary>` | Colours change in 0.12 s, and it gives a little under the press |
| A dropdown | `<select>` | With a mouse its list is a float that opens and closes like a menu. On a phone, and in a browser that can't, it is the system's list |
| A menu | `Menu` | Grows out of its button and goes back into it; a sheet on a phone |
| Something that opens on the page | `<details>` | Makes its room as it opens, so what is under it slides |
| Anything else that opens over the page | `Float`, or an element with `popover` | Grows, leaves, and can't be pressed while it leaves. Give it a `transform-origin` at its button |
| A form or a question | `Shell`, `<dialog>` with its parts in `<div className="inner">` | Comes up from below and leaves. When a row, a field or an error comes or goes, it grows or shrinks to its new height (`src/app/follow.ts`); the search and the list under the bell do the same |
| One of a few | `Seg`, `<nav className="tabs">`, the menu at the side, the bar on a phone, the Settings list | The mark glides to the next choice: its front edge goes first, the back one catches up |
| On or off | a button with `aria-pressed` | The knob stretches as it slides and lands round. Place it with `left` and `right`, never with a width |
| A button that waits for the server | `aria-busy` on it, or `Press` | The button is the bar: a lighter part runs along inside it until the answer is there |
| The last step before something is gone | `Hold` | Fills while it is held, drains back when it is let go early |
| How far something is | `role="progressbar"` with an `<i>` as wide as it is | The bar grows |
| An error, "Saved" | `role="alert"`, `role="status"` | Fades in |
| Waiting for data | `Bones` | Waits a moment, then a light passes over it. When the real parts are there, that light wipes the shapes away and uncovers them |

- A transition or an animation in another style sheet, or in a component, fails `npm run check`. If a part really needs a moment of its own, it goes in the second half of `motion.css` with a line on what it tells.
- The times are `--quick` (0.12 s, hover and press), `--glide` (0.2 s, a menu, a mark that glides, everything that leaves) and `--arrive` (0.32 s, a dialog or panel that arrives). Three more have one use each: `--lag` (0.06 s, how much later a back edge sets off), `--hold` (0.8 s, how long a delete is held) and `--dawn` (0.9 s, another look for the whole app). No other number, except for what repeats while something is at work.
- `--ease` for what comes in or changes place. `--from` says from where, when a part comes from another side.
- `LEAVES` in `src/app/parts.tsx` is `--glide` for the code that takes away what has left.
- Two moments are larger than the others: a draft turning solid, and the look changing.
- Left out on purpose, as they would decorate: buttons that lean towards the mouse, things that tilt while they are dragged, shapes that slosh.
- For a person who asked for less motion everything changes at once. The rule is at the end of `src/app/motion.css`.
- React takes a thing away at once, so nothing can be seen to leave when a part is written as `{open && ...}`. Use `Float` with `open`.

## Parts

Use these before making a new one.

### Draft

`<div className="draft">` with `<By />` above the words (`src/app/parts.tsx`).

- Before: ink blue glass, the mark, and "Draft by Wayland, not sent".
- Approved: add `settled` and give `By` its `sent` words. The glass turns solid and the label says who it went to.
- Changed by a person, it is still a draft until it is approved. Refused by the server, it stays a draft and the reason stands above the buttons.
- Never colour something ink blue because it is a link, a button, information or a chart.
- Never show a draft as solid before it is approved, not even for a moment.

### Button

| Kind | Class | For |
| --- | --- | --- |
| Main | `btn main` | The one next decision. One in a view |
| Plain | `btn` | Another real action beside it |
| Soft | `btn on` | A button whose thing is open or chosen |
| Quiet | `btn quiet` | Cancel, skip, close |
| Danger | `Hold` | Deleting, removing, disconnecting. Plain, with `text-late` words. Never a `btn danger` of your own: a test refuses it |

- Add `small` for the small size and `icon` for an icon alone, which then needs an `aria-label`.
- Main first, then plain, then quiet, in a `<p className="acts">`.
- While it works it is locked and says so with a verb: "Saving". After a send it closes into a tick for 0.7 seconds (`ticked`), and only when the server says it was sent.
- `Hold` in `src/app/parts.tsx` is the last step before something is gone: `<Hold to="remove Ben" go={...} />` reads "Hold to remove Ben". A mouse or a thumb holds it for 0.8 seconds; the keyboard and a screen reader press it twice, as nobody should have to hold a key. Say above it what goes and what stays.
- Prefer a usable button that says what is missing over one that can't be pressed.

### Menu

`Menu` in `src/app/parts.tsx`: the actions needed less often than the buttons in view. An icon before every row. What deletes comes last with the class `danger`, which draws the line above it. On a phone it is a sheet with Cancel, by itself.

### Field

`Field` and `Tick` in `src/app/forms.tsx`.

- The label is above and always visible. A placeholder is an example, never the label.
- One line of hint below. Mark what is optional, not what is required. The error takes the place of the hint and says how to put it right.
- Every box to type in is solid with a clear edge, on every material.
- Keep what was typed, whatever goes wrong.
- A list to choose from is a `<select>`, never one drawn by hand: it looks and moves like the app, and keeps the keyboard, the screen reader and the phone's own picker. Dates use the system's picker.

### Places

`WhereFields` in `src/app/where.tsx`: where to look, in Find customers, Settings and the setup form. One box holds the chosen places and takes the next one. While somebody types, what they may mean stands under it, each with what it is: a city, a whole state, a whole country. A town that is not in the list can be picked as it was typed. Only a city has a distance. When one place lies inside another, both and a `note care` have the waiting colour, and the note asks which one to keep.

### Track, tabs and filters

- **How should this look?** A track: `Seg`, two to four parts, one chosen, shown by `surface-raised`.
- **Which ones?** Filters: `<nav className="tabs">`, each with its count in `<span className="n">`. An empty one stays, showing 0.
- **Other pages of the same menu place** are pills in the page's heading. They come from `src/main.tsx`; a page doesn't draw them.

### Page, card and table

- A page starts with `Head` (title, its buttons at the right), then `Ready`, which handles reading and failing. A line under the title only when it tells something new, such as "2 date conflicts". Never one that explains the page.
- **The heading stays.** On a laptop the title and its buttons stay at the top while the page scrolls, on a band of glass. Every page gets this from `look.css` (section 14). Anything else that stays, such as a table's column names or the stages of the Board, sits at `top: var(--stay)`, under it. In a narrow window the top bar holds the name, and `Head` leaves it out of the page when both are the same ("Coming up" stays, as the bar says Today).
- **Width and height follow what is inside.** Don't stretch a part because there is room. Tables, the Board and the week use the full width. A list of places or a form does not: 560px for a list, 720px for a settings page.
- **An offer is a button** beside the thing it belongs to, not a strip across the page: "Look every week" stands beside "Find leads".
- What a person writes goes in the wide column, what they look up goes beside it.
- `card` holds one thing. A card that opens something is one link and holds no other button.
- `kpi` is a figure card: what it counts, the figure, one comparison in words. No arrows, no colour for up or down.
- `grid` is a table: for comparing many. Above about thirty people it reads faster than cards. No stripes. Words left, numbers right.
- Order inside a card: who, where it stands, what comes next.

### Today's blocks

- "Needs you" and "In order" are always there. The other blocks are listed in `src/core/blocks.ts`, each with its column. A new block is one line there and one entry in `src/pages/Today.tsx`; Arrange then offers it by itself.
- Each column stacks its own blocks, so a short one never leaves a hole beside a long one. When there is no room for two columns they become one.
- Arrange shows, hides and moves blocks. The choice is kept on the device for each person in each business (`today:<business>:<person>`), not in the account. The button says how many blocks are hidden, so nobody misses one without knowing.
- A button in a `Menu` closes it. One that is pressed several times in a row has `data-stay`.

### Badge and note

| Means | Badge | Note |
| --- | --- | --- |
| Done | `badge ok` | |
| Waiting | `badge warn` | `note care` |
| Late or failed | `badge bad` | `note stop` |
| Written by the assistant | `badge accent` | |
| Anything else | `badge` | `note` |

Always words, one to three in a badge. One badge on a card, the most urgent one. A note says what happened, what to do, and has the button that does it.

### Notice

`say('Set aside.')` from `useStore()`. It confirms what a person just did, with the verb of the button they pressed, and with Undo wherever it can be undone. An error that needs an answer also stands beside the field or as a note, because a notice goes away.

### Bell and switch

- `Bell` in `src/app/bell.tsx`: what happened while a person was not looking. A `Float` under its button, the whole page under the bar on a phone. New ones have semibold words and a dot, and read ones are quiet. Late and waiting colours only for what is late or waiting.
- A line says what happened, then who. The words come from the server.
- While it is read, `Bones` with the shape `notes` draws grey rows.
- `switch` in `src/app/bell.css`: something that is on or off at once, without a Save button. Oxblood when it is on, because a person decided it. Inside a form that is saved, use `Tick`.

### Dialog

- Every form that changes a record is in `src/app/forms.tsx`: add it to `TITLE` and `Forms`, and build it with `Shell`. The dialog, its focus, its errors, the sheet on a phone and the closing then work by themselves.
- Heading and buttons stay in place; the middle (`mid`) scrolls. Without `Shell`, wrap the fields in `<div className="mid">` and put `<p className="acts">` after it, as in `src/app/erase.tsx`.
- For adding one thing, answering one question or confirming what can't be undone. Not for messages or reading, and never on top of another dialog. More than about eight fields is a page.

### The setup talk

`src/pages/Onboarding.tsx`, styles in `src/app/meet.css`. One conversation in the middle of the window, for a new owner
and again at `#/onboarding`. It is not a form: no steps, no progress bar, no count of questions.

- Wayland's newest words are the largest thing on the page. What was said before gets quieter above it.
- Likely answers are pills over the box. The box always takes any answer in the person's own words.
- What Wayland understood is a draft (`Understood`): ink blue glass until the owner says "That's right", then solid.
  "Change something" opens the same facts as fields, and they can also just say what is wrong.
- Work about health, law or money is set up by the form under one line that says why, with no box to talk in.
- "Skip for now" is always there, and nothing said is lost when the page is closed or an answer fails.
- The facts are drawn by `Rows` and changed by `KnowsFields` (`src/app/knows.tsx`), here and in Settings, so
  a new fact is added in one place. `By` with `is="this"` stands beside a line Wayland says about itself.

### Undo or ask

| What | How |
| --- | --- |
| Set aside, discard a draft, dismiss | At once, with Undo where it can be undone |
| Send a message | The draft itself is the question |
| Delete a person, remove a colleague, disconnect a mailbox | Ask once, and the button is held |

A question names the thing and the act ("Remove this person?"), says in one sentence what goes, and its button repeats the verb. Never "Yes" or "OK".

### Loading and empty

- Loading: grey shapes in the form of what is coming, from `src/app/bones.tsx`. `Ready` takes the page's `shape`, `Bones` stands for a part that reads by itself, `PageBones` for a page whose code is on its way. They sit in the page's own containers so that nothing jumps, wait 0.12 seconds so that a fast page never flashes, and stand still with less motion. A new page gets its own shape there. Never a sentence such as "Reading" on the screen; `what` says it to a screen reader.
- A search that runs: `Progress` in `src/app/ChatPanel.tsx`. Four stages with their names, a bar in ink blue because the assistant is at work, and how many leads there are so far.
- `Left` in `src/app/left.tsx`: what is left of the plan, as quiet figures with the name above. `text-wait` when there is none left.

### Empty, wrong and not there

Every screen with nothing to show looks the same: a drawing of the one sheet of paper, a heading that says how things are, one sentence, and what to do now. All of it is `src/app/trouble.tsx`; never write such a line by hand (a test refuses it).

| What happened | Use | Drawing |
| --- | --- | --- |
| Nothing here yet, or nothing left | `Empty` | a sheet that smiles |
| No such page | `Trouble` `lost` | the glass that looks for it |
| It was here: deleted, joined, an old link | `Trouble` `gone` | the clip without its sheet |
| A page has a fault | `Failsafe`, by itself | the torn sheet with a plaster |
| No answer from the server | `Ready`, or `Trouble` `offline` | the plug that came out |
| One small part could not be read | `Unread` | a line with Try again |

- `whole` fills the page and has the one filled button. Without it, it is a card in place of the part that is missing, with a plain button.
- A message that is all a page has to show has no card and keeps its own size, near the top. It is never stretched to fill the page. Room under a short page is normal.
- A fault stays where it is. The menu, the other pages and the assistant go on, each inside its own `Failsafe`.
- Say what happened and what is safe, then one way on. No codes, no "Oops", no apology. While there is no answer, the Ask Wayland button has a dot on its mark (another one while Wayland works) and says why when pointed at. There is no status label in the top bar.
- Outside the app: `404.html` (the web server's own page not found) uses the same part. `public/loader.css` holds the two screens for when the app can't start, scripts off or its file missing, so they need nothing else. The public form has its own two drawings in `src/public`.
- Nothing left to do is good news: "That is everything for now".

### Small answers

Each says what a press or an arrival did, at the place where it happened.

- **At once:** a choice that can be undone shows before the server has answered, and comes back with the reason if the server says no (`mark` in `src/app/found.ts`). Never for sending, deleting or money.
- **Saved here:** `SavedHere` beside a switch that saves by itself. Until the server has answered it says "Saving…", never "On" or "Off".
- **Busy button:** `Press` for a button outside a form that saves. It locks itself.
- **Kept:** the line under a reply box says since when a person's words are kept. It never says "draft": that word is the assistant's.
- **Waits its turn:** a question sent while the assistant still answers stands under the conversation with a clock and Cancel, which puts the words back in the box. An outline, not a filled bubble: it was not asked yet.
- **Arrived:** `useNew` gives a row that came in while the list was open the class `arrived`, a neutral outline that fades. Not oxblood, which would look like focus.
- **A result:** a job booked or paid gets the notice with a `text-done` icon and edge (`won`). Nothing else does.
- **On a person's row:** `rowdo` shows Answer, Remind me and Call under the mouse. The record and the keys reach the same, so nothing depends on it. No Call button for a number marked do not contact.
- **On the Board:** the card in the hand leaves a dashed outline, and the lane under it opens a dashed place with the name.

### Keyboard

`src/app/keys.tsx`, rules in `src/core/typed.ts`. G and a letter goes to a page, J and K move through people, ? shows the list. None works while somebody types or a form is open. A new menu place gets its letter in `GO`, and the list then shows it.

### Icons

Lucide, class `i`, 18px, in the colour of the words beside them. An icon stands alone only for close, search and the assistant's mark. No emoji.

## Phone

The same page in one column, with every control large enough for a thumb.

- The rail becomes the foot bar: four places and More.
- Dialogs and menus rise from the foot. Their buttons take the full width, the main one lowest, where the thumb is.
- 16 at the page's edge. Text sizes stay the same, so a phone doesn't zoom into a field.
- What appears under a pointer has to be reachable by a press too.
- Nothing runs off the side at 320 wide.

## Words

- Plain verbs, sentence case, the owner's own words: enquiry, job, quote.
- A button says what it does in one to three words, and the notice after it uses the same verb.
- An error says what happened and what to do. It doesn't apologise and is never vague.
- The assistant says what it did in the past tense: "Wrote a draft for Dev", not "AI generated". It never says it is sure.
- Dates are short and human: "Tue, Dec 29". Money always has its currency.

## What a page shows

The person in front of the screen runs a small business. They did not build this and don't need to know how it works.

- Show what they can act on or decide with: who it is, what they want, how to reach them, what it may pay, why it fits, what is left of the plan.
- Leave out how we got it: where a lead was found, scores, which check held something, when a machine last read something, what it costs us.
- How well something fits is a word ("Strong match"), never a number. The order says the rest.
- A line with nothing in it is left out. No "Not known".
- A problem is shown only to somebody who can put it right, with the way there.
- Hiding is not enough: what no page shows, the server doesn't send. Its lists of names are in the back end's `docs/CONTRACT.md`, section 3.
- What only we need stands in Settings under Behind the scenes, which the server opens for who runs the service (`me.operator`).

## Accessibility

The target is WCAG 2.2 AA.

- Text 4.5 to 1 and edges that matter 3 to 1, on every material, in both themes, with the glows at full strength. `design/check.mjs` works this out.
- Focus is a ring of 2px, 2px away, on everything that can be pressed.
- After a step the focus goes to the heading or to what is next, never to nowhere. A dialog gives it back to its button.
- Colour never says something alone. The label is always there.
- Use the browser's own buttons, radio buttons, lists and dialogs first.

## Adding something new

1. Look for a part above that does it. Used once, a new part stays in its page. Used twice, it moves to `src/app/parts.tsx` and gets a section here.
2. Decide its material, then its roles. No colour values, no new sizes.
3. Ask which of the two inks it is: a proposal or a decision? If neither, it is neutral.
4. Count the filled buttons in the view. One.
5. Ask of every value: what would a customer do with it? Nothing: leave it out, in the answer of the server too.

It is done when it:

- [ ] has every state: rest, pointer, pressed, focus, busy, can't be used, error, empty
- [ ] was looked at in light, in dark and without glass
- [ ] works with the keyboard alone and is said properly by a screen reader
- [ ] was looked at at 1440, 1100 with the assistant open, 768 and 390 wide, with nothing running off the side
- [ ] has its empty state (`Empty`), its loading shape and its failure (`Ready`, `Unread`), looked at once each
- [ ] moves through `motion.css` alone, and stands still for a person who asked for less motion
- [ ] is described here, if others will use it
- [ ] passes `npm run check`

## Not there yet

The app differs from the approved design in these points. Bring a part in line when you work on it.

| Point | Design | App today |
| --- | --- | --- |
| Notice | 6 seconds, never for an error | 8 seconds, 12 for an error, and errors use it |
| Menu with the keyboard | Up, Down and letters move between rows | Tab moves; no letters. On a laptop the focus stays on the button |
| Closing a form with something typed | "Leave without saving?" | Closes, and keeps what was typed until the page is reloaded |
| Focus when deleting | Starts on the quiet button | Starts on the name to type or the box to tick |
| Late badge on Today | Late colour, `badge bad` | Waiting colour, `badge warn` |
| Icon alone | A drawn tip | A name for screen readers; the browser's own tip in some places |
| Table on a phone | Each row becomes a card | Not checked for every table |

**Not designed:** charts with more than one series, file upload, a range of dates, the public enquiry form's text sizes, and the emails customers receive. Design them here first.

**Not checked:** a real phone, Safari, Firefox, and the status colours with people who are colour-blind.
