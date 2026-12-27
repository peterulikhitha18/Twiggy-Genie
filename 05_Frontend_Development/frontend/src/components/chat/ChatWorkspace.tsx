"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Send, Sparkles, Square, X } from "lucide-react";

import {
  ChatMessageBubble,
  type ChatUIMessage,
} from "@/components/chat/ChatMessageBubble";
import { Button } from "@/components/ui/button";
import type { LLMStreamEvent } from "@/lib/ai/types";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import { useSpeechSynthesis } from "@/lib/use-speech-synthesis";
import { useVoiceInput } from "@/lib/use-voice-input";
import type {
  DishOut,
  OrderOut,
  OrderPreviewOut,
  RestaurantOut,
} from "@/lib/types";

const SUGGESTED_PROMPTS = [
  "Find spicy veg dishes under ₹300 in 30 mins",
  "Show me Jain-friendly restaurants nearby",
  "What is currently in my cart?",
  "Track my latest order",
];

const SMART_PROMPT_CHIPS = [
  { label: "Veg restaurants", prompt: "Show vegetarian restaurants in my city" },
  { label: "Jain food", prompt: "Find Jain-friendly dishes near me" },
  { label: "Budget under ₹250", prompt: "Find budget-friendly meals under ₹250" },
  { label: "Discover restaurants", prompt: "Discover top-rated open restaurants near me" },
  { label: "Track my order", prompt: "Track my latest order" },
];

export function ChatWorkspace() {
  const { token, user } = useAuth();
  const { addItem, refreshCart, setExternalPreview } = useCart();

  const [messages, setMessages] = useState<ChatUIMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [lastUserPrompt, setLastUserPrompt] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const handleVoiceTranscript = useCallback((spokenText: string) => {
    setInput((prev) => {
      const base = prev.trim();
      return base ? `${base} ${spokenText}` : spokenText;
    });
  }, []);

  const {
    isSupported: isVoiceSupported,
    isListening,
    interimTranscript,
    error: voiceError,
    startListening,
    stopListening,
    clearError: clearVoiceError,
  } = useVoiceInput({ onFinalTranscript: handleVoiceTranscript });

  const {
    isSupported: isSpeechSupported,
    speakingMessageId,
    error: speechError,
    toggleSpeak,
    clearError: clearSpeechError,
  } = useSpeechSynthesis();

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || !token || isStreaming) return;

    setLastUserPrompt(trimmed);
    setInput("");
    setIsStreaming(true);

    const userMsg: ChatUIMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    const assistantId = `assistant-${Date.now()}`;
    const assistantPlaceholder: ChatUIMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      isStreaming: true,
      tools: [],
    };

    const historyPayload = [...messages, userMsg].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);

    const updateAssistant = (
      updater: (curr: ChatUIMessage) => ChatUIMessage
    ) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? updater(m) : m))
      );
    };

    try {
      const resp = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ messages: historyPayload }),
      });

      if (!resp.ok || !resp.body) {
        let errMsg = `Chat request failed (${resp.status})`;
        try {
          const errJson = (await resp.json()) as { detail?: string };
          if (errJson.detail) errMsg = errJson.detail;
        } catch {
          // ignore
        }
        updateAssistant((curr) => ({
          ...curr,
          isStreaming: false,
          error: errMsg,
        }));
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() || "";

        for (const chunk of chunks) {
          const line = chunk
            .split("\n")
            .find((l) => l.startsWith("data: "));
          if (!line) continue;

          let evt: LLMStreamEvent;
          try {
            evt = JSON.parse(line.slice(6)) as LLMStreamEvent;
          } catch {
            continue;
          }

          if (evt.type === "token") {
            updateAssistant((curr) => ({
              ...curr,
              content: curr.content + evt.text,
            }));
          } else if (evt.type === "tool_start") {
            const toolId = `${evt.tool}-${Date.now()}-${Math.random()}`;
            updateAssistant((curr) => ({
              ...curr,
              tools: [
                ...(curr.tools || []),
                { id: toolId, tool: evt.tool, status: "running" },
              ],
            }));
          } else if (evt.type === "tool_result") {
            updateAssistant((curr) => {
              const tools = [...(curr.tools || [])];
              const idx = tools.findLastIndex(
                (t) => t.tool === evt.tool && t.status === "running"
              );
              if (idx >= 0) {
                tools[idx] = {
                  ...tools[idx],
                  status: evt.status,
                  summary: evt.summary,
                };
              }
              let restaurants = curr.restaurants;
              let dishes = curr.dishes;
              let trackedOrder = curr.trackedOrder;
              if (
                evt.tool === "search_restaurants" &&
                evt.data &&
                Array.isArray(evt.data.restaurants)
              ) {
                restaurants = evt.data.restaurants as RestaurantOut[];
              }
              if (
                evt.tool === "get_menu" &&
                evt.data &&
                Array.isArray(evt.data.dishes)
              ) {
                dishes = evt.data.dishes as DishOut[];
              }
              if (
                (evt.tool === "track_order" || evt.tool === "place_order") &&
                evt.data &&
                typeof evt.data.order_id === "string" &&
                typeof evt.data.status === "string"
              ) {
                trackedOrder = evt.data as unknown as OrderOut;
              }
              return { ...curr, tools, restaurants, dishes, trackedOrder };
            });
          } else if (evt.type === "cart_updated") {
            void refreshCart();
          } else if (evt.type === "preview_ready") {
            const previewObj = evt.preview as unknown as OrderPreviewOut;
            updateAssistant((curr) => ({ ...curr, preview: previewObj }));
            setExternalPreview(previewObj);
          } else if (evt.type === "order_placed") {
            if (
              evt.order &&
              typeof evt.order === "object" &&
              typeof (evt.order as Record<string, unknown>).order_id === "string"
            ) {
              updateAssistant((curr) => ({
                ...curr,
                trackedOrder: evt.order as unknown as OrderOut,
              }));
            }
            void refreshCart();
          } else if (evt.type === "confirmation_required") {
            updateAssistant((curr) => ({
              ...curr,
              content:
                curr.content ||
                evt.message ||
                "Please review and confirm your order explicitly in the confirmation modal.",
            }));
          } else if (evt.type === "error") {
            updateAssistant((curr) => ({
              ...curr,
              isStreaming: false,
              error: evt.message,
            }));
          } else if (evt.type === "done") {
            updateAssistant((curr) => ({ ...curr, isStreaming: false }));
          }
        }
      }

      updateAssistant((curr) => ({ ...curr, isStreaming: false }));
    } catch {
      updateAssistant((curr) => ({
        ...curr,
        isStreaming: false,
        error: "Network error while streaming response from Genie.",
      }));
    } finally {
      setIsStreaming(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  return (
    <div className="flex flex-1 flex-col rounded-2xl border border-[#E8DFD1] bg-white shadow-[0_1px_3px_rgba(31,41,55,0.06)] h-[calc(100vh-8.5rem)] min-h-[520px]">
      <div className="flex items-center justify-between gap-2 border-b border-[#E8DFD1] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#F97316]">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h1 className="font-heading text-base font-semibold text-[#1F2937]">
              Genie AI Food Concierge
            </h1>
            <p className="text-xs text-[#57534E]">
              {user
                ? `${user.city} · ${user.diet} profile active`
                : "MCP-powered ordering"}
            </p>
          </div>
        </div>
      </div>

      <div
        aria-live="polite"
        className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#FBF8F3]/60"
      >
        {messages.length === 0 ? (
          <div className="mx-auto max-w-lg py-10 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF7ED] text-[#F97316]">
              <Sparkles className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="font-heading text-lg font-semibold text-[#1F2937]">
                What are you craving today?
              </h2>
              <p className="text-sm text-[#57534E]">
                Ask Genie for dishes in {user?.city || "your city"}. Every
                search, menu check, and cart action respects your diet and
                allergen guardrails.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className="rounded-full border border-[#E8DFD1] bg-white px-3.5 py-2 text-xs font-medium text-[#57534E] hover:border-[#F97316] hover:bg-[#FFF7ED] hover:text-[#EA580C] transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <ChatMessageBubble
              key={msg.id}
              message={msg}
              onAddToCart={(restId, dish) =>
                void addItem(restId, dish.id, 1, dish.name)
              }
              onReviewPreview={(p) => setExternalPreview(p)}
              onRetry={
                msg.error && lastUserPrompt
                  ? () => void sendMessage(lastUserPrompt)
                  : undefined
              }
              isSpeaking={speakingMessageId === msg.id}
              isSpeechSupported={isSpeechSupported}
              onToggleSpeak={toggleSpeak}
            />
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-[#E8DFD1] bg-white p-3 sm:p-4 rounded-b-2xl space-y-2.5">
        {isListening && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-2 rounded-xl border border-[#FED7AA] bg-[#FFF7ED] px-3 py-2 text-xs text-[#9A3412]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F97316] opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#EA580C]" />
              </span>
              <span className="font-medium shrink-0">Listening…</span>
              {interimTranscript && (
                <span className="truncate text-[#57534E] italic">
                  “{interimTranscript}”
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={stopListening}
              className="font-semibold text-[#EA580C] hover:underline shrink-0 cursor-pointer"
            >
              Stop
            </button>
          </div>
        )}

        {voiceError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-xl border border-[#FED7AA] bg-[#FFF7ED] px-3 py-2 text-xs text-[#9A3412]"
          >
            <span>{voiceError}</span>
            <button
              type="button"
              onClick={clearVoiceError}
              aria-label="Dismiss voice error"
              className="rounded p-0.5 text-[#9A3412] hover:bg-[#FED7AA]/40 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {speechError && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-xl border border-[#FED7AA] bg-[#FFF7ED] px-3 py-2 text-xs text-[#9A3412]"
          >
            <span>{speechError}</span>
            <button
              type="button"
              onClick={clearSpeechError}
              aria-label="Dismiss speech playback notice"
              className="rounded p-0.5 text-[#9A3412] hover:bg-[#FED7AA]/40 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {!isVoiceSupported && !voiceError && (
          <p className="text-[11px] text-[#78716C] px-1">
            Voice input is unavailable in this browser. You can type your order below.
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (isListening) stopListening();
            void sendMessage(input);
          }}
          className="flex items-end gap-2"
        >
          <textarea
            aria-label="Ask Twiggy Genie"
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isStreaming}
            placeholder="Ask Genie for veg/Jain dishes, budget meals, or order status..."
            className="flex-1 resize-none rounded-xl border border-[#E8DFD1] bg-[#FBF8F3] px-3.5 py-2.5 text-sm text-[#1F2937] placeholder:text-[#78716C] focus:border-[#F97316] focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/25 disabled:opacity-60"
          />
          <button
            type="button"
            onClick={isListening ? stopListening : startListening}
            disabled={isStreaming}
            aria-label={isListening ? "Stop recording" : "Start voice input"}
            aria-pressed={isListening}
            title={
              !isVoiceSupported
                ? "Voice input is not supported in this browser"
                : isListening
                  ? "Stop recording"
                  : "Speak your order"
            }
            className={`flex h-10.5 w-10.5 shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer disabled:opacity-50 ${
              isListening
                ? "border-[#F97316] bg-[#FFF7ED] text-[#EA580C] ring-2 ring-orange-500/30"
                : "border-[#E8DFD1] bg-[#FBF8F3] text-[#57534E] hover:border-[#F97316] hover:bg-[#FFF7ED] hover:text-[#EA580C]"
            }`}
          >
            {isListening ? (
              <Square className="h-4 w-4 fill-current" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>
          <Button
            type="submit"
            variant="primary"
            disabled={isStreaming || !input.trim()}
            aria-label="Send message"
            className="h-10.5 px-4 shrink-0"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        </form>

        <div
          aria-label="Smart suggested prompts"
          className="flex flex-wrap items-center gap-1.5 pt-0.5"
        >
          {SMART_PROMPT_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              disabled={isStreaming || isListening}
              onClick={() => void sendMessage(chip.prompt)}
              className="rounded-full border border-[#E8DFD1] bg-[#FBF8F3] px-3 py-1 text-xs font-medium text-[#57534E] hover:border-[#F97316] hover:bg-[#FFF7ED] hover:text-[#EA580C] transition-colors cursor-pointer disabled:opacity-50"
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
