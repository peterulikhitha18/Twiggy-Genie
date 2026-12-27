"use client";

import { useCallback, useEffect, useState } from "react";

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/^#+\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function pickNaturalEnglishVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;
  const english = voices.filter((v) =>
    v.lang.toLowerCase().startsWith("en")
  );
  if (english.length === 0) return null;

  const preferred = english.find((v) => {
    const name = v.name.toLowerCase();
    return (
      name.includes("natural") ||
      name.includes("google") ||
      name.includes("samantha") ||
      name.includes("aria")
    );
  });
  if (preferred) return preferred;

  return (
    english.find((v) => v.lang.toLowerCase() === "en-in") ||
    english.find((v) => v.lang.toLowerCase() === "en-gb") ||
    english.find((v) => v.lang.toLowerCase() === "en-us") ||
    english[0]
  );
}

export function useSpeechSynthesis() {
  const [isSupported, setIsSupported] = useState(true);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supported =
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof SpeechSynthesisUtterance !== "undefined";
    setIsSupported(supported);

    return () => {
      if (supported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, []);

  const stop = useCallback(() => {
    setSpeakingMessageId(null);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, []);

  const toggleSpeak = useCallback(
    (messageId: string, text: string) => {
      if (
        typeof window === "undefined" ||
        !("speechSynthesis" in window) ||
        typeof SpeechSynthesisUtterance === "undefined"
      ) {
        setIsSupported(false);
        setError("Voice playback is not supported in this browser.");
        return;
      }

      if (speakingMessageId === messageId) {
        stop();
        return;
      }

      setError(null);
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }

      const spoken = cleanTextForSpeech(text);
      if (!spoken) return;

      const utterance = new SpeechSynthesisUtterance(spoken);
      utterance.lang = "en-IN";
      utterance.rate = 1.0;

      const voices = window.speechSynthesis.getVoices?.() || [];
      const voice = pickNaturalEnglishVoice(voices);
      if (voice) {
        utterance.voice = voice;
      }

      utterance.onstart = () => setSpeakingMessageId(messageId);
      utterance.onend = () =>
        setSpeakingMessageId((curr) => (curr === messageId ? null : curr));
      utterance.onerror = () =>
        setSpeakingMessageId((curr) => (curr === messageId ? null : curr));

      setSpeakingMessageId(messageId);
      window.speechSynthesis.speak(utterance);
    },
    [speakingMessageId, stop]
  );

  const clearError = useCallback(() => setError(null), []);

  return {
    isSupported,
    speakingMessageId,
    error,
    toggleSpeak,
    stop,
    clearError,
  };
}
