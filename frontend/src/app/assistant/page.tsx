"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  RefreshCw,
  Send,
  Sparkles,
  Square,
} from "lucide-react";
import { AssistantAnswer, AssistantDoc, AssistantStatus, AssistantTurn } from "@/types";
import { fetchAssistantStatus, streamAssistantChat } from "@/lib/api";
import {
  AnswerBody,
  AnswerSkeleton,
  answerPlainText,
} from "@/components/assistant/AnswerSections";

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  answer?: AssistantAnswer | null;
  documents?: AssistantDoc[];
  error?: string | null;
  stopped?: boolean;
  done?: boolean;
}

const SUGGESTIONS = [
  "Which crops suit Wayanad, Kerala?",
  "Which rice varieties record the strongest salinity tolerance?",
  "Where are the biggest seed-bank coverage gaps?",
  "How many varieties and seed banks are catalogued?",
];

export default function AssistantPage() {
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [statusError, setStatusError] = useState(false);
  const [selectedModel, setSelectedModel] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const nextIdRef = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchAssistantStatus()
      .then((data) => {
        if (!cancelled) {
          setStatus(data);
          setSelectedModel(data.model);
        }
      })
      .catch(() => {
        if (!cancelled) setStatusError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages, streaming]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const configured = Boolean(status?.configured) && !statusError;
  const maxChars = status?.max_message_chars ?? 2000;

  const submit = useCallback(
    async (raw: string) => {
      const question = raw.trim();
      if (!question || streaming || !configured) return;

      const history: AssistantTurn[] = messages
        .filter((message) =>
          message.role === "user" ? message.content.trim() : Boolean(message.answer)
        )
        .map((message) => ({ role: message.role, content: message.content }))
        .slice(-6);

      const assistantId = nextIdRef.current + 1;
      nextIdRef.current += 2;
      setMessages((prev) => [
        ...prev,
        { id: assistantId - 1, role: "user", content: question },
        { id: assistantId, role: "assistant", content: "", documents: [] },
      ]);
      setInput("");
      setStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;
      const update = (patch: Partial<ChatMessage>) =>
        setMessages((prev) =>
          prev.map((message) =>
            message.id === assistantId ? { ...message, ...patch } : message
          )
        );

      try {
        await streamAssistantChat(
          question,
          history,
          (event) => {
            if (event.type === "meta") {
              update({ documents: event.documents });
            } else if (event.type === "answer") {
              update({ answer: event.answer, content: answerPlainText(event.answer) });
            } else if (event.type === "done") {
              update({ done: true });
            } else if (event.type === "error") {
              update({ error: event.detail });
            }
          },
          controller.signal,
          selectedModel
        );
      } catch (error) {
        if (controller.signal.aborted) {
          update({ stopped: true });
        } else {
          update({
            error:
              error instanceof Error
                ? error.message
                : "The assistant request failed before an answer arrived.",
          });
        }
      } finally {
        setStreaming(false);
        abortRef.current = null;
      }
    },
    [configured, messages, selectedModel, streaming]
  );

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit(input);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submit(input);
    }
  };

  const questionFor = (messageId: number) => {
    const index = messages.findIndex((message) => message.id === messageId);
    for (let i = index - 1; i >= 0; i -= 1) {
      if (messages[i].role === "user") return messages[i].content;
    }
    return null;
  };

  const copyAnswer = async (message: ChatMessage) => {
    if (!message.content) return;
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      window.setTimeout(
        () => setCopiedId((current) => (current === message.id ? null : current)),
        1600
      );
    } catch {
      // Clipboard access can be denied; leave the answer untouched.
    }
  };

  const activeAssistantId =
    streaming && messages.length > 0 ? messages[messages.length - 1].id : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="section-title">
          Ask <span className="gradient-text">FieldSync</span>
        </h1>
        <p className="section-subtitle">
          Ask about FieldSync varieties and regions, or general crop-growing
          questions. Catalogue facts include relevant sources; general crop guidance
          is answered without catalogue citations.
        </p>
      </div>

      {statusError ? (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4"
        >
          <AlertTriangle size={18} className="mt-0.5 flex-shrink-0 text-amber-500" />
          <div>
            <p className="text-sm font-semibold text-amber-900">
              Assistant service unreachable
            </p>
            <p className="mt-1 text-sm text-amber-800">
              The assistant API could not be reached, so the composer is disabled.
              Canned answers are never substituted.
            </p>
          </div>
        </div>
      ) : status && !status.configured ? (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4"
        >
          <AlertTriangle size={18} className="mt-0.5 flex-shrink-0 text-amber-500" />
          <div>
            <p className="text-sm font-semibold text-amber-900">
              Assistant not configured
            </p>
            <p className="mt-1 text-sm text-amber-800">
              {status.detail ||
                "Set the selected provider's API key in backend/.env and restart the API to enable the assistant."}
            </p>
            <p className="mt-1 text-xs text-amber-700">
              Retrieval, the catalogue and every other page keep working without it.
            </p>
          </div>
        </div>
      ) : status?.corpus ? (
        <div className="mb-6 flex flex-wrap items-center gap-2 text-xs text-gray-500">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 font-semibold text-primary-700">
            <Sparkles size={12} aria-hidden="true" />
            Grounded in {status.corpus.varieties.toLocaleString()} varieties,{" "}
            {status.corpus.regions.toLocaleString()} regions and{" "}
            {status.corpus.seed_banks.toLocaleString()} seed banks
          </span>
          <span className="rounded-full bg-gray-100 px-3 py-1 font-medium text-gray-600">
            {status.provider} · {status.retriever} retrieval
          </span>
          {status.models.length > 1 ? (
            <label className="inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 font-medium text-gray-600">
              <span>Response model</span>
              <select
                aria-label="Select assistant response model"
                className="max-w-[240px] bg-transparent font-semibold text-gray-800 outline-none"
                value={selectedModel}
                onChange={(event) => setSelectedModel(event.target.value)}
                disabled={streaming}
              >
                {status.models.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="rounded-full bg-gray-100 px-3 py-1 font-medium text-gray-600">
              {status.model}
            </span>
          )}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div
          className="max-h-[65vh] min-h-[320px] space-y-5 overflow-y-auto px-4 py-6 sm:px-6"
          aria-live="polite"
          aria-label="Assistant conversation"
        >
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50">
                <Sparkles size={26} className="text-primary-600" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-display text-xl font-bold text-gray-900">
                Ask the catalogue
              </h2>
              <p className="mt-2 max-w-md text-sm text-gray-500">
                Ask about FieldSync records or general crop growing. Sources appear
                only when an answer uses catalogue facts; local conditions can affect
                general advice.
              </p>
              <div className="mt-6 grid w-full max-w-xl gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    disabled={!configured}
                    onClick={() => void submit(suggestion)}
                    className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-left text-sm text-gray-700 transition-colors hover:border-primary-300 hover:bg-primary-50 hover:text-primary-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message) =>
              message.role === "user" ? (
                <div key={message.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary-600 px-4 py-2.5 text-sm text-white shadow-sm">
                    {message.content}
                  </div>
                </div>
              ) : (
                <div key={message.id} className="flex items-start gap-3">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-primary-50">
                    <Bot size={16} className="text-primary-600" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    {message.error ? (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
                      >
                        <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
                        <span>{message.error}</span>
                      </div>
                    ) : message.answer ? (
                      <div className="rounded-2xl rounded-tl-md border border-gray-200 bg-white px-4 py-4 text-sm">
                        <AnswerBody
                          answer={message.answer}
                        />
                      </div>
                    ) : message.stopped ? (
                      <div className="rounded-2xl rounded-tl-md border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-500">
                        Stopped before the answer was ready.
                      </div>
                    ) : message.id === activeAssistantId ? (
                      <div className="rounded-2xl rounded-tl-md border border-gray-200 bg-white px-4 py-4">
                        <AnswerSkeleton
                          label={
                            message.documents && message.documents.length > 0
                              ? `Checking relevant catalogue records and preparing your answer…`
                              : "Preparing your answer…"
                          }
                        />
                      </div>
                    ) : message.done ? (
                      <div className="rounded-2xl rounded-tl-md border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-500">
                        The assistant returned no answer for this question. Try
                        rephrasing it.
                      </div>
                    ) : null}

                    {message.answer && !message.error && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-400">
                        <span className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => void copyAnswer(message)}
                            aria-label="Copy answer"
                            className="inline-flex items-center gap-1 transition-colors hover:text-primary-700"
                          >
                            {copiedId === message.id ? (
                              <Check size={12} aria-hidden="true" />
                            ) : (
                              <Copy size={12} aria-hidden="true" />
                            )}
                            {copiedId === message.id ? "Copied" : "Copy"}
                          </button>
                          {!streaming && questionFor(message.id) && (
                            <button
                              type="button"
                              onClick={() => {
                                const previous = questionFor(message.id);
                                if (previous) void submit(previous);
                              }}
                              aria-label="Regenerate answer"
                              className="inline-flex items-center gap-1 transition-colors hover:text-primary-700"
                            >
                              <RefreshCw size={12} aria-hidden="true" />
                              Regenerate
                            </button>
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )
            )
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={onSubmit}
          className="border-t border-gray-200 bg-white px-4 py-4 sm:px-6"
        >
          <label htmlFor="assistant-question" className="sr-only">
            Ask a question about varieties, seed banks, regions or coverage
          </label>
          <div className="flex items-end gap-3">
            <textarea
              id="assistant-question"
              rows={2}
              maxLength={maxChars}
              value={input}
              disabled={!configured}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={
                statusError
                  ? "The assistant service is unreachable."
                  : !status
                    ? "Loading assistant status…"
                    : status.configured
                      ? "Ask about varieties, seed banks, regions or coverage…"
                      : "The assistant is not configured on this server."
              }
              className="input-field min-h-[3rem] flex-1 resize-y py-3 disabled:cursor-not-allowed disabled:bg-gray-100"
            />
            {streaming ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-300 px-4 py-3 text-sm font-semibold text-gray-700 transition-colors hover:border-red-300 hover:text-red-700"
              >
                <Square size={14} aria-hidden="true" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!configured || !input.trim()}
                className="btn-primary inline-flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send size={16} aria-hidden="true" />
                Ask
              </button>
            )}
          </div>
          <div className="mt-2 flex items-center justify-between gap-4">
            <p className="text-xs text-gray-400">
              FieldSync-specific facts are checked against catalogue records.
              General crop guidance may vary with local climate, soil and season.
            </p>
            {input.length > maxChars * 0.8 && (
              <span className="flex-shrink-0 text-xs font-medium text-gray-500">
                {input.length}/{maxChars}
              </span>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}