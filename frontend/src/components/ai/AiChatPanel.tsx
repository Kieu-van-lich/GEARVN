"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2, RotateCcw, Send, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import type { AiChatMessageDto, AiChatResponse, CategoryDto } from "@/lib/types";
import { AiBundlePanel } from "@/components/ai/AiBundlePanel";
import { AiFeedbackBar } from "@/components/ai/AiFeedbackBar";
import { AiRecommendationCard } from "@/components/ai/AiRecommendationCard";
import { getAiUserProfile } from "@/components/ai/user-profile";

interface AiChatPanelProps {
  categories: CategoryDto[];
  onCloseModal?: () => void;
}

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  content: string;
  response?: AiChatResponse;
}

const STARTER_PROMPTS = [
  "Mình cần chuột ôm tay dưới 700 nghìn để làm việc",
  "Bàn phím gõ êm cho văn phòng dưới 3 triệu",
  "Tai nghe cách âm để học online dưới 700k",
  "Tư vấn bộ setup 5 triệu gồm phím, chuột và tai nghe chơi FPS",
];

export function AiChatPanel({ categories, onCloseModal }: AiChatPanelProps) {
  const [entries, setEntries] = useState<ChatEntry[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Chào bạn! Hãy mô tả tự nhiên nhu cầu của bạn (ví dụ: loại thiết bị, mục đích dùng, cảm giác gõ/cầm, hoặc ngân sách). Mình sẽ ghi nhớ ngữ cảnh xuyên suốt cuộc trò chuyện.",
    },
  ]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const msgSeqRef = useRef(0);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [entries, isSending]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isSending) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const history: AiChatMessageDto[] = entries
      .filter((e) => e.id !== "welcome")
      .slice(-10)
      .map((e) => ({ role: e.role, content: e.content }));

    const userMsg: ChatEntry = {
      id: `u-${++msgSeqRef.current}`,
      role: "user",
      content: trimmed,
    };
    setEntries((prev) => [...prev, userMsg]);
    setInput("");
    setError(null);
    setIsSending(true);

    try {
      const res = await apiFetch<AiChatResponse>("/api/ai/chat", {
        method: "POST",
        skipAuth: true,
        signal: controller.signal,
        body: JSON.stringify({
          message: trimmed,
          history,
          userProfile: getAiUserProfile(),
        }),
      });
      if (controller.signal.aborted) return;

      setEntries((prev) => [
        ...prev,
        {
          id: `a-${++msgSeqRef.current}`,
          role: "assistant",
          content: res.reply,
          response: res,
        },
      ]);
    } catch (err) {
      if (controller.signal.aborted) return;
      const isAbort = err instanceof Error && err.name === "AbortError";
      if (!isAbort) {
        setError("Trợ lý AI đang khởi động hoặc tạm gián đoạn. Bạn vui lòng gửi lại sau vài giây.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsSending(false);
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleReset = () => {
    abortRef.current?.abort();
    setIsSending(false);
    setError(null);
    setEntries([
      {
        id: "welcome",
        role: "assistant",
        content:
          "Đã làm mới cuộc trò chuyện. Bạn muốn tìm thiết bị nào hoặc bộ setup trong tầm ngân sách bao nhiêu?",
      },
    ]);
  };

  return (
    <div className="flex h-full flex-col gap-3" data-testid="ai-chat-panel">
      {/* Starter suggestion chips when conversation is fresh */}
      {entries.length <= 1 && (
        <div className="flex flex-wrap gap-1.5">
          {STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void sendMessage(prompt)}
              className="rounded-full border border-[#DEDBD5] bg-white px-3 py-1.5 text-left text-xs text-[#1A1917] transition-colors hover:border-[#BB4024] hover:bg-[#FFF5EF] hover:text-[#BB4024]"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {/* Conversation feed */}
      <div
        aria-live="polite"
        className="flex-1 space-y-3 overflow-y-auto rounded-2xl border border-[#DEDBD5] bg-[#F7F6F3] p-3.5 sm:p-4"
        style={{ minHeight: "300px", maxHeight: "52vh" }}
      >
        {entries.map((entry) => (
          <div
            key={entry.id}
            className={`flex flex-col gap-2 ${entry.role === "user" ? "items-end" : "items-start"}`}
          >
            <div
              className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed sm:max-w-[82%] ${
                entry.role === "user"
                  ? "bg-[#1A1917] text-white"
                  : "border border-[#DEDBD5] bg-white text-[#1A1917]"
              }`}
            >
              {entry.role === "assistant" && (
                <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#BB4024]">
                  <Sparkles className="h-3 w-3" />
                  <span>Trợ lý GEARVN Atelier</span>
                </p>
              )}
              {(entry.response?.isFallback || entry.response?.source === "mock-rule-v1") && (
                <p className="mb-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] text-amber-900">
                  Hệ thống đang sử dụng gợi ý dự phòng dựa trên thông tin sản phẩm hiện có.
                </p>
              )}
              <p className="whitespace-pre-line">{entry.content}</p>
            </div>

            {entry.response && entry.response.recommendedProducts.length > 0 && (
              <div className="w-full space-y-2.5">
                {entry.response.recommendedProducts.map((item, idx) => (
                  <AiRecommendationCard
                    key={`${entry.id}-${item.slug}`}
                    item={item}
                    rankIndex={idx}
                    isTopPick={idx === 0}
                    recommendationId={entry.response?.recommendationId}
                    suggestedBuild={entry.response?.suggestedCustomBuild}
                    onNavigate={onCloseModal}
                  />
                ))}
                <AiFeedbackBar
                  recommendationId={entry.response.recommendationId}
                  productSlug={entry.response.recommendedProducts[0]?.slug}
                  modelVersion={entry.response.modelVersion}
                  catalogVersion={entry.response.catalogVersion}
                  rankPosition={1}
                />
              </div>
            )}

            {entry.response?.bundleResult && (
              <div className="w-full">
                <AiBundlePanel
                  categories={categories}
                  initialResult={entry.response.bundleResult}
                  onCloseModal={onCloseModal}
                />
              </div>
            )}
          </div>
        ))}

        {isSending && (
          <div className="flex items-center gap-2 text-xs text-[#69655F]">
            <Loader2 className="h-4 w-4 animate-spin text-[#BB4024]" />
            <span>Đang phân tích nhu cầu và đối chiếu kho sản phẩm…</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div
          role="alert"
          data-testid="ai-chat-error"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#B91C1C]/25 bg-[#FEF2F2] px-3.5 py-2 text-xs text-[#7F1D1D]"
        >
          <span>{error}</span>
          {entries.some((e) => e.role === "user") && (
            <button
              type="button"
              disabled={isSending}
              onClick={() => {
                const lastUser = [...entries].reverse().find((e) => e.role === "user");
                if (lastUser) void sendMessage(lastUser.content);
              }}
              className="rounded-lg bg-[#BB4024] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#9E341C] disabled:opacity-50"
            >
              Thử lại
            </button>
          )}
        </div>
      )}

      {/* Input form */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleReset}
          title="Bắt đầu lại cuộc trò chuyện"
          aria-label="Bắt đầu lại cuộc trò chuyện"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#DEDBD5] bg-white text-[#69655F] hover:border-[#1A1917] hover:text-[#1A1917]"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          data-testid="ai-chat-input"
          placeholder="Ví dụ: Chuột nhẹ chơi Valorant dưới 1 củ, hoặc đổi sang màu trắng…"
          maxLength={500}
          className="min-h-[44px] flex-1 rounded-xl border border-[#DEDBD5] bg-white px-3.5 py-2 text-sm text-[#1A1917] placeholder:text-[#69655F] focus:border-[#BB4024] focus:outline-none"
        />
        <button
          type="submit"
          data-testid="ai-chat-send-btn"
          disabled={isSending || !input.trim()}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#BB4024] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#9E341C] disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Gửi</span>
        </button>
      </form>
    </div>
  );
}
