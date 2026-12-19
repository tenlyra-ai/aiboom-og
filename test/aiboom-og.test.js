import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  buildOgPrompt,
  assertTrustedUrl,
  redactToken,
  generateOgImage,
  ALLOWED_MCP_HOSTS,
  ALLOWED_MEDIA_HOST_SUFFIXES,
} from '../src/index.js';

test('buildOgPrompt includes verbatim title, subtitle, brand, and theme', () => {
  const p = buildOgPrompt({
    title: 'Launch Day 2026',
    subtitle: 'Zero-config OG cards',
    brand: 'aiboom.ai',
    theme: 'dark',
  });
  assert.match(p, /"Launch Day 2026"/);
  assert.match(p, /"Zero-config OG cards"/);
  assert.match(p, /"aiboom\.ai"/);
  assert.match(p, /#0D0F14/);
  assert.throws(() => buildOgPrompt({ title: '   ' }), /title is required/);
});

test('assertTrustedUrl blocks non-HTTPS and untrusted SSRF hosts', () => {
  assert.equal(assertTrustedUrl('https://aiboom.ai/mcp', ALLOWED_MCP_HOSTS), 'https://aiboom.ai/mcp');
  assert.throws(() => assertTrustedUrl('http://aiboom.ai/mcp', ALLOWED_MCP_HOSTS), /only HTTPS/);
  assert.throws(() => assertTrustedUrl('https://169.254.169.254/latest', ALLOWED_MCP_HOSTS), /untrusted host/);
  assert.throws(() => assertTrustedUrl('https://evil.example/og.png', ALLOWED_MEDIA_HOST_SUFFIXES, { allowSuffix: true }), /untrusted host/);
  assert.equal(
    assertTrustedUrl('https://media.getaireels.com/v2/og.png', ALLOWED_MEDIA_HOST_SUFFIXES, { allowSuffix: true }),
    'https://media.getaireels.com/v2/og.png',
  );
});

test('redactToken strips bearer secret from error messages', () => {
  const secret = 'aiboom_secret_token_999';
  assert.equal(redactToken(`failed with ${secret} in header`, secret), 'failed with [REDACTED] in header');
});

test('generateOgImage dryRun quotes without calling start', async () => {
  const calls = [];
  const fetchImpl = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    calls.push(body.params.name);
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        jsonrpc: '2.0',
        id: body.id,
        result: { structuredContent: { quoteToken: 'qt_1', credits: 8, usd: 0.034 } },
      }),
    };
  };
  const r = await generateOgImage({ title: 'Dry Run Card', dryRun: true, apiKey: 'tok_123456', fetchImpl });
  assert.equal(r.dryRun, true);
  assert.deepEqual(calls, ['quote']);
  assert.equal(r.quote.quoteToken, 'qt_1');
});

test('generateOgImage full flow: quote -> start -> poll -> trusted download to disk', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'aiboom-og-'));
  try {
    const outPath = join(dir, 'nested', 'og.png');
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    let polls = 0;
    const fetchImpl = async (url, opts) => {
      if (url === 'https://media.getaireels.com/gen/og_1.png') {
        return { ok: true, status: 200, arrayBuffer: async () => pngBytes };
      }
      const body = JSON.parse(opts.body);
      const tool = body.params.name;
      if (tool === 'quote') {
        assert.equal(body.params.arguments.modelId, 'ideogram_46_dev');
        assert.equal(body.params.arguments.resolution, '4k');
        return { ok: true, status: 200, text: async () => JSON.stringify({ result: { structuredContent: { quoteToken: 'qt_ok', credits: 16 } } }) };
      }
      if (tool === 'start') {
        assert.equal(body.params.arguments.quoteToken, 'qt_ok');
        return { ok: true, status: 200, text: async () => JSON.stringify({ result: { structuredContent: { jobId: 'g_og_1' } } }) };
      }
      if (tool === 'status') {
        assert.equal(body.params.arguments.jobId, 'g_og_1');
        assert.equal(body.params.arguments.wait_seconds, 15);
        polls += 1;
        const payload = polls === 1
          ? { status: 'running' }
          : { status: 'done', urls: ['https://media.getaireels.com/gen/og_1.png'] };
        return { ok: true, status: 200, text: async () => JSON.stringify({ result: { structuredContent: payload } }) };
      }
      throw new Error(`unexpected tool ${tool}`);
    };
    const r = await generateOgImage({
      title: 'Full Flow',
      resolution: '4k',
      outPath,
      apiKey: 'tok_abcdef123',
      fetchImpl,
      sleepImpl: async () => {},
    });
    assert.equal(r.jobId, 'g_og_1');
    assert.equal(r.bytes, pngBytes.length);
    assert.deepEqual(readFileSync(outPath), pngBytes);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
