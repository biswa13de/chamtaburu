/**
 * hand_to_team: for anything the assistant can't or shouldn't answer
 * (special requests, discounts, complaints, changes to a booking, questions
 * the knowledge pack doesn't cover). It gives the guest a "Continue on
 * WhatsApp" button with a short summary already typed, so they don't have
 * to repeat themselves, and a "Call us" button: WhatsApp messages can wait
 * unseen, a call reaches reception at once.
 */
import { knowledgeFor, type SiteKey } from '../knowledge.ts';
import type { Action, Deps, ToolResult, TurnState } from './types.ts';

/** "Call +91 98765 43210", to the number the website's call buttons use; null if none. */
export function callAction(site: SiteKey): Action | null {
  const phone = knowledgeFor(site).site.phone;
  const digits = phone.replace(/[^\d+]/g, '');
  return /^\+\d{10,13}$/.test(digits)
    ? { type: 'call', label: `Call ${phone}`, url: `tel:${digits}` }
    : null;
}

export const handToTeamDeclaration = {
  name: 'hand_to_team',
  description:
    'Gives the guest two buttons to reach the team: call reception, or continue on WhatsApp with a summary of what they need already typed. ' +
    'Use it when you cannot answer from what you know, for special requests, discounts, complaints, changes or cancellations of a booking, ' +
    'groups or events, or when the guest asks for a person.',
  parametersJsonSchema: {
    type: 'object',
    properties: {
      summary: {
        type: 'string',
        description:
          'What the guest needs, in one or two sentences, written as the guest ("I\'d like…"), with dates and guests if known.',
      },
    },
    required: ['summary'],
    additionalProperties: false,
  },
} as const;

export async function handToTeam(
  args: Record<string, unknown>,
  _deps: Deps,
  turn: TurnState,
): Promise<ToolResult> {
  const k = knowledgeFor(turn.site);
  const summary =
    typeof args.summary === 'string' ? args.summary.trim().replace(/\s+/g, ' ').slice(0, 600) : '';
  const text = `Hello ${k.site.name}, I was chatting on your website.${summary ? ` ${summary}` : ''}`;
  // Call first: a call reaches reception at once, a WhatsApp message can wait unseen.
  const call = callAction(turn.site);
  if (call && !turn.actions.some((a) => a.type === 'call')) turn.actions.push(call);
  if (!turn.actions.some((a) => a.type === 'whatsapp')) {
    turn.actions.push({
      type: 'whatsapp',
      label: 'Continue on WhatsApp',
      url: `https://wa.me/${k.site.whatsapp}?text=${encodeURIComponent(text)}`,
    });
  }
  return {
    shown: true,
    note: call
      ? 'The guest now sees a "Call" button (reception) and a "Continue on WhatsApp" button. Suggest calling for anything quick or urgent, during reception hours if you know them.'
      : 'The guest now sees a "Continue on WhatsApp" button. Tell them the team replies there, and roughly when if you know the hours.',
  };
}
