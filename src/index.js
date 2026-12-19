import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export const DEFAULT_MCP_URL = 'https://aiboom.ai/mcp';
export const DEFAULT_MODEL_ID = 'ideogram_46_dev';
export const ALLOWED_MCP_HOSTS = Object.freeze(['aiboom.ai', 'www.aiboom.ai']);
export const ALLOWED_MEDIA_HOST_SUFFIXES = Object.freeze([
  'aiboom.ai',
  'media.getaireels.com',
  'r2.cloudflarestorage.com',
  'kie.ai',
  'aiquickdraw.com',
  'tempfile.aiquickdraw.com',
]);

export const OG_THEMES = Object.freeze({
  editorial: 'Clean Swiss editorial white paper background (#FAFAFA), crisp charcoal grotesque headline typography, subtle hairline grid, generous margins, modern SaaS launch card, zero clutter',
  dark: 'Refined deep charcoal studio background (#0D0F14), sharp high-contrast white headline typography, subtle glass border and soft cool rim light, modern developer product card',
  minimal: 'Warm alabaster studio surface (#F7F6F2), refined serif-meets-sans typographic layout, quiet minimalist framing, high legibility at small social preview sizes',
  gradient: 'Bright light architectural studio surface with a delicate pastel prism light wash in the corner, crisp dark headline typography, clean high-contrast social card',
});

function sanitizeText(value, maxLen = 160) {
  return String(value ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function buildOgPrompt({ title, subtitle = '', brand = '', theme = 'editorial', extra = '' } = {}) {
  const cleanTitle = sanitizeText(title, 140);
  if (!cleanTitle) throw new Error('aiboom-og: title is required');
  const cleanSub = sanitizeText(subtitle, 180);
  const cleanBrand = sanitizeText(brand, 48);
  const style = OG_THEMES[theme] || OG_THEMES.editorial;
  const parts = [
    'Open Graph 16:9 social preview card design (1200x630 safe composition, centered breathing room, zero cropped letters).',
    style + '.',
    `Render the exact headline text verbatim with spotless spelling: "${cleanTitle}".`,
  ];
  if (cleanSub) parts.push(`Render the smaller subtitle verbatim underneath: "${cleanSub}".`);
  if (cleanBrand) parts.push(`Place a subtle brand wordmark "${cleanBrand}" in the top-left corner.`);
  if (extra) parts.push(sanitizeText(extra, 300));
  parts.push('Flat 2D graphic layout, sharp vector-like typography, no watermarks, no extra random words.');
  return parts.join(' ');
}

export function assertTrustedUrl(rawUrl, allowedHosts, { allowSuffix = false } = {}) {
  let u;
  try { u = new URL(String(rawUrl)); } catch { throw new Error('aiboom-og: invalid URL'); }
  if (u.protocol !== 'https:') throw new Error('aiboom-og: only HTTPS URLs are allowed');
  const host = u.hostname.toLowerCase();
  const ok = allowedHosts.some((h) => (allowSuffix ? host === h || host.endsWith('.' + h) : host === h));
  if (!ok) throw new Error(`aiboom-og: untrusted host "${host}"`);
  return u.toString();
}

export function redactToken(text, token) {
  const s = String(text ?? '');
  if (!token || token.length < 6) return s;
  return s.split(token).join('[REDACTED]');
}

function parseMcpBody(text) {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) throw new Error('aiboom-og: empty MCP response');
  if (trimmed.startsWith('{')) return JSON.parse(trimmed);
  for (const line of trimmed.split(/\r?\n/)) {
    if (line.startsWith('data:')) {
      const payload = line.slice(5).trim();
      if (payload.startsWith('{')) return JSON.parse(payload);
    }
  }
  throw new Error('aiboom-og: could not parse MCP response');
}

function unwrapToolResult(rpc) {
  if (rpc.error) throw new Error(`aiboom-og MCP error: ${rpc.error.message || rpc.error.code || 'unknown'}`);
  const result = rpc.result || {};
  if (result.structuredContent && typeof result.structuredContent === 'object') return result.structuredContent;
  const textPart = (result.content || []).find((c) => c && c.type === 'text' && typeof c.text === 'string');
  if (textPart) {
    try { return JSON.parse(textPart.text); } catch { return { text: textPart.text, isError: Boolean(result.isError) }; }
  }
  return result;
}

export async function callMcpTool({
  toolName,
  args = {},
  apiKey,
  mcpUrl = DEFAULT_MCP_URL,
  fetchImpl = globalThis.fetch,
}) {
  if (!apiKey || typeof apiKey !== 'string') {
    throw new Error('aiboom-og: AIBOOM_API_KEY is required (get your MCP token at https://aiboom.ai/#s-mcp)');
  }
  const safeUrl = assertTrustedUrl(mcpUrl, ALLOWED_MCP_HOSTS, { allowSuffix: false });
  const body = JSON.stringify({
    jsonrpc: '2.0',
    id: Date.now(),
    method: 'tools/call',
    params: { name: toolName, arguments: args },
  });
  let res;
  try {
    res = await fetchImpl(safeUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'User-Agent': 'aiboom-og/1.0.0',
      },
      body,
    });
  } catch (err) {
    throw new Error(redactToken(err?.message || String(err), apiKey));
  }
  const raw = await res.text();
  if (!res.ok) {
    throw new Error(redactToken(`aiboom-og: HTTP ${res.status} from MCP: ${raw.slice(0, 240)}`, apiKey));
  }
  const parsed = unwrapToolResult(parseMcpBody(raw));
  if (parsed && (parsed.isError || parsed.error)) {
    throw new Error(redactToken(`aiboom-og: tool "${toolName}" failed: ${parsed.error || parsed.text || 'unknown'}`, apiKey));
  }
  return parsed;
}

export function extractOutputUrl(statusObj) {
  if (!statusObj || typeof statusObj !== 'object') return null;
  const direct = [
    ...(Array.isArray(statusObj.urls) ? statusObj.urls : []),
    ...(Array.isArray(statusObj.outputUrls) ? statusObj.outputUrls : []),
    ...(Array.isArray(statusObj.resultUrls) ? statusObj.resultUrls : []),
    statusObj.url,
    statusObj.outputUrl,
    statusObj.resultUrl,
  ];
  for (const item of direct) {
    if (typeof item === 'string' && item.startsWith('https://')) return item;
    if (item && typeof item.url === 'string' && item.url.startsWith('https://')) return item.url;
  }
  return null;
}

export async function quoteOgImage({
  title,
  subtitle = '',
  brand = '',
  theme = 'editorial',
  extra = '',
  modelId = DEFAULT_MODEL_ID,
  resolution = '2k',
  aspect = '16:9',
  apiKey,
  mcpUrl = DEFAULT_MCP_URL,
  fetchImpl = globalThis.fetch,
} = {}) {
  const prompt = buildOgPrompt({ title, subtitle, brand, theme, extra });
  const quote = await callMcpTool({
    toolName: 'quote',
    args: { modelId, aspect, resolution },
    apiKey,
    mcpUrl,
    fetchImpl,
  });
  return { prompt, quote, modelId, aspect, resolution };
}

export async function generateOgImage({
  title,
  subtitle = '',
  brand = '',
  theme = 'editorial',
  extra = '',
  modelId = DEFAULT_MODEL_ID,
  resolution = '2k',
  aspect = '16:9',
  outPath = null,
  dryRun = false,
  apiKey,
  mcpUrl = DEFAULT_MCP_URL,
  pollIntervalMs = 2000,
  maxWaitMs = 120000,
  fetchImpl = globalThis.fetch,
  sleepImpl = (ms) => new Promise((r) => setTimeout(r, ms)),
} = {}) {
  const { prompt, quote } = await quoteOgImage({
    title, subtitle, brand, theme, extra, modelId, resolution, aspect, apiKey, mcpUrl, fetchImpl,
  });
  if (dryRun) {
    return { dryRun: true, prompt, quote, modelId, aspect, resolution };
  }
  const quoteToken = quote?.quoteToken || quote?.token;
  if (!quoteToken) throw new Error('aiboom-og: server quote did not return quoteToken');

  const started = await callMcpTool({
    toolName: 'start',
    args: { quoteToken, prompt },
    apiKey,
    mcpUrl,
    fetchImpl,
  });
  const jobId = started?.jobId || started?.taskId || started?.id;
  if (!jobId) throw new Error('aiboom-og: start did not return jobId');

  const deadline = Date.now() + maxWaitMs;
  let finalStatus = null;
  while (Date.now() <= deadline) {
    const st = await callMcpTool({
      toolName: 'status',
      args: { jobId, wait_seconds: 15 },
      apiKey,
      mcpUrl,
      fetchImpl,
    });
    const state = String(st?.status || '').toLowerCase();
    if (state === 'done' || state === 'succeeded' || state === 'completed') {
      finalStatus = st;
      break;
    }
    if (state === 'failed' || state === 'error' || state === 'cancelled') {
      throw new Error(`aiboom-og: generation failed (${st?.errorCode || st?.error || state}; failed runs auto-refund)`);
    }
    await sleepImpl(pollIntervalMs);
  }
  if (!finalStatus) throw new Error('aiboom-og: timed out waiting for image');

  const rawImageUrl = extractOutputUrl(finalStatus);
  if (!rawImageUrl) throw new Error('aiboom-og: completed status did not include an image URL');
  const safeImageUrl = assertTrustedUrl(rawImageUrl, ALLOWED_MEDIA_HOST_SUFFIXES, { allowSuffix: true });

  let bytes = null;
  if (outPath) {
    const imgRes = await fetchImpl(safeImageUrl, { headers: { 'User-Agent': 'aiboom-og/1.0.0' } });
    if (!imgRes.ok) throw new Error(`aiboom-og: image download failed with HTTP ${imgRes.status}`);
    const buf = Buffer.from(await imgRes.arrayBuffer());
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, buf);
    bytes = buf.length;
  }
  return { dryRun: false, jobId, imageUrl: safeImageUrl, outPath, bytes, prompt, quote };
}
