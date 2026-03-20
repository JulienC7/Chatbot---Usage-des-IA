import { NextResponse } from "next/server";
import { openrouter } from "../../../lib/openrouter";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));

    if (
      !process.env.OPENROUTER_API_KEY ||
      process.env.OPENROUTER_API_KEY === "<OPENROUTER_API_KEY>"
    ) {
      console.error("Missing OPENROUTER_API_KEY environment variable");
      return NextResponse.json(
        { error: "Missing OPENROUTER_API_KEY environment variable" },
        { status: 401 },
      );
    }

    let messages = body.messages || [];

    const memorizedInfo = body.memorizedInfo || {};
    let systemPrompt =
      "Tu es Julius, un assistant IA amical et sympathique. Tu es conçu pour avoir des conversations naturelles et utiles.";

    if (Object.keys(memorizedInfo).length > 0) {
      const infoEntries = Object.entries(memorizedInfo)
        .map(([key, value]) => `${key}: ${value}`)
        .join(", ");
      systemPrompt += `\n\nContext utilisateur: ${infoEntries}`;
    }

    if (messages.length > 0 && messages[0].role !== "system") {
      messages = [{ role: "system", content: systemPrompt }, ...messages];
    } else if (messages.length === 0) {
      messages = [{ role: "system", content: systemPrompt }];
    }

    // Stream the response to get reasoning tokens in usage
    const stream = await openrouter.chat.send({
      chatGenerationParams: {
        model: body.model || "openai/gpt-4o-mini",
        messages,
        stream: true,
      },
    });

    const readable = new ReadableStream({
      async start(controller) {
        try {
          let response = "";
          for await (const chunk of stream) {
            const content = chunk.choices?.[0]?.delta?.content;
            if (content) {
              response += content;
              controller.enqueue(
                `data: ${JSON.stringify({ type: "delta", content })}\n\n`,
              );
            }

            // Usage information comes in the final chunk
            if (chunk.usage) {
              controller.enqueue(
                `data: ${JSON.stringify({ type: "usage", usage: chunk.usage })}\n\n`,
              );
            }
          }

          controller.enqueue("data: [DONE]\n\n");
          controller.close();
        } catch (err) {
          controller.error(err as Error);
        }
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (err: any) {
    console.error("/api/chatbot error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal Server Error" },
      { status: 500 },
    );
  }
}

export const runtime = "nodejs";
