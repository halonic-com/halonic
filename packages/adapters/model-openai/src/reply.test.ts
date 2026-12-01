import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import {
  parseArguments,
  ReplyFormatError,
  readFinishReason,
  readReply,
  readUsage,
} from "./reply.ts";

/** A chat completions reply with one choice holding `message`. */
function replyWith(message: Record<string, unknown>, finishReason: string): unknown {
  return {
    choices: [
      { index: 0, message: { role: "assistant", ...message }, finish_reason: finishReason },
    ],
    usage: { prompt_tokens: 12, completion_tokens: 9, total_tokens: 21 },
  };
}

function toolCall(id: string, name: string, args: string): Record<string, unknown> {
  return { id, type: "function", function: { name, arguments: args } };
}

verifies("model-openai.replies", () => {
  it("reads the text, LM Studio's reasoning, the usage and the finish reason", () => {
    const body = replyWith({ content: "Hello.", reasoning_content: "Greet back." }, "length");
    expect(readReply(body)).toEqual({
      content: "Hello.",
      reasoning: "Greet back.",
      toolCalls: [],
      usage: { inputTokens: 12, outputTokens: 9 },
      finishReason: "length",
    });
  });

  it("reads tool calls in order with their arguments as objects", () => {
    const calls = [toolCall("call_1", "search", '{"q":"acme"}'), toolCall("call_2", "close", "")];
    const answer = readReply(replyWith({ content: null, tool_calls: calls }, "tool_calls"));
    expect(answer.content).toBe("");
    expect(answer.toolCalls).toEqual([
      { id: "call_1", name: "search", arguments: { q: "acme" } },
      { id: "call_2", name: "close", arguments: {} },
    ]);
  });

  it("reads Ollama's reasoning field and its stop reason on tool calls", () => {
    const calls = [toolCall("call_1", "search", '{"q":"acme"}')];
    const body = replyWith({ content: "", reasoning: "Look it up.", tool_calls: calls }, "stop");
    expect(readReply(body)).toMatchObject({ reasoning: "Look it up.", finishReason: "tool_calls" });
  });

  it("keeps `length` on tool calls, since their arguments may be cut off", () => {
    const calls = [toolCall("call_1", "search", '{"q":"ac')];
    const body = replyWith({ content: null, tool_calls: calls }, "length");
    expect(readReply(body).finishReason).toBe("length");
    expect(readFinishReason("content_filter", true)).toBe("other");
  });

  it("takes arguments sent as an object as they are", () => {
    const call = {
      id: "call_1",
      type: "function",
      function: { name: "search", arguments: { q: "acme" } },
    };
    const answer = readReply(replyWith({ content: null, tool_calls: [call] }, "tool_calls"));
    expect(answer.toolCalls[0]?.arguments).toEqual({ q: "acme" });
  });

  it("keeps Gemini's thought signature on the call that has one", () => {
    const signed = {
      ...toolCall("call_1", "search", '{"q":"paris"}'),
      extra_content: { google: { thought_signature: "sig-a" } },
    };
    const calls = [signed, toolCall("call_2", "search", '{"q":"london"}')];
    const answer = readReply(replyWith({ content: null, tool_calls: calls }, "tool_calls"));
    expect(answer.toolCalls).toEqual([
      { id: "call_1", name: "search", arguments: { q: "paris" }, signature: "sig-a" },
      { id: "call_2", name: "search", arguments: { q: "london" } },
    ]);
  });

  it("gives tool calls the server sent without an id ids that don't repeat across turns", () => {
    const calls = [
      { type: "function", function: { name: "search", arguments: "{}" } },
      { id: "", type: "function", function: { name: "close", arguments: "{}" } },
    ];
    const firstTurn = readReply(replyWith({ content: null, tool_calls: calls }, "tool_calls"));
    const secondTurn = readReply(replyWith({ content: null, tool_calls: calls }, "tool_calls"));
    const ids = [...firstTurn.toolCalls, ...secondTurn.toolCalls].map((call) => call.id);
    for (const id of ids) expect(id).toMatch(/^call_[0-9a-f]{32}$/);
    expect(new Set(ids).size).toBe(4);
  });

  it("passes tool arguments that aren't a JSON object on as input", () => {
    expect(parseArguments('{"q": "acme"')).toEqual({ input: '{"q": "acme"' });
    expect(parseArguments("[1,2]")).toEqual({ input: "[1,2]" });
    expect(parseArguments("  ")).toEqual({});
  });

  it("maps the vendor's finish reasons to ours", () => {
    const reasons = ["stop", "length", "tool_calls", "function_call", "content_filter", null];
    expect(reasons.map((reason) => readFinishReason(reason, false))).toEqual([
      "stop",
      "length",
      "tool_calls",
      "tool_calls",
      "other",
      "other",
    ]);
  });

  it("counts missing usage as zero and refuses a reply without a message", () => {
    expect(readReply({ choices: [{ message: { content: "Hi" } }] }).usage).toEqual({
      inputTokens: 0,
      outputTokens: 0,
    });
    expect(() => readReply({ result: "Hi" })).toThrow(ReplyFormatError);
    expect(() => readReply({ choices: [{ text: "Hi" }] })).toThrow(ReplyFormatError);
  });
});

verifies("model-openai.reply-cache-usage", () => {
  it("counts the tokens read from the prompt cache apart from the input", () => {
    const usage = {
      prompt_tokens: 9_040,
      completion_tokens: 9,
      prompt_tokens_details: { cached_tokens: 9_000 },
    };
    expect(readUsage(usage)).toEqual({ inputTokens: 40, outputTokens: 9, cacheReadTokens: 9_000 });
  });

  it("leaves the cache count out when there was none, or when it isn't a count", () => {
    const plain = { prompt_tokens: 40, completion_tokens: 9 };
    expect(readUsage(plain)).toEqual({ inputTokens: 40, outputTokens: 9 });
    expect(readUsage({ ...plain, prompt_tokens_details: { cached_tokens: 0 } })).toEqual({
      inputTokens: 40,
      outputTokens: 9,
    });
    expect(readUsage({ ...plain, prompt_tokens_details: { cached_tokens: "5" } })).toEqual({
      inputTokens: 40,
      outputTokens: 9,
    });
  });

  it("never counts more cache reads than the prompt had", () => {
    const usage = {
      prompt_tokens: 40,
      completion_tokens: 9,
      prompt_tokens_details: { cached_tokens: 500 },
    };
    expect(readUsage(usage)).toEqual({ inputTokens: 0, outputTokens: 9, cacheReadTokens: 40 });
  });
});
