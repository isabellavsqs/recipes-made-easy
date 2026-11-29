"use client";

import { useEffect, useRef, useState } from "react";
import { parseCommand, PHRASES, spokenStep, type Command, type Phrase } from "@/lib/hands-free-core";

// The parts of the browser's SpeechRecognition (Web Speech API) we use.
// TypeScript doesn't ship types for it, and Chrome and Safari still name it
// webkitSpeechRecognition.
type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  abort(): void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: { resultIndex: number; results: ArrayLike<RecognitionResult> }) => void) | null;
};

function recognitionConstructor(): (new () => Recognition) | null {
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as (new () => Recognition) | null;
}

type Voice = "off" | "paused" | "listening" | "unsupported" | "denied" | "error";

const VOICE_STATUS: Record<Voice, string> = {
  off: "Voice commands are off.",
  paused: "The microphone is off while the step is read aloud.",
  listening: 'Listening. Say "next", "back", "repeat" or "stop".',
  unsupported: "This browser can't listen for voice commands (try Chrome, Edge or Safari). The buttons still work.",
  denied: "Microphone access was denied, so voice commands are off. The buttons still work.",
  error: "Voice commands stopped working. The buttons still work.",
};

type Speakable = { step: number } | { phrase: Phrase };

// "Hands-free mode" on the recipe page (TEAM-PLAN.md feature 4). Shows one
// large step at a time and reads it aloud with audio from our server
// (OpenAI, /api/step-audio). The browser listens for "next", "back",
// "repeat" and "stop". The microphone is off while the app speaks, so it
// never reacts to the word "next" in its own reading.
export function HandsFree({ recipeId, title, steps }: { recipeId: number; title: string; steps: string[] }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [voice, setVoice] = useState<Voice>("off");
  const [lastRead, setLastRead] = useState("");
  const [usingBrowserVoice, setUsingBrowserVoice] = useState(false);

  // Event handlers from the microphone and the audio player outlive renders,
  // so they read the current state from refs.
  const openRef = useRef(false);
  const indexRef = useRef(0);
  const speakingRef = useRef(false);
  const wantMicRef = useRef(false);
  const recognitionRef = useRef<Recognition | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrls = useRef(new Map<string, string>());
  const speechToken = useRef(0);
  const cancelSpeech = useRef<(() => void) | null>(null);
  const handleRef = useRef<(command: Command) => void>(() => {});

  function stopListening() {
    recognitionRef.current?.abort();
  }

  function startListening() {
    if (!openRef.current || !wantMicRef.current || speakingRef.current) return;

    let recognition = recognitionRef.current;
    if (!recognition) {
      const Ctor = recognitionConstructor();
      if (!Ctor) {
        wantMicRef.current = false;
        setVoice("unsupported");
        return;
      }
      recognition = new Ctor();
      recognition.lang = "en-US";
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.onstart = () => setVoice("listening");
      recognition.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const command = result.isFinal ? parseCommand(result[0].transcript) : null;
          if (command) handleRef.current(command);
        }
      };
      recognition.onerror = (event) => {
        if (event.error === "no-speech" || event.error === "aborted") return;
        wantMicRef.current = false;
        setVoice(event.error === "not-allowed" || event.error === "service-not-allowed" ? "denied" : "error");
      };
      // Browsers stop listening after a silence; start again unless the app
      // is speaking (it restarts after) or hands-free mode was closed.
      recognition.onend = () => {
        if (openRef.current && wantMicRef.current && !speakingRef.current) startListening();
      };
      recognitionRef.current = recognition;
    }

    try {
      recognition.start();
    } catch {
      // Already listening.
    }
  }

  // The browser's built-in voice: used when our server can't give us audio.
  function browserSpeak(text: string) {
    return new Promise<void>((resolve) => {
      if (!("speechSynthesis" in window)) return resolve();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      cancelSpeech.current = () => {
        window.speechSynthesis.cancel();
        resolve();
      };
      window.speechSynthesis.speak(utterance);
    });
  }

  async function audioUrl(what: Speakable) {
    const query = "step" in what ? `recipe=${recipeId}&step=${what.step}` : `say=${what.phrase}`;
    const saved = audioUrls.current.get(query);
    if (saved) return saved;
    const response = await fetch(`/api/step-audio?${query}`);
    if (!response.ok) throw new Error(`Audio failed: ${response.status}`);
    const url = URL.createObjectURL(await response.blob());
    audioUrls.current.set(query, url);
    return url;
  }

  function playAudio(url: string) {
    const audio = (audioRef.current ??= new Audio());
    return new Promise<void>((resolve, reject) => {
      cancelSpeech.current = () => {
        audio.pause();
        resolve();
      };
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error("Audio couldn't play"));
      audio.src = url;
      audio.play().catch(reject);
    });
  }

  function silence() {
    speechToken.current++;
    cancelSpeech.current?.();
    cancelSpeech.current = null;
  }

  async function speak(what: Speakable) {
    silence();
    const token = speechToken.current;
    const text = "step" in what ? spokenStep(steps, what.step) : PHRASES[what.phrase];

    speakingRef.current = true;
    setSpeaking(true);
    stopListening();
    if (wantMicRef.current) setVoice("paused");
    setLastRead(text);

    try {
      await playAudio(await audioUrl(what));
    } catch {
      if (token !== speechToken.current) return;
      setUsingBrowserVoice(true);
      await browserSpeak(text);
    }

    // A newer step started while this one was playing: it takes over.
    if (token !== speechToken.current) return;
    speakingRef.current = false;
    setSpeaking(false);
    startListening();
  }

  function goTo(step: number) {
    indexRef.current = step;
    setIndex(step);
    void speak({ step });
  }

  function close() {
    openRef.current = false;
    wantMicRef.current = false;
    speakingRef.current = false;
    silence();
    stopListening();
    setOpen(false);
    setSpeaking(false);
    setVoice("off");
  }

  function handle(command: Command) {
    const current = indexRef.current;
    if (command === "next") {
      if (current < steps.length - 1) goTo(current + 1);
      else void speak({ phrase: "last" });
    } else if (command === "back") {
      if (current > 0) goTo(current - 1);
      else void speak({ phrase: "first" });
    } else if (command === "repeat") {
      void speak({ step: current });
    } else {
      close();
    }
  }
  handleRef.current = handle;

  function start() {
    openRef.current = true;
    wantMicRef.current = true;
    setOpen(true);
    setVoice("off");
    setUsingBrowserVoice(false);
    goTo(0);
  }

  function toggleMic() {
    if (wantMicRef.current) {
      wantMicRef.current = false;
      stopListening();
      setVoice("off");
    } else {
      wantMicRef.current = true;
      if (speakingRef.current) setVoice("paused");
      else startListening();
    }
  }

  // Escape closes hands-free mode, like the Stop button.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && handleRef.current("stop");
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Leaving the page stops everything and frees the saved audio.
  useEffect(() => {
    const urls = audioUrls.current;
    return () => {
      openRef.current = false;
      wantMicRef.current = false;
      cancelSpeech.current?.();
      recognitionRef.current?.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  if (steps.length === 0) return null;

  const isLast = index === steps.length - 1;
  const button =
    "min-h-14 flex-1 rounded-full border border-line px-4 text-lg font-medium transition hover:border-primary disabled:opacity-40";

  return (
    <>
      <button
        type="button"
        onClick={start}
        className="rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-white transition hover:opacity-90"
      >
        Hands-free mode
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Hands-free mode"
          data-last-read={lastRead}
          className="fixed inset-0 z-50 flex flex-col bg-white"
        >
          <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6 sm:py-10">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm text-muted">{title}</p>
                <p className="font-serif text-xl">
                  Step {index + 1} of {steps.length}
                  {isLast && <span className="text-muted"> · last step</span>}
                </p>
              </div>
              <p className="text-sm text-muted" aria-live="polite">
                {speaking ? "Reading aloud…" : ""}
              </p>
            </div>

            <p className="flex-1 overflow-y-auto text-2xl leading-relaxed sm:text-4xl sm:leading-snug">
              {steps[index]}
            </p>

            <div className="flex flex-col gap-2 text-sm">
              <p className="text-muted">
                Voice commands use your browser&apos;s speech recognition. We never save your voice, but
                some browsers (such as Chrome) send it to their own servers to understand it. Steps are
                read aloud with a voice from OpenAI.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <p role="status" className={voice === "listening" ? "font-medium text-primary" : ""}>
                  {VOICE_STATUS[voice]}
                </p>
                {(voice === "off" || voice === "paused" || voice === "listening") && (
                  <button type="button" onClick={toggleMic} className="underline">
                    {voice === "off" ? "Turn on voice commands" : "Turn off voice commands"}
                  </button>
                )}
              </div>
              {usingBrowserVoice && (
                <p className="text-muted">Using your browser&apos;s voice, because ours couldn&apos;t load.</p>
              )}
            </div>

            <div className="flex gap-2">
              <button type="button" className={button} onClick={() => handle("back")} disabled={index === 0}>
                Back
              </button>
              <button type="button" className={button} onClick={() => handle("repeat")}>
                Repeat
              </button>
              <button type="button" className={`${button} border-primary`} onClick={() => handle("next")}>
                Next
              </button>
              <button type="button" className={button} onClick={() => handle("stop")}>
                Stop
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
