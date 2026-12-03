/**
 * Preset speaking tones and the body-prefix helper.
 *
 * A tone other than Neutral prefixes a Say message with `[ToneName]`, so
 * it reads the same in any Matrix client.
 */

export const CHAT_TONES = [
  { name: 'Neutral' },
  { name: 'Whispered' },
  { name: 'Shouted' },
  { name: 'Angry' },
  { name: 'Afraid' },
  { name: 'Sad' },
  { name: 'Amused' },
  { name: 'Sarcastic' },
];

/**
 * Prefix a chat body with the chosen tone. Neutral and null are no-ops.
 * The body is otherwise unchanged - the consumer (chat-send, log
 * renderer) is responsible for HTML-escaping.
 *
 * @param {{ name: string } | null | undefined} tone
 * @param {string} body
 * @returns {string}
 */
export function formatToneBody(tone, body) {
  if (!tone || tone.name === 'Neutral') return body;
  return `[${tone.name}] ${body}`;
}
