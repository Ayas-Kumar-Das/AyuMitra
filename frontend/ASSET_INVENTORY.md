# Asset inventory

The supplied ZIP contains nine images. The three full screenshots were used to measure the composition and compare the browser renders. The app renders the remaining six as independent WebP assets.

| Supplied file | Source pixels | Transparency and use | Runtime file |
| --- | ---: | --- | --- |
| Tann page.png | 1366 × 768 | Opaque AyuTann composition | Reference only |
| AyuMann page (male).png | 1366 × 768 | Opaque masculine AyuMann composition | Reference only |
| AyuMann page (female).png | 1366 × 768 | Opaque feminine AyuMann composition | Reference only |
| AyuMitra background.png | 1366 × 768 | Opaque shared cream field | `hero-background.webp` |
| Tann hand.png | 2984 × 3996 | Transparent anatomical foreground. Transparent outer margins trimmed before scaling. | `anatomical-hand.webp` |
| Male bot.png | 1792 × 2400 | Transparent masculine figure. Transparent outer margins trimmed before scaling. | `ayu-masculine.webp` |
| Female bot.png | 1792 × 2400 | Transparent feminine figure. Transparent outer margins trimmed before scaling. | `ayu-feminine.webp` |
| Blue rings.png | 1366 × 768 | Transparent ring plane. Original framing preserved. | `rings-blue.webp` |
| Burgundy rings.png | 1366 × 768 | Transparent ring plane. Original framing preserved. | `rings-burgundy.webp` |

Runtime files live in `src/assets/`. The figures preserve their source proportions. Desktop intentionally crops the artwork at the viewport boundary as in the reference. The only added illustration asset is the small wordmark-derived site icon. Interface icons come from Lucide.

## Font

`source-assets/fonts/The-Seasons-Font.zip` was supplied in the frontend folder. It includes The Seasons WOFF2 and TTF files with no license paperwork in the archive. Local development self-hosts the Regular WOFF2 from `src/assets/fonts/the-seasons-regular.woff2`, using `font-display: swap`. The Seasons is used for headings. Long-form copy and controls use the system sans serif.

The foundry licenses web use separately. Use the default Instrument Serif production build until the license for your deployment has been confirmed. With the appropriate web license, place the authorized Regular WOFF2 at the path above and set `AYU_LICENSED_WEBFONT=true` when building. [Foundry web licensing](https://mycreativeland.com/licensing/web/).
