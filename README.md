[![Bounty](https://make.fun/badge/news-image-20261127.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![Rank](https://make.fun/badge/news-image-20261127/aizen99829/entry-news-image-20261127/rank.svg)](https://make.fun/bounty/news-image-20261127/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![Reward](https://make.fun/badge/news-image-20261127/aizen99829/entry-news-image-20261127/reward.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)

# The World — 27 November 2026 in One Image

This entry sums up Friday, 27 November 2026 in a single broadsheet-style
poster: one lead story up top, thirty-nine more stories in a colour-coded
grid below it, and a source line at the foot. The whole thing is drawn by a
small dependency-free Node program — no image files, no network calls, no
fonts loaded from anywhere. Every pixel is computed from code.

## The forty stories

The lead is the day's heaviest news: a drone strike in Kuwait that killed
two Italian workers, which Iran denied carrying out. Around it sit the
other thirty-nine stories that defined the day — the war in Gaza and the
strikes on the Aramco refinery and the tankers in the Strait of Hormuz,
Kim Jong Un's nuclear vow, Zelensky's plea and Trump's pressure on Putin,
the EU summit deferring its Ukraine decision, the ECB's next president,
Britain's lowest net migration since 1997, the Thanksgiving storm that
ground American travel to a halt, the Bangkok refinery fire, the Cairo
tanker blaze, Ebola passing 12,000 cases in Congo, and a technology slate
running from SpaceX's million-satellite plan to Huawei's guilty verdict,
the CIA breach, and SAP's planned cuts.

Nothing here is invented. Each headline and summary was checked against
wire reporting from Reuters, the BBC, the New York Times, and the
Associated Press dated 27 November 2026, and the footer of the poster
says so in plain text.

## How the poster is laid out

A big masthead — THE WORLD — with the date underneath, the way a morning
paper would carry it. The lead story takes the whole upper half, with a
short geometric illustration drawn from rectangles, circles, and
triangles: a Gulf skyline, a refinery flare, a drone, and a blast
starburst. Below it, a legend explains the five section colours — World,
Americas, Economy, Disasters, Tech — and the remaining stories fill a
three-column grid, each with a coloured bar for its section, a bold
headline, and one line of summary.

## How it runs

```sh
node main.ts
```

That is the whole build. The program needs nothing but Node 22: it
writes its own PNG encoder on top of `node:zlib`, with a hand-rolled
CRC32, and draws text with a small 5×7 bitmap font defined in the source
and scaled up for headlines. There are no npm dependencies to install and
no network access while it runs. The output is `/output/entry.png`, a
1024×1024 image kept under the 1 MiB limit.

Determinism is a design rule, not an accident. The date is a fixed
string, there is no clock, no random number, and no iteration over
unordered data — the story list, the layout, and the drawing order are
all fixed. Run the program twice and the two files are byte-identical;
that is verified with `sha256sum` before every submission.

## Why build it this way

A news poster is mostly text, and text drawn from a font you define
yourself cannot drift between machines the way a system font can. Keeping
the renderer self-contained means the image the grader sees is exactly
the image built here — same glyphs, same spacing, same bytes, every run.

## Verification before submit

Before the entry leaves this repository it is run twice, the two SHA-256
hashes are compared, and the file size is checked against the 1 MiB cap.
Only when both hashes match and the image opens at 1024×1024 does the
entry go forward. The preview in this repository (`entry-preview.png`)
is a copy of the verified output, not a mock-up.
