import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

import { notify } from "@/lib/notify";

function getAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

// Meta calls this once (and whenever you re-verify) when you set the
// webhook URL in the Meta App dashboard.
export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get("hub.mode");
  const token = req.nextUrl.searchParams.get("hub.verify_token");
  const challenge = req.nextUrl.searchParams.get("hub.challenge");

  if (mode === "subscribe" && challenge && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

interface WhatsAppWebhookPayload {
  entry?: {
    changes?: {
      value?: {
        contacts?: { profile?: { name?: string }; wa_id?: string }[];
        messages?: {
          from?: string;
          id?: string;
          timestamp?: string;
          text?: { body?: string };
          type?: string;
        }[];
      };
    }[];
  }[];
}

export async function POST(req: NextRequest) {
  const admin = getAdmin();
  if (!admin) {
    // Return 200 regardless — Meta disables webhooks that error repeatedly.
    return NextResponse.json({ ok: true });
  }

  try {
    const payload = (await req.json()) as WhatsAppWebhookPayload;

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const messages = change.value?.messages ?? [];
        if (messages.length === 0) continue; // e.g. delivery/read status callbacks

        const contactName = change.value?.contacts?.[0]?.profile?.name ?? null;

        for (const msg of messages) {
          const phone = msg.from;
          if (!phone) continue;
          const body = msg.text?.body ?? (msg.type ? `[${msg.type}]` : "");
          const now = new Date().toISOString();

          const { data: existing } = await admin
            .from("whatsapp_leads")
            .select("id, message_count")
            .eq("phone_number", phone)
            .maybeSingle();

          if (existing) {
            await admin
              .from("whatsapp_leads")
              .update({
                last_message: body,
                last_message_at: now,
                message_count: existing.message_count + 1,
                ...(contactName ? { display_name: contactName } : {}),
              })
              .eq("id", existing.id);
            continue;
          }

          await admin.from("whatsapp_leads").insert({
            phone_number: phone,
            display_name: contactName,
            last_message: body,
            message_count: 1,
            first_seen_at: now,
            last_message_at: now,
          });

          // New lead — notify every adviser (fire-and-forget, small adviser count expected)
          const { data: advisers } = await admin.from("profiles").select("id");
          for (const a of advisers ?? []) {
            notify(admin, {
              adviserId: a.id,
              type: "whatsapp_lead",
              title: `New WhatsApp lead: ${contactName ?? phone}`,
              body,
              link: "/whatsapp",
            });
          }
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[whatsapp webhook] Failed:", err);
    return NextResponse.json({ ok: true });
  }
}
