// Hands-free mode (TEAM-PLAN.md feature 4): how a recipe's instructions are
// split into steps, what is read aloud for each one, and which voice
// commands we understand. Pure functions, used by the browser (the step
// screen), the server (the text sent to OpenAI) and the tests.

// Fixed sentences the app can say besides the steps. The server only ever
// turns a step or one of these into speech, never text sent by the browser,
// so nobody can use our OpenAI key to read out anything they like.
export const PHRASES = {
  last: "This is the last step.",
  first: "This is the first step.",
} as const;
export type Phrase = keyof typeof PHRASES;

export const isPhrase = (value: string): value is Phrase => Object.hasOwn(PHRASES, value);

// Each non-empty line of the instructions is one step. A leading "1." or
// "2)" is dropped: the screen and the voice say "Step 2 of 6" instead.
export function splitSteps(instructions: string): string[] {
  return instructions
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^\d+\s*[.)]\s*/, "").trim())
    .filter(Boolean);
}

// What is read aloud for a step (index starts at 0).
export function spokenStep(steps: string[], index: number): string {
  return `Step ${index + 1}. ${steps[index]}`;
}

export type Command = "next" | "back" | "repeat" | "stop";

// The words people naturally say for each command.
const WORDS: [RegExp, Command][] = [
  [/\b(next|forward|continue)\b/, "next"],
  [/\b(back|previous|go back)\b/, "back"],
  [/\b(repeat|again|say that again)\b/, "repeat"],
  [/\b(stop|exit|quit|close)\b/, "stop"],
];

// Turns what the microphone heard into a command, or null if it heard
// something else ("the onions are brown"). When several command words are
// heard at once ("next... no, back"), the last one wins, since that's the
// one the user meant.
export function parseCommand(transcript: string): Command | null {
  const text = transcript.toLowerCase();
  let found: { command: Command; at: number } | null = null;
  for (const [pattern, command] of WORDS) {
    for (const match of text.matchAll(new RegExp(pattern, "g"))) {
      if (!found || match.index > found.at) found = { command, at: match.index };
    }
  }
  return found?.command ?? null;
}
