create extension if not exists pgcrypto;

create table if not exists public.exam_submissions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  exam_id text not null,
  student_name text not null,
  group_name text not null,
  telegram text not null,
  raw_score integer not null check (raw_score >= 0),
  total_questions integer not null check (total_questions > 0),
  percentage numeric(5,2) not null check (percentage >= 0 and percentage <= 100),
  answers_json jsonb not null default '{}'::jsonb,
  marked_questions_json jsonb not null default '[]'::jsonb,
  eliminated_options_json jsonb not null default '{}'::jsonb,
  time_spent_seconds integer not null check (time_spent_seconds >= 0),
  submitted_at timestamptz not null,
  user_agent text,
  submission_status text not null default 'submitted' check (submission_status in ('submitted', 'pending', 'failed'))
);

alter table public.exam_submissions enable row level security;

create index if not exists exam_submissions_exam_id_created_at_idx
  on public.exam_submissions (exam_id, created_at desc);

create index if not exists exam_submissions_group_name_idx
  on public.exam_submissions (group_name);
