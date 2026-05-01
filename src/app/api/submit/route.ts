import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

type IncomingSubmission = {
  exam_id?: string;
  student_name?: string;
  group_name?: string;
  telegram?: string;
  raw_score?: number;
  total_questions?: number;
  percentage?: number;
  answers_json?: unknown;
  marked_questions_json?: unknown;
  eliminated_options_json?: unknown;
  time_spent_seconds?: number;
  submitted_at?: string;
  submission_status?: string;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export async function POST(request: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: "Server is missing Supabase environment variables." }, { status: 500 });
    }

    const body = (await request.json()) as IncomingSubmission;

    if (
      !isNonEmptyString(body.exam_id) ||
      !isNonEmptyString(body.student_name) ||
      !isNonEmptyString(body.group_name) ||
      !isNonEmptyString(body.telegram) ||
      !isFiniteNumber(body.raw_score) ||
      !isFiniteNumber(body.total_questions) ||
      !isFiniteNumber(body.percentage) ||
      !isFiniteNumber(body.time_spent_seconds) ||
      !isNonEmptyString(body.submitted_at)
    ) {
      return NextResponse.json({ error: "Invalid submission payload." }, { status: 400 });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false }
    });

    const { data, error } = await supabase
      .from("exam_submissions")
      .insert({
        exam_id: body.exam_id,
        student_name: body.student_name.trim(),
        group_name: body.group_name.trim(),
        telegram: body.telegram.trim(),
        raw_score: body.raw_score,
        total_questions: body.total_questions,
        percentage: body.percentage,
        answers_json: body.answers_json ?? {},
        marked_questions_json: body.marked_questions_json ?? [],
        eliminated_options_json: body.eliminated_options_json ?? {},
        time_spent_seconds: body.time_spent_seconds,
        submitted_at: body.submitted_at,
        user_agent: request.headers.get("user-agent") ?? null,
        submission_status: "submitted"
      })
      .select("id")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, id: data.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
