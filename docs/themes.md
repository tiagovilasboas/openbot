# Themes

Open Bot ships three color themes and reads more from a folder you own. Pick one in **Settings, Model tab, Color theme**. The choice is saved with your other settings, so it follows you across devices that share the server.

| Theme        | Base  | Notes                                                           |
| ------------ | ----- | --------------------------------------------------------------- |
| `true-black` | dark  | The default. It sets nothing: the stylesheet colors are used.   |
| `graphite`   | dark  | Softer greys, for people who find true black too stark.         |
| `light`      | light | A full light palette. It also switches `color-scheme` to light. |

## Add your own

Put one `.json` file per theme in the `themes` folder inside the data directory:

- `~/.openbot/themes/` by default;
- `$OPENBOT_DATA_DIR/themes/` when you set `OPENBOT_DATA_DIR`.

The settings screen shows the exact path. Reopen Settings to reload the folder; no restart is needed.

```json
{
  "id": "midnight-blue",
  "name": "Midnight blue",
  "base": "dark",
  "colors": {
    "background": "#0a1020",
    "surface": "#111a2e",
    "accent": "#7aa2ff",
    "accent-foreground": "#06112b"
  }
}
```

- `id`: lowercase letters, digits and hyphens, 1 to 40 characters, unique. It cannot reuse a built-in id.
- `name`: shown in the picker, up to 40 characters.
- `base`: `dark` or `light`. Tokens you leave out keep the base's value (the stock dark colors, or the `light` preset).
- `colors`: any of the tokens below.

### Tokens

`background`, `foreground`, `surface`, `surface-secondary`, `surface-tertiary`, `overlay`, `muted`, `subtle`, `default`, `field-background`, `accent`, `accent-foreground`, `success`, `success-foreground`, `warning`, `warning-foreground`, `danger`, `danger-foreground`, `segment`, `border`, `separator`, `backdrop`, `sidebar`.

Anything else is rejected. Colors are limited to plain color syntax: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`/`rgba()`, `hsl()`/`hsla()` and `oklch()`, with numbers only, up to 64 characters. Names such as `red`, `var()`, `url()`, comments and any `;`, `{`, `}`, quotes or `<` make the file invalid.

## Limits and errors

- At most 20 files are read (by file name); each file is at most 16 KB.
- A file that is not valid JSON, breaks a rule above, reuses an id or is a symbolic link is skipped, and Settings says how many were skipped.
- A theme that misses WCAG AA contrast (4.5:1) for `foreground` on `background`, `muted` on `background`, `accent-foreground` on `accent` or `danger-foreground` on `danger` is still allowed. The picker marks it with a low contrast warning.
- If the selected theme file is removed, the app falls back to `true-black`.

## Notes for maintainers

The code lives in `src/features/themes/`. Validation (`theme-validation.ts`, `color-value.ts`) is the only gate between a file and CSS, so changes there need a regression test in `theme-validation.test.ts`. The dark defaults in `default-colors.ts` must match `src/app/globals.css`; a test checks it.

Known gap: the stock dark `danger-foreground` on `danger` is about 3:1, under AA. It predates the themes and changing it would alter the default colors, so `presets.test.ts` pins it as the one exception. The browser tab color (`theme-color`) does not follow the theme yet.
