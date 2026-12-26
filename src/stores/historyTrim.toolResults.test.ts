import { describe, expect, it } from "vitest";
import type { HistoryEntry } from "../entities/chat/types";
import { estimateHistoryChars, trimHistoryToBudgetDetailed } from "./historyTrim";

describe("tool result replay budget", () => {
  const request: HistoryEntry = { type: "human", role: "user", content: "Keep the originals" };
  const call: HistoryEntry = {
    type: "ai",
    role: "assistant",
    content: "",
    tool_calls: [{ id: "c1", name: "pdf_read", args: {} }],
  };
  const result: HistoryEntry = {
    type: "tool",
    role: "tool",
    tool_call_id: "c1",
    content: "x".repeat(60_000),
    model_content: "preview",
  };
  const reply: HistoryEntry = { type: "ai", role: "assistant", content: "Done" };
  const history = [request, call, result, reply];
  const tailChars = "{}".length + "preview".length + reply.content.length;

  it("keeps the original request when the replay fits, without rewriting the stored output", () => {
    const budget = request.content.length + tailChars;
    expect(estimateHistoryChars(history)).toBe(budget);
    const trimmed = trimHistoryToBudgetDetailed(history, budget);
    expect(trimmed.didTrim).toBe(false);
    expect(trimmed.history).toBe(history);
    expect(trimmed.trimFingerprint).toBe("");
    expect(result.content).toHaveLength(60_000);
  });

  it("counts the same replay text when retaining complete tool rounds from the end", () => {
    const trimmed = trimHistoryToBudgetDetailed(history, tailChars);
    expect(trimmed.droppedTurns).toBe(1);
    expect(trimmed.history.slice(1)).toEqual([call, result, reply]);
    expect(trimHistoryToBudgetDetailed(history, tailChars - 1).history.slice(1)).toEqual([reply]);
  });

  it("falls back to stored output for missing or empty replay text", () => {
    expect(estimateHistoryChars([{ ...result, model_content: undefined }])).toBe(60_000);
    expect(estimateHistoryChars([{ ...result, model_content: "" }])).toBe(60_000);
  });
});
