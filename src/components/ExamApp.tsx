"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { examData } from "@/data/examData";
import type { AnswerMap, EliminatedMap, ExamData, ExamQuestion, MarkedMap, OptionLabel, StudentInfo, SubmissionPayload } from "@/lib/examTypes";
import { answeredCount, buildSubmissionPayload, downloadJson, formatTimer, markedQuestionIds, PENDING_SUBMISSION_KEY, scoreAnswers, STORAGE_KEY, toggleEliminated } from "@/lib/examUtils";

type Section = "registration" | "mcq" | "confirm" | "break" | "frq" | "results";
type FilterMode = "all" | "incorrect" | "marked";
type SubmissionStatus = "not_submitted" | "submitted" | "pending" | "failed";

type SavedExamState = {
  section: Section;
  student: StudentInfo;
  answers: AnswerMap;
  marked: MarkedMap;
  eliminated: EliminatedMap;
  currentIndex: number;
  mcqStartedAt: number | null;
  mcqEndTime: number | null;
  breakEndTime: number | null;
  frqEndTime: number | null;
  submittedAt: string | null;
  rawScore: number | null;
  percentage: number | null;
  timeSpentSeconds: number | null;
  submissionStatus: SubmissionStatus;
};

const exam = examData as ExamData;

const emptyStudent: StudentInfo = {
  name: "",
  groupName: "",
  telegram: ""
};

const defaultState: SavedExamState = {
  section: "registration",
  student: emptyStudent,
  answers: {},
  marked: {},
  eliminated: {},
  currentIndex: 0,
  mcqStartedAt: null,
  mcqEndTime: null,
  breakEndTime: null,
  frqEndTime: null,
  submittedAt: null,
  rawScore: null,
  percentage: null,
  timeSpentSeconds: null,
  submissionStatus: "not_submitted"
};

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function remainingMs(endTime: number | null, now: number) {
  return endTime ? Math.max(0, endTime - now) : 0;
}

async function postSubmission(payload: SubmissionPayload) {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new Error("No internet connection is available.");
  }

  const response = await fetch("/api/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const result = (await response.json().catch(() => ({}))) as { error?: string };

  if (!response.ok) {
    throw new Error(result.error || "Submission failed.");
  }

  return result;
}

function useServiceWorker() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    navigator.serviceWorker.register("/sw.js").catch(() => {
      // The exam still works without PWA support; localStorage autosave remains active.
    });
  }, []);
}

export function ExamApp() {
  useServiceWorker();

  const [hasMounted, setHasMounted] = useState(false);
  const [section, setSection] = useState<Section>(defaultState.section);
  const [student, setStudent] = useState<StudentInfo>(defaultState.student);
  const [answers, setAnswers] = useState<AnswerMap>(defaultState.answers);
  const [marked, setMarked] = useState<MarkedMap>(defaultState.marked);
  const [eliminated, setEliminated] = useState<EliminatedMap>(defaultState.eliminated);
  const [currentIndex, setCurrentIndex] = useState(defaultState.currentIndex);
  const [mcqStartedAt, setMcqStartedAt] = useState<number | null>(defaultState.mcqStartedAt);
  const [mcqEndTime, setMcqEndTime] = useState<number | null>(defaultState.mcqEndTime);
  const [breakEndTime, setBreakEndTime] = useState<number | null>(defaultState.breakEndTime);
  const [frqEndTime, setFrqEndTime] = useState<number | null>(defaultState.frqEndTime);
  const [submittedAt, setSubmittedAt] = useState<string | null>(defaultState.submittedAt);
  const [rawScore, setRawScore] = useState<number | null>(defaultState.rawScore);
  const [percentage, setPercentage] = useState<number | null>(defaultState.percentage);
  const [timeSpentSeconds, setTimeSpentSeconds] = useState<number | null>(defaultState.timeSpentSeconds);
  const [submissionStatus, setSubmissionStatus] = useState<SubmissionStatus>(defaultState.submissionStatus);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastSubmissionPayload, setLastSubmissionPayload] = useState<SubmissionPayload | null>(null);
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [filter, setFilter] = useState<FilterMode>("all");
  const [now, setNow] = useState(Date.now());
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});
  const [registrationError, setRegistrationError] = useState<string | null>(null);
  const isSubmittingRef = useRef(false);

  const currentQuestion = exam.questions[currentIndex];
  const answered = useMemo(() => answeredCount(answers), [answers]);
  const markedIds = useMemo(() => markedQuestionIds(marked), [marked]);
  const markedCount = markedIds.length;
  const unanswered = exam.questions.length - answered;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<SavedExamState>;
        setSection(saved.section ?? defaultState.section);
        setStudent(saved.student ?? defaultState.student);
        setAnswers(saved.answers ?? defaultState.answers);
        setMarked(saved.marked ?? defaultState.marked);
        setEliminated(saved.eliminated ?? defaultState.eliminated);
        setCurrentIndex(Math.min(Math.max(saved.currentIndex ?? 0, 0), exam.questions.length - 1));
        setMcqStartedAt(saved.mcqStartedAt ?? null);
        setMcqEndTime(saved.mcqEndTime ?? null);
        setBreakEndTime(saved.breakEndTime ?? null);
        setFrqEndTime(saved.frqEndTime ?? null);
        setSubmittedAt(saved.submittedAt ?? null);
        setRawScore(saved.rawScore ?? null);
        setPercentage(saved.percentage ?? null);
        setTimeSpentSeconds(saved.timeSpentSeconds ?? null);
        setSubmissionStatus(saved.submissionStatus ?? defaultState.submissionStatus);
      }

      const pending = localStorage.getItem(PENDING_SUBMISSION_KEY);
      if (pending) {
        setLastSubmissionPayload(JSON.parse(pending) as SubmissionPayload);
        setSubmissionStatus("pending");
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    } finally {
      setHasMounted(true);
    }
  }, []);

  useEffect(() => {
    if (!hasMounted) return;

    const saved: SavedExamState = {
      section,
      student,
      answers,
      marked,
      eliminated,
      currentIndex,
      mcqStartedAt,
      mcqEndTime,
      breakEndTime,
      frqEndTime,
      submittedAt,
      rawScore,
      percentage,
      timeSpentSeconds,
      submissionStatus
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  }, [answers, breakEndTime, currentIndex, eliminated, frqEndTime, hasMounted, marked, mcqEndTime, mcqStartedAt, percentage, rawScore, section, student, submissionStatus, submittedAt, timeSpentSeconds]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (section === "mcq" || section === "confirm") {
        event.preventDefault();
        event.returnValue = "";
      }
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [section]);

  const buildCurrentPayload = useCallback(
    (submittedAtMs: number) =>
      buildSubmissionPayload({
        student,
        answers,
        marked,
        eliminated,
        mcqStartedAt,
        submittedAtMs
      }),
    [answers, eliminated, marked, mcqStartedAt, student]
  );

  const finalizeMcq = useCallback(
    async (mode: "manual" | "auto") => {
      if (isSubmittingRef.current || submittedAt) return;
      isSubmittingRef.current = true;

      const submittedAtMs = Date.now();
      const payload = buildCurrentPayload(submittedAtMs);
      const nextBreakEndTime = submittedAtMs + exam.breakMinutes * 60 * 1000;

      setSubmitError(null);
      setRawScore(payload.raw_score);
      setPercentage(payload.percentage);
      setTimeSpentSeconds(payload.time_spent_seconds);
      setSubmittedAt(payload.submitted_at);
      setBreakEndTime(nextBreakEndTime);
      setSection("break");
      setLastSubmissionPayload(payload);

      try {
        await postSubmission(payload);
        localStorage.removeItem(PENDING_SUBMISSION_KEY);
        setSubmissionStatus("submitted");
      } catch (error) {
        const message = error instanceof Error ? error.message : "Submission failed.";
        const pendingPayload: SubmissionPayload = { ...payload, submission_status: "pending" };
        localStorage.setItem(PENDING_SUBMISSION_KEY, JSON.stringify(pendingPayload));
        setLastSubmissionPayload(pendingPayload);
        setSubmissionStatus("pending");
        setSubmitError(
          mode === "auto"
            ? `Time expired and the MCQ section was locked. Online submission failed: ${message}`
            : `MCQ section was locked, but online submission failed: ${message}`
        );
      } finally {
        isSubmittingRef.current = false;
      }
    },
    [buildCurrentPayload, submittedAt]
  );

  useEffect(() => {
    if (section === "mcq" && mcqEndTime && now >= mcqEndTime && !submittedAt) {
      void finalizeMcq("auto");
    }
  }, [finalizeMcq, mcqEndTime, now, section, submittedAt]);

  const startMcq = () => {
    if (!student.name.trim() || !student.groupName.trim() || !student.telegram.trim()) {
      setRegistrationError("Please fill in first and last name, group, and Telegram ID.");
      return;
    }

    const start = Date.now();
    setRegistrationError(null);
    setMcqStartedAt(start);
    setMcqEndTime(start + exam.durationMinutes * 60 * 1000);
    setCurrentIndex(0);
    setSection("mcq");
  };

  const goToConfirm = () => setSection("confirm");

  const startFrq = () => {
    const start = Date.now();
    setFrqEndTime(start + exam.frqMinutes * 60 * 1000);
    setSection("frq");
  };

  const retrySubmission = async () => {
    const pendingPayload = lastSubmissionPayload ?? JSON.parse(localStorage.getItem(PENDING_SUBMISSION_KEY) || "null") as SubmissionPayload | null;
    if (!pendingPayload) return;

    setSubmitError(null);
    try {
      await postSubmission({ ...pendingPayload, submission_status: "submitted" });
      localStorage.removeItem(PENDING_SUBMISSION_KEY);
      setSubmissionStatus("submitted");
      setLastSubmissionPayload({ ...pendingPayload, submission_status: "submitted" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Submission failed.";
      setSubmissionStatus("pending");
      setSubmitError(`Retry failed: ${message}`);
    }
  };

  const clearLocalAttempt = () => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(PENDING_SUBMISSION_KEY);
    setSection(defaultState.section);
    setStudent(defaultState.student);
    setAnswers(defaultState.answers);
    setMarked(defaultState.marked);
    setEliminated(defaultState.eliminated);
    setCurrentIndex(defaultState.currentIndex);
    setMcqStartedAt(defaultState.mcqStartedAt);
    setMcqEndTime(defaultState.mcqEndTime);
    setBreakEndTime(defaultState.breakEndTime);
    setFrqEndTime(defaultState.frqEndTime);
    setSubmittedAt(defaultState.submittedAt);
    setRawScore(defaultState.rawScore);
    setPercentage(defaultState.percentage);
    setTimeSpentSeconds(defaultState.timeSpentSeconds);
    setSubmissionStatus(defaultState.submissionStatus);
    setLastSubmissionPayload(null);
    setSubmitError(null);
  };

  const selectAnswer = (questionId: string, label: OptionLabel) => {
    if (submittedAt) return;
    if (eliminated[questionId]?.includes(label)) return;
    setAnswers((previous) => ({ ...previous, [questionId]: label }));
  };

  const toggleMark = (questionId: string) => {
    if (submittedAt) return;
    setMarked((previous) => ({ ...previous, [questionId]: !previous[questionId] }));
  };

  const toggleChoiceEliminated = (questionId: string, label: OptionLabel) => {
    if (submittedAt) return;
    const isCurrentlyEliminated = eliminated[questionId]?.includes(label) ?? false;

    setEliminated((previous) => ({
      ...previous,
      [questionId]: toggleEliminated(previous[questionId], label)
    }));

    if (!isCurrentlyEliminated && answers[questionId] === label) {
      setAnswers((previous) => {
        const copy = { ...previous };
        delete copy[questionId];
        return copy;
      });
    }
  };

  const filteredQuestions = useMemo(() => {
    if (filter === "incorrect") {
      return exam.questions.filter((question) => answers[question.id] !== question.correctAnswer);
    }
    if (filter === "marked") {
      return exam.questions.filter((question) => marked[question.id]);
    }
    return exam.questions;
  }, [answers, filter, marked]);

  if (!hasMounted) {
    return (
      <main className="min-h-screen bg-gray-100 p-6">
        <div className="mx-auto max-w-4xl rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">Loading saved exam state...</div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-100 text-gray-900">
      <ExamHeader section={section} now={now} mcqEndTime={mcqEndTime} breakEndTime={breakEndTime} frqEndTime={frqEndTime} />

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        {section === "registration" && (
          <RegistrationScreen
            student={student}
            setStudent={setStudent}
            onStart={startMcq}
            error={registrationError}
            onClear={clearLocalAttempt}
          />
        )}

        {section === "mcq" && currentQuestion && (
          <McqScreen
            question={currentQuestion}
            currentIndex={currentIndex}
            total={exam.questions.length}
            answer={answers[currentQuestion.id]}
            marked={Boolean(marked[currentQuestion.id])}
            eliminated={eliminated[currentQuestion.id] ?? []}
            answered={answered}
            mcqRemainingMs={remainingMs(mcqEndTime, now)}
            imageErrors={imageErrors}
            setImageErrors={setImageErrors}
            onAnswer={selectAnswer}
            onToggleMark={toggleMark}
            onToggleEliminated={toggleChoiceEliminated}
            onPrevious={() => setCurrentIndex((index) => Math.max(0, index - 1))}
            onNext={() => setCurrentIndex((index) => Math.min(exam.questions.length - 1, index + 1))}
            onOpenNavigator={() => setNavigatorOpen(true)}
            onConfirm={goToConfirm}
          />
        )}

        {section === "confirm" && (
          <ConfirmScreen
            answered={answered}
            unanswered={unanswered}
            markedCount={markedCount}
            onBack={() => setSection("mcq")}
            onSubmit={() => void finalizeMcq("manual")}
          />
        )}

        {section === "break" && (
          <BreakScreen
            remaining={remainingMs(breakEndTime, now)}
            onStartFrq={startFrq}
            submissionStatus={submissionStatus}
            submitError={submitError}
            onRetry={retrySubmission}
            payload={lastSubmissionPayload}
          />
        )}

        {section === "frq" && (
          <FrqScreen
            remaining={remainingMs(frqEndTime, now)}
            onViewResults={() => setSection("results")}
            submissionStatus={submissionStatus}
            submitError={submitError}
            onRetry={retrySubmission}
            payload={lastSubmissionPayload}
          />
        )}

        {section === "results" && (
          <ResultsScreen
            student={student}
            rawScore={rawScore ?? scoreAnswers(answers)}
            percentage={percentage ?? Number(((scoreAnswers(answers) / exam.questions.length) * 100).toFixed(2))}
            answers={answers}
            marked={marked}
            filter={filter}
            setFilter={setFilter}
            questions={filteredQuestions}
            imageErrors={imageErrors}
            setImageErrors={setImageErrors}
            submissionStatus={submissionStatus}
            submitError={submitError}
            onRetry={retrySubmission}
            payload={lastSubmissionPayload}
          />
        )}
      </div>

      {navigatorOpen && section === "mcq" && (
        <QuestionNavigator
          questions={exam.questions}
          answers={answers}
          marked={marked}
          currentIndex={currentIndex}
          onGoTo={(index) => {
            setCurrentIndex(index);
            setNavigatorOpen(false);
          }}
          onClose={() => setNavigatorOpen(false)}
        />
      )}
    </main>
  );
}

function ExamHeader({ section, now, mcqEndTime, breakEndTime, frqEndTime }: { section: Section; now: number; mcqEndTime: number | null; breakEndTime: number | null; frqEndTime: number | null }) {
  const timer = section === "mcq" ? remainingMs(mcqEndTime, now) : section === "break" ? remainingMs(breakEndTime, now) : section === "frq" ? remainingMs(frqEndTime, now) : null;
  const sectionLabel: Record<Section, string> = {
    registration: "Registration",
    mcq: "Multiple Choice",
    confirm: "Submission Review",
    break: "Break",
    frq: "Free Response",
    results: "Answers and Explanations"
  };

  return (
    <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <div>
          <div className="text-sm font-semibold uppercase tracking-wide text-blue-700">{sectionLabel[section]}</div>
          <h1 className="text-lg font-semibold text-gray-950 sm:text-xl">{exam.title}</h1>
        </div>
        {timer !== null && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-right">
            <div className="text-xs font-medium uppercase tracking-wide text-blue-700">Time remaining</div>
            <div className="font-mono text-2xl font-bold text-blue-800">{formatTimer(timer)}</div>
          </div>
        )}
      </div>
    </header>
  );
}

function RegistrationScreen({ student, setStudent, onStart, error, onClear }: { student: StudentInfo; setStudent: (student: StudentInfo) => void; onStart: () => void; error: string | null; onClear: () => void }) {
  return (
    <section className="mx-auto max-w-2xl rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-6">
        <h2 className="text-2xl font-semibold text-gray-950">Student registration</h2>
        <p className="mt-2 text-gray-600">Enter the required information before starting the timed Multiple Choice section.</p>
      </div>

      <div className="space-y-4">
        <LabeledInput
          label="First and last name"
          value={student.name}
          onChange={(value) => setStudent({ ...student, name: value })}
          placeholder="Example: Andrei Lengler"
        />
        <LabeledInput
          label="Group"
          value={student.groupName}
          onChange={(value) => setStudent({ ...student, groupName: value })}
          placeholder="Example: AP Micro Group 1"
        />
        <LabeledInput
          label="Telegram ID"
          value={student.telegram}
          onChange={(value) => setStudent({ ...student, telegram: value })}
          placeholder="Example: @username"
        />
      </div>

      {error && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button type="button" onClick={onStart} className="focus-ring rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white shadow-sm hover:bg-blue-800">
          Start MCQ Section
        </button>
        <button type="button" onClick={onClear} className="focus-ring rounded-xl border border-gray-300 px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50">
          Clear saved local attempt
        </button>
      </div>
    </section>
  );
}

function LabeledInput({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-gray-800">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="focus-ring w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-base text-gray-950 placeholder:text-gray-400"
      />
    </label>
  );
}

function McqScreen({ question, currentIndex, total, answer, marked, eliminated, answered, mcqRemainingMs, imageErrors, setImageErrors, onAnswer, onToggleMark, onToggleEliminated, onPrevious, onNext, onOpenNavigator, onConfirm }: {
  question: ExamQuestion;
  currentIndex: number;
  total: number;
  answer: OptionLabel | undefined;
  marked: boolean;
  eliminated: OptionLabel[];
  answered: number;
  mcqRemainingMs: number;
  imageErrors: Record<string, boolean>;
  setImageErrors: Dispatch<SetStateAction<Record<string, boolean>>>;
  onAnswer: (questionId: string, label: OptionLabel) => void;
  onToggleMark: (questionId: string) => void;
  onToggleEliminated: (questionId: string, label: OptionLabel) => void;
  onPrevious: () => void;
  onNext: () => void;
  onOpenNavigator: () => void;
  onConfirm: () => void;
}) {
  const progress = Math.round(((currentIndex + 1) / total) * 100);

  return (
    <section className="grid gap-5 lg:grid-cols-[1fr_280px]">
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-5 flex flex-col gap-4 border-b border-gray-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold text-blue-700">Question {currentIndex + 1} of {total}</div>
            <div className="mt-1 text-sm text-gray-600">Answered: {answered}/{total}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onToggleMark(question.id)} className={cx("focus-ring rounded-xl border px-4 py-2 text-sm font-semibold", marked ? "border-amber-300 bg-amber-100 text-amber-900" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50")}>{marked ? "Marked for Review" : "Mark for Review"}</button>
            <button type="button" onClick={onOpenNavigator} className="focus-ring rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-100">Question Navigator</button>
          </div>
        </div>

        <div className="mb-5 h-2 overflow-hidden rounded-full bg-gray-200">
          <div className="h-full bg-blue-700" style={{ width: `${progress}%` }} />
        </div>

        <QuestionText question={question} imageErrors={imageErrors} setImageErrors={setImageErrors} />

        <div className="mt-8 space-y-3">
          {question.options.map((option) => {
            const isSelected = answer === option.label;
            const isEliminated = eliminated.includes(option.label);
            return (
              <div key={option.label} className={cx("flex gap-3 rounded-2xl border p-3 transition", isSelected ? "border-blue-500 bg-blue-50" : "border-gray-200 bg-white", isEliminated && "bg-gray-50 opacity-70")}>
                <button
                  type="button"
                  onClick={() => onAnswer(question.id, option.label)}
                  disabled={isEliminated}
                  className="focus-ring flex flex-1 items-start gap-3 rounded-xl p-1 text-left disabled:cursor-not-allowed"
                >
                  <span className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-full border font-bold", isSelected ? "border-blue-700 bg-blue-700 text-white" : "border-gray-300 bg-white text-gray-700")}>{option.label}</span>
                  <span className={cx("pt-1 text-base leading-7", isEliminated && "line-through decoration-2")}>{option.text}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleEliminated(question.id, option.label)}
                  className={cx("focus-ring h-fit rounded-lg border px-3 py-2 text-xs font-semibold", isEliminated ? "border-gray-400 bg-gray-200 text-gray-800" : "border-gray-300 text-gray-600 hover:bg-gray-50")}
                  aria-label={`Toggle eliminate answer ${option.label}`}
                >
                  {isEliminated ? "Restore" : "Cross out"}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-8 flex flex-col gap-3 border-t border-gray-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <button type="button" onClick={onPrevious} disabled={currentIndex === 0} className="focus-ring rounded-xl border border-gray-300 px-5 py-3 font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50">Previous</button>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={onConfirm} className="focus-ring rounded-xl border border-blue-300 px-5 py-3 font-semibold text-blue-800 hover:bg-blue-50">Review Submission</button>
            {currentIndex === total - 1 ? (
              <button type="button" onClick={onConfirm} className="focus-ring rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800">Finish MCQ Section</button>
            ) : (
              <button type="button" onClick={onNext} className="focus-ring rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800">Next</button>
            )}
          </div>
        </div>
      </div>

      <aside className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="text-sm font-semibold uppercase tracking-wide text-gray-500">Section status</div>
        <div className="mt-4 space-y-3 text-sm">
          <StatusRow label="Time remaining" value={formatTimer(mcqRemainingMs)} strong />
          <StatusRow label="Answered" value={`${answered}/${total}`} />
          <StatusRow label="Unanswered" value={`${total - answered}`} />
          <StatusRow label="Marked" value={marked ? "This question" : "Not marked"} />
        </div>
        <div className="mt-6 rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm leading-6 text-gray-700">
          Your answers, marks, eliminations, current question, and timer end time are saved locally on this device.
        </div>
      </aside>
    </section>
  );
}

function QuestionText({ question, imageErrors, setImageErrors }: { question: ExamQuestion; imageErrors: Record<string, boolean>; setImageErrors: Dispatch<SetStateAction<Record<string, boolean>>> }) {
  return (
    <div>
      <div className="whitespace-pre-line text-xl leading-8 text-gray-950">{question.text}</div>
      {question.image && (
        <div className="mt-6 rounded-2xl border border-gray-200 bg-gray-50 p-4">
          {imageErrors[question.image] ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              Image file not found: <code>{question.image}</code>. Add it to <code>public/images</code> with the exact filename.
            </div>
          ) : (
            <img
              src={question.image}
              alt={`Figure for question ${question.number}`}
              className="mx-auto max-h-[520px] w-auto max-w-full rounded-xl bg-white object-contain"
              onError={() => setImageErrors((previous) => ({ ...previous, [question.image as string]: true }))}
            />
          )}
        </div>
      )}
    </div>
  );
}

function StatusRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-gray-600">{label}</span>
      <span className={cx("text-right", strong ? "font-mono text-lg font-bold text-blue-800" : "font-semibold text-gray-900")}>{value}</span>
    </div>
  );
}

function QuestionNavigator({ questions, answers, marked, currentIndex, onGoTo, onClose }: { questions: ExamQuestion[]; answers: AnswerMap; marked: MarkedMap; currentIndex: number; onGoTo: (index: number) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-950">Question Navigator</h2>
            <p className="mt-1 text-sm text-gray-600">Blue = answered, amber = marked for review, gray = unanswered.</p>
          </div>
          <button type="button" onClick={onClose} className="focus-ring rounded-xl border border-gray-300 px-4 py-2 font-semibold text-gray-700 hover:bg-gray-50">Close</button>
        </div>
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
          {questions.map((question, index) => {
            const isAnswered = Boolean(answers[question.id]);
            const isMarked = Boolean(marked[question.id]);
            const isCurrent = index === currentIndex;
            return (
              <button
                key={question.id}
                type="button"
                onClick={() => onGoTo(index)}
                className={cx(
                  "focus-ring rounded-xl border px-3 py-3 text-sm font-bold",
                  isMarked ? "border-amber-300 bg-amber-100 text-amber-900" : isAnswered ? "border-blue-300 bg-blue-100 text-blue-900" : "border-gray-300 bg-gray-50 text-gray-700",
                  isCurrent && "ring-2 ring-blue-600 ring-offset-2"
                )}
              >
                {question.number}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function ConfirmScreen({ answered, unanswered, markedCount, onBack, onSubmit }: { answered: number; unanswered: number; markedCount: number; onBack: () => void; onSubmit: () => void }) {
  return (
    <section className="mx-auto max-w-3xl rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-2xl font-semibold text-gray-950">Confirm MCQ submission</h2>
      <p className="mt-2 text-gray-600">Review your section status before final submission.</p>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <SummaryCard label="Answered" value={answered.toString()} />
        <SummaryCard label="Unanswered" value={unanswered.toString()} />
        <SummaryCard label="Marked for review" value={markedCount.toString()} />
      </div>

      <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800">
        After submission, you cannot return to the MCQ section.
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-between">
        <button type="button" onClick={onBack} className="focus-ring rounded-xl border border-gray-300 px-5 py-3 font-semibold text-gray-700 hover:bg-gray-50">Return to MCQ Section</button>
        <button type="button" onClick={onSubmit} className="focus-ring rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800">Submit MCQ Section</button>
      </div>
    </section>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-gray-50 p-5">
      <div className="text-sm font-semibold uppercase tracking-wide text-gray-500">{label}</div>
      <div className="mt-2 text-3xl font-bold text-gray-950">{value}</div>
    </div>
  );
}

function SubmissionRecovery({ submissionStatus, submitError, onRetry, payload }: { submissionStatus: SubmissionStatus; submitError: string | null; onRetry: () => void; payload: SubmissionPayload | null }) {
  if (submissionStatus !== "pending" && !submitError) return null;

  return (
    <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
      <div className="font-semibold">Online submission needs attention.</div>
      {submitError && <p className="mt-1 text-sm leading-6">{submitError}</p>}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={onRetry} className="focus-ring rounded-xl bg-amber-600 px-4 py-2 font-semibold text-white hover:bg-amber-700">Retry Submission</button>
        {payload && (
          <button type="button" onClick={() => downloadJson(`${payload.exam_id}-${payload.telegram || "student"}-backup.json`, payload)} className="focus-ring rounded-xl border border-amber-300 bg-white px-4 py-2 font-semibold text-amber-900 hover:bg-amber-100">Download JSON backup</button>
        )}
      </div>
    </div>
  );
}

function BreakScreen({ remaining, onStartFrq, submissionStatus, submitError, onRetry, payload }: { remaining: number; onStartFrq: () => void; submissionStatus: SubmissionStatus; submitError: string | null; onRetry: () => void; payload: SubmissionPayload | null }) {
  const done = remaining <= 0;

  return (
    <section className="mx-auto max-w-3xl rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-2xl font-semibold text-gray-950">10-minute break</h2>
      <p className="mt-4 rounded-2xl border border-gray-200 bg-gray-50 p-4 text-lg leading-8 text-gray-800">
        The Multiple Choice section has been submitted. You may no longer return to it. You now have a 10-minute break. Do not discuss exam content.
      </p>
      <div className="mt-6 rounded-2xl border border-blue-200 bg-blue-50 p-5 text-center">
        <div className="text-sm font-semibold uppercase tracking-wide text-blue-700">Break time remaining</div>
        <div className="mt-2 font-mono text-5xl font-bold text-blue-800">{formatTimer(remaining)}</div>
      </div>
      {done && (
        <button type="button" onClick={onStartFrq} className="focus-ring mt-6 w-full rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800">Start FRQ Section</button>
      )}
      <SubmissionRecovery submissionStatus={submissionStatus} submitError={submitError} onRetry={onRetry} payload={payload} />
    </section>
  );
}

function FrqScreen({ remaining, onViewResults, submissionStatus, submitError, onRetry, payload }: { remaining: number; onViewResults: () => void; submissionStatus: SubmissionStatus; submitError: string | null; onRetry: () => void; payload: SubmissionPayload | null }) {
  const done = remaining <= 0;

  return (
    <section className="mx-auto max-w-3xl rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-2xl font-semibold text-gray-950">Free Response section</h2>
      <p className="mt-4 rounded-2xl border border-gray-200 bg-gray-50 p-4 text-lg leading-8 text-gray-800">
        The Free Response section will be completed on the paper booklets distributed by your instructor. Please write your answers clearly, show your reasoning, and submit the booklet when time is called.
      </p>
      <div className="mt-6 rounded-2xl border border-blue-200 bg-blue-50 p-5 text-center">
        <div className="text-sm font-semibold uppercase tracking-wide text-blue-700">FRQ time remaining</div>
        <div className="mt-2 font-mono text-5xl font-bold text-blue-800">{formatTimer(remaining)}</div>
      </div>
      {done && (
        <button type="button" onClick={onViewResults} className="focus-ring mt-6 w-full rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800">View MCQ Answers and Explanations</button>
      )}
      <SubmissionRecovery submissionStatus={submissionStatus} submitError={submitError} onRetry={onRetry} payload={payload} />
    </section>
  );
}

function ResultsScreen({ student, rawScore, percentage, answers, marked, filter, setFilter, questions, imageErrors, setImageErrors, submissionStatus, submitError, onRetry, payload }: {
  student: StudentInfo;
  rawScore: number;
  percentage: number;
  answers: AnswerMap;
  marked: MarkedMap;
  filter: FilterMode;
  setFilter: (filter: FilterMode) => void;
  questions: ExamQuestion[];
  imageErrors: Record<string, boolean>;
  setImageErrors: Dispatch<SetStateAction<Record<string, boolean>>>;
  submissionStatus: SubmissionStatus;
  submitError: string | null;
  onRetry: () => void;
  payload: SubmissionPayload | null;
}) {
  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
        <h2 className="text-2xl font-semibold text-gray-950">MCQ Answers and Explanations</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <SummaryCard label="Student" value={student.name || "—"} />
          <SummaryCard label="Group" value={student.groupName || "—"} />
          <SummaryCard label="Telegram" value={student.telegram || "—"} />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <SummaryCard label="Raw MCQ score" value={`${rawScore}/${exam.questions.length}`} />
          <SummaryCard label="Percentage" value={`${percentage}%`} />
        </div>
        <SubmissionRecovery submissionStatus={submissionStatus} submitError={submitError} onRetry={onRetry} payload={payload} />
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="font-semibold text-gray-900">Review filter</div>
          <div className="flex flex-wrap gap-2">
            <FilterButton active={filter === "all"} onClick={() => setFilter("all")}>All questions</FilterButton>
            <FilterButton active={filter === "incorrect"} onClick={() => setFilter("incorrect")}>Incorrect only</FilterButton>
            <FilterButton active={filter === "marked"} onClick={() => setFilter("marked")}>Marked only</FilterButton>
          </div>
        </div>
      </div>

      {questions.map((question) => {
        const studentAnswer = answers[question.id];
        const correct = studentAnswer === question.correctAnswer;
        return (
          <article key={question.id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="mb-4 flex flex-col gap-3 border-b border-gray-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 font-bold text-gray-800">{question.number}</div>
                <div>
                  <div className="font-semibold text-gray-950">Question {question.number}</div>
                  <div className="text-sm text-gray-600">{marked[question.id] ? "Marked for review" : "Not marked"}</div>
                </div>
              </div>
              <div className={cx("rounded-full px-3 py-1 text-sm font-bold", correct ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800")}>{correct ? "Correct" : "Incorrect"}</div>
            </div>

            <QuestionText question={question} imageErrors={imageErrors} setImageErrors={setImageErrors} />

            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
                <div className="text-sm font-semibold uppercase tracking-wide text-gray-500">Student answer</div>
                <div className="mt-1 text-lg font-bold text-gray-950">{studentAnswer ?? "No answer"}</div>
              </div>
              <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4">
                <div className="text-sm font-semibold uppercase tracking-wide text-blue-700">Correct answer</div>
                <div className="mt-1 text-lg font-bold text-blue-950">{question.correctAnswer}</div>
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-gray-200 bg-white p-4">
              <div className="text-sm font-semibold uppercase tracking-wide text-gray-500">Explanation</div>
              <p className="mt-2 text-base leading-7 text-gray-800">{question.explanation}</p>
            </div>
          </article>
        );
      })}

      {questions.length === 0 && <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-gray-600">No questions match this filter.</div>}
    </section>
  );
}

function FilterButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cx("focus-ring rounded-xl border px-4 py-2 text-sm font-semibold", active ? "border-blue-700 bg-blue-700 text-white" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50")}>{children}</button>
  );
}
