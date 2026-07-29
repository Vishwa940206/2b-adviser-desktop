"use client";

import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/lib/supabase";
import type { WhatsAppLead } from "@/types/database";

export function useWhatsAppLeads() {
  const [data, setData] = useState<WhatsAppLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data: rows, error: err } = await supabase
      .from("whatsapp_leads")
      .select("*")
      .order("last_message_at", { ascending: false });
    if (err) setError(err.message);
    else setData((rows ?? []) as WhatsAppLead[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { data, loading, error, refresh };
}
