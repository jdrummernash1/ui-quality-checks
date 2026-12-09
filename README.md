# UI quality checks

Browser checks that keep an interface easy to tap, easy to read and calm while it updates.
They run on any web page, in light and dark, with no packages to install.

Site: https://jdrummernash1.github.io/ui-quality-checks/

## The checks

| Check | Rule | Status |
|---|---|---|
| `tap` | Every visible control has a hit area of at least 44 x 44 px (aim for 48). A smaller icon passes when real hit testing 22 px from its centre still lands on it (an invisible padding or `::before` area, or a wrapping label). Inline links in running text are exempt. | ready |
| `contrast` | Text meets WCAG AA against the background it really sits on: 4.5:1, or 3:1 for large text (24 px, or 18.66 px bold). Run it in light and dark. Text over an image or gradient is listed for a look by eye. | ready |
| `size` | Sibling buttons in one bar or group (same parent, same row) share one height within 2 px, and one width when they are icon-only. | ready |
| `overlap` | No two controls overlap by more than 2 px (one nested inside the other is fine). | ready |
| `jump` | Opening or closing an expandable (`details`, or anything with `aria-expanded`) never moves the control that was tapped by more than 4 px on screen. | ready |
| `calm` | While live data updates the page and no one touches it (default 4 s, `--watch` ms), no card moves or changes size by more than 2 px, goes blank, or is removed and rebuilt. A tap, key or scroll starts a fresh baseline. | ready |
| `firstscreen` | The first card starts on the first screen (run it at a phone and a desktop width), and no card taller than half the window has less than 40 % of its height holding text, pictures or controls. | ready |
| `wording` | No "1 devices" style plurals after the number one (units such as `1 ms` are skipped) and no doubled words ("the the"), including across inline tags. | ready |

`calm` and `firstscreen` find cards with `[data-card], .card, .panel, article, section, [role=region]`; pass `--selector` (or `{selector}` in the console) to name your own.
Typos, calm "not set up" lines and page intros still need a person's read.

## Run them

From Node 22 or newer (uses your installed Chrome, Chromium or Edge over the DevTools protocol; no npm packages):

```
node checks/run.mjs https://example.com --width 412
node checks/run.mjs checks/sample-bad.html --width 1280 --modes light,dark --checks tap,contrast
node checks/run.mjs checks/samples/calm-bad.html --checks calm --watch 6000 --selector .card
```

Set `BROWSER` to the browser's full path if it is not found. Exit code 0 means every check passed, 1 means a check failed.

In a browser console: paste `checks/ui-checks.js`, then `await uiChecks.all()`. Each check also runs alone:
`uiChecks.tap()`, `uiChecks.contrast()`, `uiChecks.size()`, `uiChecks.overlap()`, `await uiChecks.jump()`,
`await uiChecks.calm({watch: 6000})`, `uiChecks.firstscreen()`, `uiChecks.wording({allow: ['kudos']})`.
Each returns `{name, ok, problems}`.

`checks/sample-bad.html` breaks the first five rules on purpose; `checks/sample-good.html` passes them all.
`checks/samples/` has a good and a bad page for each of `calm`, `first-screen` and `wording`.

## Where they come from

These are generic versions of the checks run before every release of the Nashboard Home Assistant dashboard.
The app's own versions also cover icon states, full-screen TV views and hover-only menus; the generic ones keep
the core rule of each.

## Support

If these checks save you a bug report or two, you can [buy me a coffee](https://buymeacoffee.com/jdrummernash1).

## Licence

MIT licence. See [LICENSE](LICENSE).
