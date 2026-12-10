# CGI design reference

The visual rules used on this site, taken from the CGI standard presentation template
(`EN-CGI-Standard-presentation-template.potx`, 2026 edition). Use this file when you style a new
page or component so it matches the rest of the site.

The template is a slide deck, so it defines colours, type, gradients and shapes. It does not define
web components. The button, card, chip and form styles below were designed for this site from those
rules, and are marked as such.

The live implementation is [public/styles.css](public/styles.css). Every value below exists there
as a CSS variable.

## Colours

### Primary

| Name | Hex | Text on top | CSS variable |
| --- | --- | --- | --- |
| CGI Red | `#E31937` | White | `--brand` |
| CGI Purple | `#5236AB` | White | `--accent` |
| White | `#FFFFFF` | Black | `--bg` |
| Black | `#000000` | White | `--ink` |

White is the page background. Black is the text colour. Red and purple are accents, never large
flat backgrounds behind long text.

### Shades

The template allows these for charts and diagrams. The site uses a few of them for hover states,
tints and borders.

| Family | 1 (darkest) | 2 | 3 | 4 | 5 | 6 | 7 (lightest) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Purple | `#200A58` | `#5236AB` | `#6E3FED` | `#9E83F5` | `#BFB5F9` | `#CBC3E6` | `#E6E3F3` |
| Red | `#650A21` | `#991F3D` | `#E31937` | `#FF6A00` | `#FF7362` | `#FF978A` | `#FFCDD2` |
| Grey | `#000000` | `#333333` | `#555555` | `#777777` | `#999999` | `#CCCCCC` | `#EEEEEE` |
| Magenta | `#7E1B4C` | `#A82465` | `#CB7CA3` | | | | |

Use white text on shades 1 to 3 and black text on shades 4 to 7.

Shades the site uses:

| Use | Shade | CSS variable |
| --- | --- | --- |
| Primary button hover | Red 2 `#991F3D` | `--brand-dark` |
| Dark purple tag | Purple 1 `#200A58` | `--accent-dark` |
| Purple tint behind chips and highlights | Purple 7 `#E6E3F3` | `--accent-soft` |
| Focus ring | Purple 4 `#9E83F5` | |
| Secondary text | Grey 3 `#555555` | `--muted` |
| Borders | Grey 6 `#CCCCCC` | `--line` |
| Faint dividers | Grey 7 `#EEEEEE` | `--line-soft` |
| Panel background | `#F2F2F2` (the template's slide grey) | `--panel` |

### Status colours

Only for showing a state (success, warning, error). They are not brand colours.

| Meaning | Hex | CSS variable |
| --- | --- | --- |
| Success | `#128354` | `--ok` |
| Warning | `#F1A425` | |
| Error | `#B00020` | `--err` |

The error red is not CGI Red. Do not swap one for the other.

### Gradients

| Name | Stops | CSS variable |
| --- | --- | --- |
| Gradient A | `#5236AB` to `#A82465` to `#E31937`, left to right | `--grad-a` |
| Gradient B | `#991F3D` to `#E31937` to `#FF6A00` to `#FFCDD2`, left to right | `--grad-b` |

```css
--grad-a: linear-gradient(90deg, #5236ab 0%, #a82465 50%, #e31937 100%);
--grad-b: linear-gradient(90deg, #991f3d 0%, #e31937 40%, #ff6a00 75%, #ffcdd2 100%);
```

How the template uses them, and how the site follows:

- As a thin rule (3px) under a title. Site: under the header (A) and under section headings (B).
- As a full background on section title slides, with white text. Site: the "One app. Every mug." band (A).
- As a ring around a white circle holding a number. Site: the three "How it works" icons (B).

Text on a gradient is always white.

## Typography

One typeface: **Arial** (`Arial, Helvetica, sans-serif`). No web fonts are loaded.

| Element | Size on the site | Weight |
| --- | --- | --- |
| Page title (h1) | 58px, 44px on phones | 400 |
| Section title (h2) | 38 to 44px | 400 |
| Small title (h3) | 20 to 28px | 400 |
| Lead paragraph | 18px | 400 |
| Body | 14 to 16px | 400 |
| Labels, buttons, product names | 13 to 16px | 700 |
| Footer and fine print | 12px | 400 |

Rules:

- Titles are regular weight, not bold. Size carries the hierarchy.
- Titles are left-aligned and black. They are white only on a gradient.
- Bold is for short labels: buttons, tags, product names, totals.
- Uppercase with wide letter spacing is for tiny labels only (the hero eyebrow, tags, table headers).
- Links are CGI Purple and underlined.

## Shape and space

- **Square corners everywhere.** Border radius is 0 on cards, buttons, inputs, chips, tags and panels.
- **Circles are the one exception**: the cart count, the confirmation tick, and the ringed step icons.
- Borders are 1px `#CCCCCC`. Buttons have a 2px border.
- Shadows are neutral black at low opacity (`0 6px 24px rgba(0,0,0,.14)`), used on hover and on floating elements only.
- Sections alternate white and `#F2F2F2`. Content width is 1120px with 24px side padding.

## Components (designed for this site)

### Buttons

| Type | Rest | Hover | Used for |
| --- | --- | --- | --- |
| Primary (`.btn-primary`) | CGI Red fill, white text | Red 2 fill | The main action: "Shop Smart Mugs", "Add to cart", "Checkout securely" |
| Secondary (`.btn-ghost`) | White fill, CGI Purple 2px border and text | CGI Purple fill, white text | Supporting actions: "Apply", "Refresh" |

Both: square, bold 15px Arial, padding `10px 20px`, a 3px Purple 4 outline when focused by keyboard.
One primary button per view where possible.

### Other components

| Component | Style |
| --- | --- |
| Header | White, sticky, 3px Gradient A rule along the bottom |
| Tag (`.brand-tag`) | White bold uppercase text on CGI Purple, or Purple 1 for the staff tag |
| Product card | White, 1px grey border, square, lifts with a shadow on hover |
| Product badge | White bold uppercase text on CGI Red |
| Spec chip | CGI Purple text on Purple 7 |
| Step icon | 60px white circle, 3px Gradient B ring, soft shadow |
| Text input | Square, 1px grey border, CGI Purple border when focused |
| Table header | White uppercase text on CGI Purple |
| Status pill | Purple on Purple 7 for normal, error red on Red 7 for a problem |
| Modal | White, square, 4px CGI Red top border |

## Do and don't

Do:

- Keep pages mostly white with black text, and let red mark the one thing to click.
- Use purple for secondary actions, links and information.
- Use a gradient once or twice per page, as a rule or a single band.

Don't:

- Round the corners of boxes or buttons.
- Bold the titles.
- Put black or coloured text on a gradient.
- Use the status colours as decoration.
- Add a second typeface.

## The 3D mug

The scroll animation in [public/mug-scroll/](public/mug-scroll/) prints "CGI" on the mug in CGI Red
(`#E31937`) on a white glaze, set in [public/index.html](public/index.html) through
`window.MUG_SCROLL_CONFIG`. To print the official logo instead, add the file as
`public/mug-scroll/logo.svg` and set `logoSrc: '/mug-scroll/logo.svg'` there.
