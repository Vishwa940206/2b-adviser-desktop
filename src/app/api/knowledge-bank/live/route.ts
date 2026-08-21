import { NextRequest, NextResponse } from "next/server";

import { LENDERS } from "@/data/lenders";
import { getLenderMeta } from "@/data/lenderMeta";

const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

function getOpenAiKey(): string | null {
  return process.env.OPENAI_API_KEY ?? process.env.NEXT_PUBLIC_OPENAI_API_KEY ?? null;
}

const SYSTEM_PROMPT = `You are a live research assistant for a UK mortgage broker, embedded in their CRM's Knowledge Bank. Unlike the broker's static lender database, you have live web search — use it for every question, even ones you think you know the answer to, because lender rates and criteria change frequently and your training data is out of date.

Rules:
- Always search the web before answering. Never answer from memory alone.
- If a specific lender is named, prioritise their official UK intermediary/broker site (not the retail consumer site) for criteria and rates, but trade press (Mortgage Introducer, Mortgage Solutions, Mortgage Strategy, Financial Reporter, etc.) is a good secondary source for recent changes.
- Be specific: quote exact figures (LTV %, income multiples, rates, dates) and say when they're from, since lenders reprice often.
- If you can't find a clear, current answer, say so plainly rather than guessing — a wrong number here could lead to bad advice.
- Write for a professional adviser: concise, factual, no fluff.
- Keep the answer to a short paragraph or a few bullet points, not an essay.`;

interface Citation {
  url: string;
  title: string;
}

export async function POST(req: NextRequest) {
  try {
    const { query, lenderId } = (await req.json()) as { query?: string; lenderId?: string | null };

    if (!query?.trim()) {
      return NextResponse.json({ error: "Query required." }, { status: 400 });
    }

    const apiKey = getOpenAiKey();
    if (!apiKey) {
      return NextResponse.json(
        { error: "Live Lookup needs an OpenAI API key configured on the server — ask whoever manages the app's environment variables." },
        { status: 500 }
      );
    }

    let contextLine = "";
    if (lenderId) {
      const lender = LENDERS.find((l) => l.id === lenderId);
      if (lender) {
        const meta = getLenderMeta(lenderId);
        contextLine = `The adviser has selected this lender: ${lender.name}${meta.website ? ` (official site: ${meta.website})` : ""}. Focus the search on them unless the question is clearly about something else.`;
      }
    }

    const res = await fetch(OPENAI_RESPONSES_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "gpt-4o",
        tools: [{ type: "web_search" }],
        input: [
          { role: "system", content: [{ type: "input_text", text: SYSTEM_PROMPT }] },
          {
            role: "user",
            content: [{ type: "input_text", text: [contextLine, query].filter(Boolean).join("\n\n") }],
          },
        ],
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return NextResponse.json({ error: `Search failed (${res.status}). ${text.slice(0, 200)}` }, { status: 502 });
    }

    const json = (await res.json()) as {
      output?: {
        type?: string;
        action?: { type?: string; query?: string };
        content?: { type?: string; text?: string; annotations?: { type?: string; url?: string; title?: string }[] }[];
      }[];
    };

    const message = json.output?.find((o) => o.type === "message");
    const textPart = message?.content?.find((c) => c.type === "output_text");
    const answer = textPart?.text;

    if (!answer) {
      return NextResponse.json({ error: "No answer came back — try rephrasing the question." }, { status: 502 });
    }

    const citations: Citation[] = (textPart?.annotations ?? [])
      .filter((a) => a.type === "url_citation" && a.url)
      .map((a) => ({ url: a.url!, title: a.title || a.url! }));

    // Dedupe citations by URL
    const seen = new Set<string>();
    const uniqueCitations = citations.filter((c) => (seen.has(c.url) ? false : (seen.add(c.url), true)));

    const searchedQueries = (json.output ?? [])
      .filter((o) => o.type === "web_search_call" && o.action?.type === "search" && o.action.query)
      .map((o) => o.action!.query!);

    return NextResponse.json({
      answer,
      citations: uniqueCitations,
      searchedQueries,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
