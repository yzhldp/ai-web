import { describe, expect, it } from "vitest";
import { readSSE } from "@/lib/sse";

function streamResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    }),
    { headers: { "Content-Type": "text/event-stream" } }
  );
}

describe("readSSE", () => {
  it("parses multiple frames even when split across chunks", async () => {
    const events: unknown[] = [];
    await readSSE(
      streamResponse([
        'data: {"type":"a"}\n\ndata: {"ty',
        'pe":"b"}\n\ndata: {"type":"c"}\n\n',
      ]),
      (event) => events.push(event)
    );

    expect(events).toEqual([{ type: "a" }, { type: "b" }, { type: "c" }]);
  });

  it("dispatches a trailing frame without a blank line", async () => {
    const events: unknown[] = [];
    await readSSE(streamResponse(['data: {"type":"last"}']), (event) => events.push(event));
    expect(events).toEqual([{ type: "last" }]);
  });

  it("ignores comment frames such as heartbeat pings", async () => {
    const events: unknown[] = [];
    await readSSE(streamResponse([": ping\n\ndata: {\"type\":\"x\"}\n\n"]), (event) =>
      events.push(event)
    );
    expect(events).toEqual([{ type: "x" }]);
  });

  it("throws when the response has no body", async () => {
    await expect(readSSE(new Response(null), () => undefined)).rejects.toThrow(
      "服务端未返回流式响应"
    );
  });
});
