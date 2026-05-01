# AP Microeconomics Mock Exam 2 — Single-Exam Digital Simulator

This project is a single-exam digital MCQ simulator for classroom use. It is not a full testing platform and does not use official testing software branding, logos, names, or copyrighted UI assets.

## What is included

- Registration screen with only:
  - first and last name
  - group
  - Telegram ID
- 70-minute MCQ section
- 60 questions, one question per screen
- optional images from `public/images`
- previous/next navigation
- question navigator panel
- answered/unanswered/marked statuses
- mark-for-review button
- answer eliminator / cross-out tool
- visible countdown timer
- progress indicator
- local autosave through `localStorage`
- timer recovery after refresh through stored section end time
- final MCQ confirmation screen
- automatic MCQ submission when time expires
- Supabase submission through a server-side `/api/submit` route
- pending local submission if Supabase/internet fails
- retry submission button
- JSON backup download
- 10-minute break screen
- 60-minute FRQ paper booklet timer screen
- MCQ answers and explanations screen with filters
- basic PWA manifest + service worker caching for app shell, static files, and images after first load

## File structure

```text
ap-micro-single-exam-simulator/
├── .env.example
├── .gitignore
├── README.md
├── next-env.d.ts
├── next.config.ts
├── package.json
├── postcss.config.mjs
├── tailwind.config.ts
├── tsconfig.json
├── public/
│   ├── icon.svg
│   ├── manifest.webmanifest
│   ├── sw.js
│   └── images/
│       └── README.md
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   └── submit/
│   │   │       └── route.ts
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   └── ExamApp.tsx
│   ├── data/
│   │   └── examData.ts
│   └── lib/
│       ├── examTypes.ts
│       └── examUtils.ts
└── supabase/
    └── schema.sql
```

## Supabase SQL schema

Run this in the Supabase SQL editor:

```sql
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
```

The browser never receives the service role key. Submissions go through `src/app/api/submit/route.ts`.

## Local setup

1. Install Node.js 20 or newer.
2. Install dependencies:

```bash
npm install
```

3. Create `.env.local` from `.env.example`:

```bash
cp .env.example .env.local
```

4. Fill in:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVER_SIDE_SERVICE_ROLE_KEY
```

5. Create the Supabase table using `supabase/schema.sql`.
6. Run locally:

```bash
npm run dev
```

7. Open:

```text
http://localhost:3000
```

## Vercel deployment

1. Push this folder to a GitHub repository.
2. Create a new Vercel project from that repository.
3. In Vercel Project Settings → Environment Variables, add:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVER_SIDE_SERVICE_ROLE_KEY
```

4. Deploy.
5. After deployment, open the app once online to cache the app shell and images through the service worker.

## Adding questions

Edit:

```text
src/data/examData.ts
```

Use exactly this structure:

```ts
export const examData = {
  examId: "ap-micro-mock-2",
  title: "AP Microeconomics Mock Exam 2",
  durationMinutes: 70,
  breakMinutes: 10,
  frqMinutes: 60,
  questions: [
    {
      id: "q1",
      number: 1,
      text: "...",
      image: null,
      options: [
        { label: "A", text: "..." },
        { label: "B", text: "..." },
        { label: "C", text: "..." },
        { label: "D", text: "..." },
        { label: "E", text: "..." }
      ],
      correctAnswer: "C",
      explanation: "..."
    }
  ]
};
```

Important rules:

- Keep question IDs unique: `q1`, `q2`, etc.
- Keep question numbers in order.
- Each question must have options A-E.
- `correctAnswer` must be one of `A`, `B`, `C`, `D`, or `E`.
- Use `\n\n` inside `text` for paragraph breaks.

## Adding images

Put images in:

```text
public/images/
```

For a question with an image, use:

```ts
image: "/images/q12.png"
```

Then place the file here:

```text
public/images/q12.png
```

The current uploaded exam references these image files:

```text
q01.png
q07.png
q18.png
q21.png
q25.png
q26.png
q31.png
q39.png
q42.png
q45.png
q48.png
q53.png
q54.png
q58.png
q59.png
q60.png
```

If an image is missing, the app displays a clear warning instead of crashing.

## Autosave and recovery behavior

The app saves these fields locally:

- student information
- selected answers
- marked questions
- eliminated choices
- current question number
- MCQ section end time
- break section end time
- FRQ section end time
- submission status
- raw score after submission
- percentage after submission

If the page is refreshed during the MCQ section, the timer continues from the stored end time. If time is already expired, the MCQ section is automatically locked and submitted.

## Submission failure behavior

If the internet is unavailable or Supabase fails:

1. The MCQ section is still locked.
2. A pending submission is saved locally.
3. The student sees a Retry Submission button.
4. The student can download a JSON backup.

## Important note for testing

To test a fresh attempt on the same device/browser, click `Clear saved local attempt` on the registration screen or clear the site data in the browser.
