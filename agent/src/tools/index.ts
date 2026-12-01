/** The assistant's tools: their declarations for Gemini, and the code that runs each one. */
import type { FunctionDeclaration } from '@google/genai';
import { checkAvailability, checkAvailabilityDeclaration } from './availability.ts';
import { createBookingRequest, createBookingRequestDeclaration } from './booking.ts';
import { handToTeam, handToTeamDeclaration } from './handoff.ts';
import type { Deps, ToolResult, TurnState } from './types.ts';

export type { Action, BookingRequestDoc, Deps, ToolResult, TurnState } from './types.ts';

type Handler = (args: Record<string, unknown>, deps: Deps, turn: TurnState) => Promise<ToolResult>;

const TOOLS: { declaration: FunctionDeclaration; run: Handler }[] = [
  { declaration: checkAvailabilityDeclaration, run: checkAvailability },
  { declaration: createBookingRequestDeclaration, run: createBookingRequest },
  { declaration: handToTeamDeclaration, run: handToTeam },
];

export const functionDeclarations: FunctionDeclaration[] = TOOLS.map((t) => t.declaration);

/** Runs the tool the model asked for. Never throws: a failure becomes an error the model can read. */
export async function runTool(
  name: string | undefined,
  args: Record<string, unknown> | undefined,
  deps: Deps,
  turn: TurnState,
): Promise<ToolResult> {
  const tool = TOOLS.find((t) => t.declaration.name === name);
  if (!tool) return { error: `There is no tool called "${name}".` };
  try {
    return await tool.run(args ?? {}, deps, turn);
  } catch (e) {
    console.error(`[tool ${name}]`, e);
    return {
      error: 'That did not work just now. Apologise and offer to hand the guest to the team.',
    };
  }
}
