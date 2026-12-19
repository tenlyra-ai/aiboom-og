#!/usr/bin/env node
import { generateOgImage, DEFAULT_MODEL_ID, OG_THEMES } from '../src/index.js';

function parseArgs(argv) {
  const out = {
    title: '',
    subtitle: '',
    brand: '',
    theme: 'editorial',
    extra: '',
    modelId: DEFAULT_MODEL_ID,
    resolution: '2k',
    aspect: '16:9',
    outPath: 'public/og.png',
    dryRun: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '-h' || a === '--help') out.help = true;
    else if (a === '--dry-run' || a === '--quote') out.dryRun = true;
    else if (a === '--title') out.title = argv[++i] ?? '';
    else if (a === '--subtitle') out.subtitle = argv[++i] ?? '';
    else if (a === '--brand') out.brand = argv[++i] ?? '';
    else if (a === '--theme') out.theme = argv[++i] ?? 'editorial';
    else if (a === '--extra') out.extra = argv[++i] ?? '';
    else if (a === '--model') out.modelId = argv[++i] ?? DEFAULT_MODEL_ID;
    else if (a === '--quality' || a === '--resolution') out.resolution = String(argv[++i] ?? '2k').toLowerCase();
    else if (a === '--aspect') out.aspect = argv[++i] ?? '16:9';
    else if (a === '--out' || a === '-o') out.outPath = argv[++i] ?? 'public/og.png';
  }
  return out;
}

const HELP = `aiboom-og — Generate 2K/4K Open Graph social cards with Ideogram 4.6 Dev via aiboom.ai

Usage:
  AIBOOM_API_KEY=<token> npx aiboom-og --title "Launch Post" [options]

Options:
  --title <text>        Headline rendered on the OG card (required)
  --subtitle <text>     Optional secondary line underneath the headline
  --brand <text>        Optional subtle brand wordmark in top-left corner
  --theme <name>        ${Object.keys(OG_THEMES).join(' | ')} (default: editorial)
  --quality <2k|4k>     Output tier (default: 2k)
  --model <id>          Model ID (default: ${DEFAULT_MODEL_ID})
  --out, -o <path>      Output file path (default: public/og.png)
  --dry-run, --quote    Fetch exact server price quote without spending credits
  -h, --help            Show this help

Get your free MCP key (45 free credits on sign-in, $9/mo Wholesale Club):
  https://aiboom.ai/#s-mcp
`;

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.title) {
    process.stdout.write(HELP);
    process.exit(args.help ? 0 : 1);
  }
  const apiKey = process.env.AIBOOM_API_KEY || process.env.AIBOOM_TOKEN || '';
  const res = await generateOgImage({ ...args, apiKey });
  if (res.dryRun) {
    process.stdout.write(JSON.stringify({ ok: true, mode: 'quote', modelId: res.modelId, resolution: res.resolution, quote: res.quote }, null, 2) + '\n');
    return;
  }
  process.stdout.write(JSON.stringify({ ok: true, taskId: res.taskId, outPath: res.outPath, bytes: res.bytes, imageUrl: res.imageUrl }, null, 2) + '\n');
}

main().catch((err) => {
  process.stderr.write(`Error: ${err?.message || err}\n`);
  process.exit(1);
});
