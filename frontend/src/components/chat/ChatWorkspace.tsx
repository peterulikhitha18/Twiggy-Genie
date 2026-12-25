"use client";

import React, { useEffect, useRef, useState } from "react";
import { Send, Sparkles } from "lucide-react";

import {
  ChatMessageBubble,
  type ChatUIMessage,
} from "@/components/chat/ChatMessageBubble";
import { Button } from "@/components/ui/button";
import type { LLMStreamEvent } from "@/lib/ai/types";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import type { DishOut, OrderPreviewOut, RestaurantOut } from "@/lib/types";

const SUGGESTED_PROMPTS = [
  "Find spicy veg dishes under ₹300 in 30 mins",
  "Show me Jain-friendly restaurants nearby",
  "What is currently in my cart?",
  "Track my latest order",
];

export function ChatWorkspace() {
  const { token, user } = useAuth();
  const { addItem, refreshCart, setExternalPreview } = useCart();

  const [messages, setMessages] = useState<ChatUIMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [lastUserPrompt, setLastUserPrompt] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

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
              return { ...curr, tools, restaurants, dishes };
            });
          } else if (evt.type === "cart_updated") {
            void refreshCart();
          } else if (evt.type === "preview_ready") {
            const previewObj = evt.preview as unknown as OrderPreviewOut;
            updateAssistant((curr) => ({ ...curr, preview: previewObj }));
            setExternalPreview(previewObj);
          } else if (evt.type === "order_placed") {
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
            />
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-[#E8DFD1] bg-white p-3 sm:p-4 rounded-b-2xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="flex items-end gap-2.5"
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
      </div>
    </div>
  );
}
