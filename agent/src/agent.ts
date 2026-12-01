/**
 * One guest message → one reply, with Gemini choosing and calling tools.
 *
 * The loop: send the chat to Gemini; if it asks for tools, run them and send
 * the results back; repeat until it answers in text (at most MAX_ROUNDS
 * rounds, then it must answer with what it has).
 *
 * The model's turns are kept exactly as returned (its whole `content`, parts
 * and all), because Gemini 3+ models attach `thoughtSignature`s that must come
 * back unchanged in the next request.
 */
import {
  FunctionCallingConfigMode,
  ThinkingLevel,
  type Content,
  type GenerateContentResponse,
  type GoogleGenAI,
  type Part,
} from '@google/genai';
import { systemInstruction } from './prompt.ts';
import {
  functionDeclarations,
  runTool,
  type Action,
  type Deps,
  type TurnState,
} from './tools/index.ts';
import type { SiteKey } from './knowledge.ts';

export const MAX_ROUNDS = 4;

export interface AgentConfig {
  model: string;
  thinkingLevel: ThinkingLevel;
  maxOutputTokens: number;
}

export const DEFAULT_CONFIG: AgentConfig = {
  model: 'gemini-3.8-flash',
  thinkingLevel: ThinkingLevel.LOW,
  maxOutputTokens: 2048,
};

export interface Usage {
  calls: number;
  promptTokens: number;
  cachedTokens: number;
  outputTokens: number;
  thoughtTokens: number;
}

export interface AgentResult {
  reply: string;
  actions: Action[];
  /** The whole chat, this turn included, for the next message. */
  history: Content[];
  toolsUsed: string[];
  usage: Usage;
  requestsSaved: number;
}

const FALLBACK =
  "Sorry, I couldn't answer that just now. Please message the team on WhatsApp and they'll help you.";

function addUsage(u: Usage, res: GenerateContentResponse): void {
  const m = res.usageMetadata;
  u.calls += 1;
  u.promptTokens += m?.promptTokenCount ?? 0;
  u.cachedTokens += m?.cachedContentTokenCount ?? 0;
  u.outputTokens += m?.candidatesTokenCount ?? 0;
  u.thoughtTokens += m?.thoughtsTokenCount ?? 0;
}

export async function respond(opts: {
  ai: GoogleGenAI;
  site: SiteKey;
  history: Content[];
  message: string;
  deps: Deps;
  requestsSaved: number;
  config?: Partial<AgentConfig>;
}): Promise<AgentResult> {
  const config = { ...DEFAULT_CONFIG, ...opts.config };
  const turn: TurnState = { site: opts.site, actions: [], requestsSaved: opts.requestsSaved };
  const usage: Usage = {
    calls: 0,
    promptTokens: 0,
    cachedTokens: 0,
    outputTokens: 0,
    thoughtTokens: 0,
  };
  const toolsUsed: string[] = [];
  const contents: Content[] = [...opts.history, { role: 'user', parts: [{ text: opts.message }] }];
  // The saved food menu, if the connection has one; a failed read falls back to the built-in menu.
  const menu = opts.deps.loadMenu ? await opts.deps.loadMenu(opts.site).catch(() => null) : null;
  const instruction = systemInstruction(opts.site, opts.deps.now(), menu);
  let reply = '';

  for (let round = 0; round < MAX_ROUNDS && !reply; round++) {
    const last = round === MAX_ROUNDS - 1;
    const res = await opts.ai.models.generateContent({
      model: config.model,
      contents,
      config: {
        systemInstruction: instruction,
        tools: [{ functionDeclarations }],
        // The last round may not call tools: it must answer with what it has.
        toolConfig: {
          functionCallingConfig: {
            mode: last ? FunctionCallingConfigMode.NONE : FunctionCallingConfigMode.AUTO,
          },
        },
        thinkingConfig: { thinkingLevel: config.thinkingLevel },
        maxOutputTokens: config.maxOutputTokens,
      },
    });
    addUsage(usage, res);

    const content = res.candidates?.[0]?.content;
    if (!content?.parts?.length) break; // blocked or empty: fall back below
    contents.push({ role: 'model', parts: content.parts });

    const calls = res.functionCalls ?? [];
    if (!calls.length) {
      reply = (res.text ?? '').trim();
      break;
    }
    const results = await Promise.all(
      calls.map((c) => {
        toolsUsed.push(c.name ?? '?');
        return runTool(c.name, c.args, opts.deps, turn);
      }),
    );
    const responses: Part[] = calls.map((c, i) => ({
      functionResponse: {
        ...(c.id ? { id: c.id } : {}),
        name: c.name,
        response: { output: results[i] },
      },
    }));
    contents.push({ role: 'user', parts: responses });
  }

  if (!reply) {
    reply = FALLBACK;
    // Make sure the guest has a way to reach a person.
    await runTool('hand_to_team', { summary: '' }, opts.deps, turn);
  }
  return {
    reply,
    actions: turn.actions,
    history: contents,
    toolsUsed,
    usage,
    requestsSaved: turn.requestsSaved,
  };
}
