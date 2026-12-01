/**
 * The Gemini loop with a stand-in model: checks that tool calls run, that the
 * model's turns go back unchanged (thought signatures included), and that the
 * reply and buttons come out right. No network, no API key.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GoogleGenAI } from '@google/genai';
import { MAX_ROUNDS, respond } from '../src/agent.ts';
import { systemInstruction } from '../src/prompt.ts';
import { NOW, fakeDeps } from './fixtures.ts';

interface Scripted {
  parts: any[];
}

/** A stand-in for `ai.models.generateContent` that replays scripted turns and records requests. */
function fakeAi(turns: Scripted[]) {
  const requests: any[] = [];
  const ai = {
    models: {
      generateContent: async (req: any) => {
        requests.push(structuredClone(req));
        const t = turns.shift() ?? { parts: [{ text: 'fallback text' }] };
        const calls = t.parts.filter((p) => p.functionCall).map((p) => p.functionCall);
        const text = t.parts
          .filter((p) => p.text && !p.thought)
          .map((p) => p.text)
          .join('');
        return {
          candidates: [{ content: { role: 'model', parts: t.parts } }],
          functionCalls: calls.length ? calls : undefined,
          text: text || undefined,
          usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 10, thoughtsTokenCount: 5 },
        };
      },
    },
  };
  return { ai: ai as unknown as GoogleGenAI, requests };
}

test('a tool round: availability checked, signature kept, buttons returned', async () => {
  const { ai, requests } = fakeAi([
    {
      parts: [
        {
          functionCall: {
            id: 'c1',
            name: 'check_availability',
            args: { check_in: '2026-12-24', check_out: '2026-12-26', adults: 2 },
          },
          thoughtSignature: 'SIG-1',
        },
      ],
    },
    { parts: [{ text: 'Yes! Non-AC cottages are free for 24–26 Dec at ₹13,000 for the stay.' }] },
  ]);
  const r = await respond({
    ai,
    site: 'village',
    history: [],
    message: 'Any cottage free 24 to 26 Dec for 2?',
    deps: fakeDeps(),
    requestsSaved: 0,
  });

  assert.match(r.reply, /₹13,000/);
  assert.deepEqual(r.toolsUsed, ['check_availability']);
  assert.ok(r.actions.some((a) => a.type === 'book'));
  assert.equal(r.usage.calls, 2);
  // The second request carries the model's call with its signature, then the tool's answer.
  const second = requests[1].contents;
  assert.equal(second[1].role, 'model');
  assert.equal(second[1].parts[0].thoughtSignature, 'SIG-1');
  assert.equal(second[2].parts[0].functionResponse.id, 'c1');
  assert.equal(second[2].parts[0].functionResponse.response.output.nights, 2);
  // History for the next message = user, model call, tool result, model answer.
  assert.deepEqual(
    r.history.map((c) => c.role),
    ['user', 'model', 'user', 'model'],
  );
});

test('instructions: site knowledge, today and the rules', () => {
  const s = systemInstruction('resort', NOW);
  assert.match(s, /Chamtaburu Eco Resort/);
  assert.match(s, /Today is Tuesday, 2026-12-01/);
  assert.match(s, /ONLY from the check_availability tool/);
  assert.match(s, /Bamboo Cottage/);
});

test('the last round may not call tools, and an empty answer falls back to WhatsApp', async () => {
  const loop = Array.from({ length: MAX_ROUNDS }, () => ({
    parts: [
      { functionCall: { name: 'check_availability', args: { check_in: 'x', check_out: 'y' } } },
    ],
  }));
  const { ai, requests } = fakeAi(loop);
  const r = await respond({
    ai,
    site: 'village',
    history: [],
    message: 'hi',
    deps: fakeDeps(),
    requestsSaved: 0,
  });
  assert.equal(requests.at(-1).config.toolConfig.functionCallingConfig.mode, 'NONE');
  assert.match(r.reply, /WhatsApp/);
  assert.equal(r.actions.at(-1)?.type, 'whatsapp');
});

test('a blocked or empty response falls back to WhatsApp', async () => {
  const { ai } = fakeAi([{ parts: [] }]);
  const r = await respond({
    ai,
    site: 'resort',
    history: [],
    message: 'hi',
    deps: fakeDeps(),
    requestsSaved: 0,
  });
  assert.match(r.reply, /WhatsApp/);
  assert.match(r.actions[0]!.url, /^https:\/\/wa\.me\//);
});

test('earlier turns are sent again unchanged', async () => {
  const history = [
    { role: 'user', parts: [{ text: 'hello' }] },
    { role: 'model', parts: [{ text: 'Hi!', thoughtSignature: 'OLD' }] },
  ];
  const { ai, requests } = fakeAi([{ parts: [{ text: 'Check-in is at 12 noon.' }] }]);
  await respond({
    ai,
    site: 'village',
    history,
    message: 'check-in time?',
    deps: fakeDeps(),
    requestsSaved: 0,
  });
  assert.deepEqual(requests[0].contents.slice(0, 2), history);
});
