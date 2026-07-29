import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

import { getRequiredDocs } from "@/data/requiredDocuments";
import { notify } from "@/lib/notify";
import type { AppDocClassifiedType } from "@/types/database";

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";
const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

function getAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

function getOpenAiKey(): string | null {
  return process.env.OPENAI_API_KEY ?? process.env.NEXT_PUBLIC_OPENAI_API_KEY ?? null;
}

interface ClassifyResult {
  type: AppDocClassifiedType;
  confidence: number;
  summary: string;
}

/** Concrete UK document markers per type — grounds the model in what these actually look like in the UK, rather than a generic international guess. */
const UK_DOC_HINTS: Partial<Record<AppDocClassifiedType, string>> = {
  id: "UK/EU passport (biometric photo page) or a UK photocard driving licence issued by DVLA/DVA (credit-card-sized, holder's photo, licence number, and address on the paper counterpart or card).",
  proof_of_address: "A UK utility bill (e.g. British Gas, EDF, E.ON, Octopus, Thames Water, Severn Trent), council tax bill, or bank/building society statement showing the applicant's name and current UK address, dated within the last 3 months.",
  payslip: "A UK payslip from an employer — shows gross/net pay, tax code, National Insurance number, and pay date, typically with a PAYE reference.",
  bank_statement: "A UK bank or building society statement (e.g. Barclays, HSBC, Lloyds, NatWest, Nationwide, Halifax, Santander, Monzo, Starling) showing the account holder's name, sort code/account number, and transaction history.",
  sa302: "An HMRC 'SA302 Tax Calculation' — HMRC letterhead/branding, shows total income and tax due for a specific self-assessment tax year (e.g. 2023-24).",
  tax_year_overview: "An HMRC 'Tax Year Overview' — a short HMRC-branded summary confirming total tax due and paid for a specific tax year; distinct from (but often submitted alongside) the SA302.",
  credit_file: "A credit report from Experian, Equifax, or TransUnion (including aggregators like ClearScore/Checkmyfile/CreditKarma UK), showing a credit score and/or credit history.",
  contract: "A UK employment or contractor engagement contract/agreement — multi-page, with terms, dates, and signatures.",
  selfie: "A live photo of a person's face taken on a phone camera (not a scan of a document).",
};

function buildTypeGuide(candidateTypes: AppDocClassifiedType[]): string {
  return candidateTypes.map((t) => `- "${t}": ${UK_DOC_HINTS[t] ?? t}`).join("\n");
}

function classifySystemPrompt(typeGuide: string): string {
  return `You classify documents for a UK mortgage broker. All applicants and documents are UK-based — expect UK passports/driving licences, UK utility providers and banks, and HMRC paperwork, not US or other countries' equivalents. Given a document, pick the single best-matching type from this list:\n${typeGuide}\n\nIf it's a real document but doesn't match any of those, use "other". If the document is unreadable, blank, or clearly not a document, use "unknown". Return ONLY valid JSON: {"type": "<one value from the list, or other/unknown>", "confidence": <0-1>, "summary": "<one short factual sentence — what the document is, and whose name/date it shows if visible>"}.`;
}

function parseClassifyJson(content: string): ClassifyResult {
  const parsed = JSON.parse(content) as { type?: string; confidence?: number; summary?: string };
  return {
    type: (parsed.type as AppDocClassifiedType) ?? "unknown",
    confidence: typeof parsed.confidence === "number" ? Math.max(0, Math.min(1, parsed.confidence)) : 0,
    summary: parsed.summary ?? "",
  };
}

/** Extracts the assistant's text output from a raw Responses API JSON body. */
function extractResponsesOutputText(json: unknown): string | null {
  const output = (json as { output?: { type?: string; content?: { type?: string; text?: string }[] }[] }).output;
  const message = output?.find((o) => o.type === "message");
  const textPart = message?.content?.find((c) => c.type === "output_text");
  return textPart?.text ?? null;
}

/** Classifies a single document image against the checklist types for this application. Returns null on any failure — classification is a best-effort assist, never blocks the upload. */
async function classifyDocument(imageDataUrl: string, candidateTypes: AppDocClassifiedType[]): Promise<ClassifyResult | null> {
  const apiKey = getOpenAiKey();
  if (!apiKey) return null;
  try {
    const res = await fetch(OPENAI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "gpt-4o",
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: classifySystemPrompt(buildTypeGuide(candidateTypes)) },
          {
            role: "user",
            content: [
              { type: "text", text: "Classify this document." },
              { type: "image_url", image_url: { url: imageDataUrl } },
            ],
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = json.choices?.[0]?.message?.content;
    if (!content) return null;
    return parseClassifyJson(content);
  } catch {
    return null;
  }
}

/**
 * Classifies a PDF document. Chat Completions vision can't read raw PDFs, so this
 * goes through the Responses API instead, which accepts a PDF inline as base64.
 * Same best-effort contract as classifyDocument — null on any failure.
 */
async function classifyPdfDocument(pdfDataUrl: string, filename: string, candidateTypes: AppDocClassifiedType[]): Promise<ClassifyResult | null> {
  const apiKey = getOpenAiKey();
  if (!apiKey) return null;
  try {
    const res = await fetch(OPENAI_RESPONSES_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "gpt-4o",
        text: { format: { type: "json_object" } },
        input: [
          {
            role: "system",
            content: [{ type: "input_text", text: classifySystemPrompt(buildTypeGuide(candidateTypes)) }],
          },
          {
            role: "user",
            content: [
              { type: "input_text", text: "Classify this document." },
              { type: "input_file", filename, file_data: pdfDataUrl },
            ],
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const content = extractResponsesOutputText(json);
    if (!content) return null;
    return parseClassifyJson(content);
  } catch {
    return null;
  }
}

/**
 * Advisory-only plausibility check between a live selfie and a previously uploaded
 * ID document photo. This is NOT a certified biometric identity verification — it's
 * an AI eyeballing two images. The result is for the adviser's own review, never
 * shown to the client as a pass/fail identity confirmation.
 */
async function compareSelfieToId(selfieDataUrl: string, idDataUrl: string): Promise<{ confidence: number; summary: string } | null> {
  const apiKey = getOpenAiKey();
  if (!apiKey) return null;
  try {
    const res = await fetch(OPENAI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "gpt-4o",
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You help a UK mortgage adviser sanity-check a selfie against an ID document photo. The ID is expected to be a UK/EU passport or a UK photocard driving licence (DVLA/DVA) — locate the holder's photo on it, which may be small and alongside printed text/security features. You are NOT a certified biometric verification system — never state certainty either way, and always defer the final call to the adviser. Return ONLY valid JSON: {\"confidence\": <0-1, how plausible it is the same person, be conservative and note when the photo quality/angle limits your judgement>, \"summary\": \"<one or two short, cautious sentences for the adviser — mention if a face is clearly visible in each image, and whether they look broadly consistent or raise a concern worth a closer look. Explicitly this is an AI assist, not a verified match.>\"}.",
          },
          {
            role: "user",
            content: [
              { type: "text", text: "Image 1 is the applicant's UK ID document (passport or driving licence). Image 2 is a live selfie they just took. Compare them." },
              { type: "image_url", image_url: { url: idDataUrl } },
              { type: "image_url", image_url: { url: selfieDataUrl } },
            ],
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = json.choices?.[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content) as { confidence?: number; summary?: string };
    return {
      confidence: typeof parsed.confidence === "number" ? Math.max(0, Math.min(1, parsed.confidence)) : 0,
      summary: parsed.summary ?? "",
    };
  } catch {
    return null;
  }
}

async function toDataUrl(bytes: ArrayBuffer, mimeType: string): Promise<string> {
  return `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
}

async function downloadAsDataUrl(admin: SupabaseClient, storagePath: string, mimeType: string): Promise<string | null> {
  const { data, error } = await admin.storage.from("application-uploads").download(storagePath);
  if (error || !data) return null;
  const bytes = await data.arrayBuffer();
  return toDataUrl(bytes, mimeType);
}

export async function GET(req: NextRequest) {
  const adminSupabase = getAdmin();
  if (!adminSupabase) {
    return NextResponse.json({ error: "Server misconfiguration." }, { status: 500 });
  }

  const applicationId = req.nextUrl.searchParams.get("applicationId");
  if (!applicationId) {
    return NextResponse.json({ error: "Missing applicationId." }, { status: 400 });
  }

  const { data: app } = await adminSupabase
    .from("b2b_applications")
    .select("id, applicant_full_name, employment, adviser_id")
    .eq("id", applicationId)
    .maybeSingle();

  if (!app) {
    return NextResponse.json({ error: "Application not found." }, { status: 404 });
  }

  const { data: profile } = await adminSupabase
    .from("profiles")
    .select("full_name")
    .eq("id", app.adviser_id)
    .maybeSingle();

  const { data: docs } = await adminSupabase
    .from("application_documents")
    .select("id, original_filename, mime_type, size_bytes, status, uploaded_at, ai_classified_type, ai_confidence, ai_summary")
    .eq("application_id", applicationId)
    .order("uploaded_at", { ascending: false });

  return NextResponse.json({
    applicant_full_name: app.applicant_full_name,
    employment: app.employment,
    adviser_name: profile?.full_name ?? "Your Adviser",
    documents: docs ?? [],
  });
}

export async function POST(req: NextRequest) {
  try {
    const adminSupabase = getAdmin();
    if (!adminSupabase) {
      return NextResponse.json({ error: "Server misconfiguration." }, { status: 500 });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const applicationId = formData.get("applicationId") as string | null;
    const kind = formData.get("kind") as string | null; // "selfie" for the identity-check step, otherwise a normal document

    if (!file || !applicationId) {
      return NextResponse.json({ error: "Missing file or application ID." }, { status: 400 });
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "File too large. Maximum size is 10 MB." }, { status: 400 });
    }

    const { data: app } = await adminSupabase
      .from("b2b_applications")
      .select("id, adviser_id, applicant_full_name, employment")
      .eq("id", applicationId)
      .maybeSingle();

    if (!app) {
      return NextResponse.json({ error: "Invalid application." }, { status: 400 });
    }

    // Sanitise filename and build storage path
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `${applicationId}/${Date.now()}_${safeName}`;
    const bytes = await file.arrayBuffer();

    const { error: storageError } = await adminSupabase.storage
      .from("application-uploads")
      .upload(storagePath, bytes, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });

    if (storageError) {
      return NextResponse.json({ error: storageError.message }, { status: 500 });
    }

    // Best-effort AI classification — images go through vision (chat completions);
    // PDFs go through the Responses API, which can read them natively. Never
    // allowed to block the upload itself on failure.
    let classification: ClassifyResult | null = null;
    if (file.type.startsWith("image/")) {
      const imageDataUrl = await toDataUrl(bytes, file.type);

      if (kind === "selfie") {
        const { data: idDoc } = await adminSupabase
          .from("application_documents")
          .select("storage_path, mime_type")
          .eq("application_id", applicationId)
          .eq("ai_classified_type", "id")
          .order("uploaded_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (idDoc?.storage_path) {
          const idDataUrl = idDoc.mime_type?.startsWith("image/")
            ? await downloadAsDataUrl(adminSupabase, idDoc.storage_path, idDoc.mime_type)
            : null;
          const cmp = idDataUrl ? await compareSelfieToId(imageDataUrl, idDataUrl) : null;
          classification = {
            type: "selfie",
            confidence: cmp?.confidence ?? 0,
            summary: cmp?.summary ?? (idDataUrl
              ? "Couldn't compare against the ID document — review manually."
              : "The ID document on file is a PDF, which can't be compared visually yet — review manually."),
          };
        } else {
          classification = {
            type: "selfie",
            confidence: 0,
            summary: "No ID document on file yet to compare this selfie against.",
          };
        }
      } else {
        const candidateTypes = getRequiredDocs(app.employment).map((d) => d.type);
        classification = await classifyDocument(imageDataUrl, candidateTypes);
      }
    } else if (file.type === "application/pdf" && kind !== "selfie") {
      const pdfDataUrl = await toDataUrl(bytes, file.type);
      const candidateTypes = getRequiredDocs(app.employment).map((d) => d.type);
      classification = await classifyPdfDocument(pdfDataUrl, file.name, candidateTypes);
    }

    const { data: doc, error: dbError } = await adminSupabase
      .from("application_documents")
      .insert({
        application_id: applicationId,
        storage_path: storagePath,
        original_filename: file.name,
        mime_type: file.type || null,
        size_bytes: file.size || null,
        status: "uploaded",
        uploaded_at: new Date().toISOString(),
        ai_classified_type: classification?.type ?? null,
        ai_confidence: classification?.confidence ?? null,
        ai_summary: classification?.summary ?? null,
      })
      .select("id, original_filename, mime_type, size_bytes, status, uploaded_at, ai_classified_type, ai_confidence, ai_summary")
      .single();

    if (dbError) {
      return NextResponse.json({ error: dbError.message }, { status: 500 });
    }

    notify(adminSupabase, {
      adviserId: app.adviser_id,
      type: "document_uploaded",
      title: kind === "selfie"
        ? `${app.applicant_full_name} uploaded a selfie for identity check`
        : `${app.applicant_full_name} uploaded a document`,
      body: file.name,
      link: `/applications/${applicationId}`,
    });

    return NextResponse.json({ ok: true, document: doc });
  } catch {
    return NextResponse.json({ error: "Server error." }, { status: 500 });
  }
}
