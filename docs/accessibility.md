# Accessibility

Target: WCAG 2.1 level AA on every main surface of the app.

## The automated check

`e2e/accessibility.spec.ts` runs axe-core (`@axe-core/playwright`, tags
`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) against the stubbed app, never a
real model:

- empty chat, and a chat with a streamed reply;
- the desktop sidebar and the open mobile drawer (375x812);
- every settings tab (Model, Connections, Security);
- the Usage dashboard (desktop and 375x812, with the reset panel open), also
  under the graphite and light themes;
- the bot edit modal and the team room.

Serious and critical violations fail the test. Moderate and minor ones are
added to the test annotations (`a11y-moderate`, `a11y-minor`), visible in the
JSON and HTML reports, without failing.

```bash
npx playwright test e2e/accessibility.spec.ts --project=chromium
```

## Fixed in the first audit

- Connect button in Settings > Model: white text on the bot accent (1.77:1)
  now uses the accent foreground token.
- Scrollable sheet body with no focusable content (the Usage tab): the body is
  now a focusable, labelled region so a keyboard can scroll it.

## Known exceptions

None. Axe finds roughly a third of WCAG issues; focus order, screen reader
wording and reduced motion still need a manual pass.
