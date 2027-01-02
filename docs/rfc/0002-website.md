# RFC 0002: a website for bugcut

**Status:** agreed on 2 January 2027, with the prototype. The page is online at <https://bugcut.vercel.app/>.
**Date:** 2 January 2027.

## Problem

bugcut has a release and a README, but no page of its own. A link to GitHub shows a file list first. Someone who hears about bugcut should see in a few seconds what it does, and should remember it.

## Goal

One page that shows what bugcut does, proves it with a real run, and gives the install command. The README banner has the same look.

It has failed if a reader remembers the picture and can't say what bugcut does, or if anything on the page isn't true of v0.1.0.

## The scene

The scene is pixel art with color cycling. Every pixel holds a palette number that never changes. Only the colors in the palette move on, and that makes the water fall.

The idea comes from Mark Ferrari's work. bugcut uses the technique, not the art: our scenes are painted by our own code, from noise and simple shapes, and nothing is traced or copied.

**The falls** fill the first screen. It is a valley at night.

- The water comes from a flat mountain in the shape of a database drum.
- It falls in three streams, then two, then one. Fewer blocks pass each ledge, the way bugcut cuts.
- One red block after another falls through the streams: the bug.
- Below, two red tables are left, joined by a line. They are the two tables that are left in the example.

**The lake** ends the page. It is still water at night with the moon's path on it, and it moves much less than the falls.

A second direction for the first screen, a snowfall over a frozen lake, was dropped. It said less about bugcut.

## Snip

Snip is the mascot and takes the place of the logo: a red pixel beetle that cuts. Its jaws are the blades of a pair of scissors, and the finger rings are its goggles. The five blocks and the drop of the old logo are on its shell.

| Where | What Snip does |
|---|---|
| First screen | Stands between the two tables and looks at the falls. Now and then it turns around and waves |
| A real run | Sits on the terminal |
| The case | Holds a red block that it has cut in two |
| Six steps | Acts out each step |
| The lake | Waves goodbye |
| Icon | Its face, on a grid of 16 by 16 pixels |
| README banner | Stands in front of the falls |

`assets/logo.svg` still shows the old logo. Nothing in the repository uses it, so it goes when the page is added.

## The page

One page, in English, dark only. In this order:

| Section | What it shows | Where it comes from |
|---|---|---|
| Menu | Example, How it works, Quick start, Your data, Docs, GitHub | |
| First screen | The falls, the name, one sentence, "Install bugcut", "See a real run", the install command with a copy button, the pause button | README |
| A migration that deletes every order | `bugcut shop.db --migration rebuild_users.sql`, its full report and what `sqlite3` prints for the case | The program, v0.1.0 |
| The case you can share | `case.sql` with a copy button, and the cause | The program, v0.1.0 |
| Six steps from database to bug | The 12 tables of the example, and how each step changes them | `docs/usage.md` and `tests/fixtures/shop.sql` |
| What bugcut does for you | The seven lines of "Why bugcut" | README |
| Install bugcut 0.1.0 | The commands for three systems, and the note for the Mac | README |
| Quick start | The migration of the example, and a bug found with `--check` | README |
| What happens to your data | The six points, and "Read a case before you share it" | README |
| What bugcut can't do | The four limits and a link to all of them | README |
| The lake | "Found a bug in bugcut?", with links to the bug form and the code | README |
| Footer | The release, the docs, security, the license, and the note on Blood | README |

- **The sentence:** "Turn a bug in a big, private database into a small SQL file that anyone can run."
- **Install** has a choice of three: macOS on Apple silicon, Linux x86_64 and Linux arm64. macOS comes first. The five lines are joined with `&&`, so a wrong checksum stops them before anything is unpacked. The README gets the same lines with pull request 6.
- **On a small phone** (up to 640 pixels wide)
  - the first screen has no install command, only the button that leads to it,
  - the lines of the real run wrap, so nothing has to be scrolled sideways,
  - the six steps show one text at a time and stand still until somebody taps one. On wider screens they move on every 3.6 seconds, until somebody picks one.
- **On a Mac** the page says to use `curl` and not the browser, as the README does.
- **Nothing is invented:** no users, quotes, ratings or logos of others.

**The look**

- **Ground color:** `#080d14`. The README's other two pictures, `demo.svg` and `steps.svg`, keep `#14161A`.
- **The scene** stretches to fill the window, so one pixel of the picture isn't always a whole number of screen pixels.
- **Jersey 10** is the pixel font, for headings, buttons, the menu and labels.
- **Figtree** is for text, and **JetBrains Mono** for commands, the report and the case.
- All three fonts are under the Open Font License. Their license files lie beside them.

## How it is built

```
site/index.html      the page
site/style.css
site/page.js         draws the scenes, moves Snip, runs the buttons and the smooth scrolling
site/scene/          palette numbers, packed, and a still picture: falls wide, falls tall, lake
site/art/            Snip, the name and the icon
site/fonts/          the three fonts with their licenses
art/paint.mjs        paints the scenes
art/build.mjs        writes the scenes, the README banner and the picture for link previews
art/snip.py          draws Snip, the name, the icon and two small pictures
art/check.py         compares the page with the README, docs/ and the example
```

Plain HTML, CSS and JavaScript, without a build step. Node and Python are needed only to paint the pictures again. `art/` stays outside `site/`, so it isn't uploaded.

The picture for link previews has the page's full address in `og:image`, because other sites can't use a short one. `og:url` names the page itself.

**Ways to do it**

| Way | For | Against |
|---|---|---|
| **Palette numbers on a canvas** (chosen) | It is real color cycling and small | The scene needs its own painter |
| A video or GIF on the page | No drawing code | A much bigger file at this size, and no real color cycling |
| Three.js or another library | Ready-made effects | A framework for one picture |

**The animation**

- The page shows the still pictures first. The canvas replaces them when the numbers have loaded. Without JavaScript the still pictures stay.
- With reduced motion everything stands still, and the button says "Play motion".
- The pause button stops both scenes, Snip and the six steps.
- Drawing stops when a scene is off screen, when the tab is hidden and when it is paused. Snip stops too.
- No stars twinkle behind the name and the sentence.

**Smooth scrolling**

- The page glides to where the wheel or the trackpad sends it. It is a few lines in `page.js`, without a library.
- The keyboard, the scrollbar and touch stay with the browser. Pressing a key or the mouse button ends a glide.
- Zooming with Ctrl and the wheel, and sideways scrolling, stay with the browser too.
- Steps smaller than a pixel add up. A slow trackpad on a zoomed page sends such steps, and none gets lost.
- It is off with reduced motion and while motion is paused. The menu's links jump then, too.

**No outside requests.** A content security policy in the page allows only the page's own files. So the browser itself blocks any tracker. The page sets no cookie either.

## The README banner

It is on `main` since pull request 5.

- `assets/banner.gif` shows the falls with Snip, the name, "Cut your database down to the bug." and the numbers of the example. It is 297 KB and two seconds long.
- **It loops and doesn't stop.** A README can't have a pause button. Instead, the README gives `assets/banner.png`, a still picture, to everybody who has asked for less motion. The first draft wanted a stop after 30 seconds. That rule is gone.
- It is a GIF and not an SVG, as the first draft wanted.

## What the prototype showed

Measured on 2 January 2027 on one Mac, in Chromium.

| | The falls | The lake |
|---|---|---|
| Palette numbers in use, of 256 | 251 | 89 |
| Pictures a second | 30 | 30 |

- The falls kept their 30 pictures a second in a phone-sized window with the processor slowed down 6 times. A real phone was checked by hand on the same day.
- The whole page is about 410 KB on a desktop and 340 KB on a phone, with everything loaded and nothing compressed.

## Hosting

The page is at <https://bugcut.vercel.app/>, on Vercel's free plan, since 2 January 2027. `site/` was uploaded by hand in the browser with Vercel Drop.

- **To update it:** drop the folder `site/` onto the project in the Vercel dashboard. Nothing updates by itself, not even after a merge.
- **GitHub isn't connected.** Vercel has no access to the repository.
- **Is it allowed?** Yes, as long as the page earns no money. The [terms](https://vercel.com/legal/terms) allow the free plan "for your personal or non-commercial use". Ads, sales or a paid version would need another plan.
- **Is it enough?** The [free plan](https://vercel.com/docs/plans/hobby) includes 100 GB of traffic a month. At 410 KB for a visit, that is about 240,000 visits.
- **Analytics** stay off.

## Not part of this

A blog, a docs site, a light theme, other languages, a newsletter, a try-it-in-the-browser version, a domain of our own, and automatic deploys. The announcement has its own plan.

## Done when

1. The report and the case on the page are the same, letter for letter, as what the released v0.1.0 prints. Only the running time may differ. Every other number has a source in the repository.
2. All three install commands run as copied from the page, and a wrong checksum stops them.
3. Opening the page asks no other server for anything and sets no cookie.
4. Pause, play and copy work with a mouse, by touch and with the keyboard.
5. With reduced motion, and without JavaScript, the page shows a still scene, and all of its text can be read. With JavaScript, a text may stand behind a tab or a step. Without it, every text shows and no button is there that does nothing.
6. Nothing is drawn while the scene is off screen or the tab is hidden, and Snip stands still off screen.
7. The scene runs at its full speed on a real phone. Checked by hand by Mushfikur Rahman on 2 January 2027.
8. No text stands on moving pixels. All text has a contrast of at least 4.5 to 1, and at 320 pixels of width nothing is cut off or has to be scrolled sideways.
9. The banner is under 300 KB, moves in GitHub's README, and is a still picture for everybody who has asked for less motion.
10. Snip is the same figure on the page, in the icon and in the README, and the icon is readable at 16 pixels.
11. The final page looks and moves like the approved prototype. Every difference is named.
12. **Smooth scrolling.**
    - The page ends exactly where the wheel sent it, also with many tiny steps of a trackpad, and never past the top or the end.
    - Home, End, the menu's links and the scrollbar work in the middle of a glide, and end where they should.
    - Ctrl and the wheel zoom the page.
    - With reduced motion, and while motion is paused, nothing glides: not the wheel and not the menu's links.

## How far it is

Checked on 2 January 2027 with the final page on one Mac, in Chromium, Firefox and WebKit. Mushfikur Rahman also checked it by hand in Safari on the Mac on the same day.

The browser tests also passed on the real address, in all three browsers: no request to another server, no cookie.

| Item | Result |
|---|---|
| 1, 2, 3, 5, 8, 10 | Hold |
| 4 | Holds. Mushfikur Rahman checked the copy button by hand on a real phone on 2 January 2027 |
| 6 | Holds, also with another tab in front |
| 7 | Holds. Checked by hand by Mushfikur Rahman on a real phone on 2 January 2027 |
| 9 | Holds. The banner has 297 KB, moves in GitHub's README and stands still with reduced motion |
| 11 | Holds in all three browsers. See below |
| 12 | Holds. The page leaves Ctrl and the wheel to the browser; the zoom itself wasn't tried by hand |

**What differs from the prototype.** Nobody can see any of it.

- The pause button no longer says "pressed" and "Play motion" at once to a screen reader.
- A screen reader hears "Copied" after every copy.
- A browser that translates the page leaves the commands and the SQL alone.
- Snip starts to move up to 0.4 seconds sooner when it comes into view.

## The order

1. The scene, Snip and the README banner are agreed. Done.
2. A throwaway prototype of the whole page, outside the repository, changed until it is approved.
3. The final code on a new branch, then the checks above.
4. Push, pull request and upload, each with its own yes.

## Open decisions

None.
