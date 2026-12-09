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
| Calm live updates | While live data arrives, no card moves, blanks or rebuilds unless a person acted. Cards are placed once, before they show. | method; code to follow |
| First screen | Every page's first card starts on the first screen at phone and desktop widths, and no tall card is mostly empty. | method; code to follow |
| Wording | No "1 items" plurals, doubled words or typos; a calm line for things not set up; a short intro on every page. | method; code to follow |

## Run them

From Node 22 or newer (uses your installed Chrome, Chromium or Edge over the DevTools protocol; no npm packages):

```
node checks/run.mjs https://example.com --width 412
node checks/run.mjs checks/sample-bad.html --width 1280 --modes light,dark --checks tap,contrast
```

Set `BROWSER` to the browser's full path if it is not found. Exit code 0 means every check passed, 1 means a check failed.

In a browser console: paste `checks/ui-checks.js`, then `await uiChecks.all()`. Each check also runs alone:
`uiChecks.tap()`, `uiChecks.contrast()`, `uiChecks.size()`, `uiChecks.overlap()`, `await uiChecks.jump()`.
Each returns `{name, ok, problems}`.

`checks/sample-bad.html` breaks every rule on purpose; `checks/sample-good.html` passes them all.

## Where they come from

These are generic versions of the checks run before every release of the Nashboard Home Assistant dashboard.
The app's own versions also cover icon states, full-screen TV views and hover-only menus; the generic ones keep
the core rule of each.

## Support

If these checks save you a bug report or two, you can [buy me a coffee](https://buymeacoffee.com/jdrummernash1).

## Licence

MIT licence. See [LICENSE](LICENSE).
