"use client";

import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/lib/supabase";
import type { Case, CaseStage } from "@/types/database";

import { useUser } from "./useUser";

export function useCases() {
  const { id: adviserId, loading: authLoading } = useUser();
  const [data, setData] = useState<Case[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (authLoading) return;
    if (!adviserId) {
      setLoading(false);
      setData([]);
      return;
    }
    setLoading(true);
    setError(null);
    const { data: rows, error: err } = await supabase
      .from("cases")
      .select("*")
      .eq("adviser_id", adviserId)
      .order("updated_at", { ascending: false });
    if (err) setError(err.message);
    else setData((rows ?? []) as Case[]);
    setLoading(false);
  }, [adviserId, authLoading]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { data, loading, error, refresh };
}

export interface NewCaseInput {
  client_id: string;
  title: string;
  type: Case["type"];
  stage: CaseStage;
  value: number | null;
  probability: number | null;
  expected_close: string | null;
  notes: string | null;
}

export async function createCase(adviserId: string, input: NewCaseInput): Promise<Case> {
  const { data, error } = await supabase
    .from("cases")
    .insert({ ...input, adviser_id: adviserId })
    .select("*")
    .single();
  if (error) throw error;
  return data as Case;
}

export async function updateCaseStage(id: string, stage: CaseStage): Promise<void> {
  const { error } = await supabase
    .from("cases")
    .update({ stage, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function updateCase(id: string, patch: Partial<NewCaseInput>): Promise<void> {
  const { error } = await supabase
    .from("cases")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteCase(id: string): Promise<void> {
  const { error } = await supabase.from("cases").delete().eq("id", id);
  if (error) throw error;
}
