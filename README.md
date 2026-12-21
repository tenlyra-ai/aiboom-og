# aiboom-og

> **[Start Free at aiboom.ai (45 Free Credits — No Card Required) →](https://aiboom.ai/?utm_source=npm&utm_medium=readme&utm_campaign=aiboom_og)**
>
> Generate crisp **2K / 4K Open Graph (OG) images** with accurate typography via **Ideogram 4.6 Dev** — plus unlock **Seedance 2.6**, **Kling 4.5**, **Nano Banana 3**, and **Suno V6** under one **`$9/mo` Wholesale Club** (250 credits included, ~`$0.034` per 2K OG card, 100% auto-refund on failed jobs).
>
> **[Get Your Free API Key in 30 Seconds →](https://aiboom.ai/#s-mcp?utm_source=npm&utm_medium=readme&utm_campaign=aiboom_og)**

Zero-dependency CLI & ESM library to generate crisp **2K / 4K Open Graph (OG) images** with accurate typography for Next.js, Astro, Hugo, and blogs — powered by **Ideogram 4.6 Dev** on [aiboom.ai](https://aiboom.ai/?utm_source=npm&utm_medium=readme&utm_campaign=aiboom_og).

- **Spotless text rendering:** uses `ideogram_46_dev` (`2K` or `4K`) instead of blurry diffusion text.
- **Exact server quote before spend:** inspect exact cost with `--dry-run` / `quoteOgImage()`.
- **100% auto-refund** on technical failures or timeouts.
- **Wholesale Club pricing on [aiboom.ai](https://aiboom.ai/?utm_source=npm&utm_medium=readme&utm_campaign=aiboom_og):** `$9/mo` Wholesale Club (250 credits included + eternal USD wallet, ~`$0.034` per 2K card, ~`$0.068` per 4K card) and **45 free credits** on sign-in (Google, ChatGPT, Telegram, or Email).

## Quick Start (CLI)

```bash
export AIBOOM_API_KEY="your-token-from-aiboom-ai-mcp"

# 1. Check exact price first ($0 spent)
npx aiboom-og --title "Ship 2K OG Cards in 5 Seconds" --brand "acme.dev" --dry-run

# 2. Generate and save to public/og.png
npx aiboom-og \
  --title "Ship 2K OG Cards in 5 Seconds" \
  --subtitle "Accurate typography with Ideogram 4.6 Dev" \
  --brand "acme.dev" \
  --theme editorial \
  --out public/og.png
```

## Programmatic Usage (Next.js / Astro / Build Scripts)

```js
import { generateOgImage } from 'aiboom-og';

const result = await generateOgImage({
  title: 'Introducing v2.0',
  subtitle: 'Faster builds, zero config',
  brand: 'acme.dev',
  theme: 'dark', // editorial | dark | minimal | gradient
  resolution: '2k', // 2k | 4k
  outPath: 'public/og-v2.png',
  apiKey: process.env.AIBOOM_API_KEY,
});
console.log(result.outPath, result.bytes);
```

## Get an API Key

Sign in at [aiboom.ai/#s-mcp](https://aiboom.ai/#s-mcp) to copy your revocable MCP Bearer token (includes 45 free credits on verified sign-in).

## License

MIT
