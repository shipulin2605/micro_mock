import type { AnswerMap, EliminatedMap, MarkedMap, OptionLabel, SubmissionPayload, StudentInfo } from "./examTypes";
import { examData } from "@/data/examData";

export const STORAGE_KEY = `exam:${examData.examId}:state:v1`;
export const PENDING_SUBMISSION_KEY = `exam:${examData.examId}:pending-submission:v1`;

export function formatTimer(ms: number) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
}

export function scoreAnswers(answers: AnswerMap) {
  return examData.questions.reduce((score, question) => {
    return answers[question.id] === question.correctAnswer ? score + 1 : score;
  }, 0);
}

export function answeredCount(answers: AnswerMap) {
  return examData.questions.filter((question) => Boolean(answers[question.id])).length;
}

export function markedQuestionIds(marked: MarkedMap) {
  return examData.questions.filter((question) => marked[question.id]).map((question) => question.id);
}

export function buildSubmissionPayload(params: {
  student: StudentInfo;
  answers: AnswerMap;
  marked: MarkedMap;
  eliminated: EliminatedMap;
  mcqStartedAt: number | null;
  submittedAtMs: number;
}): SubmissionPayload {
  const rawScore = scoreAnswers(params.answers);
  const totalQuestions = examData.questions.length;
  const percentage = Number(((rawScore / totalQuestions) * 100).toFixed(2));
  const timeSpentSeconds = params.mcqStartedAt
    ? Math.min(examData.durationMinutes * 60, Math.max(0, Math.round((params.submittedAtMs - params.mcqStartedAt) / 1000)))
    : examData.durationMinutes * 60;

  return {
    exam_id: examData.examId,
    student_name: params.student.name.trim(),
    group_name: params.student.groupName.trim(),
    telegram: params.student.telegram.trim(),
    raw_score: rawScore,
    total_questions: totalQuestions,
    percentage,
    answers_json: params.answers,
    marked_questions_json: markedQuestionIds(params.marked),
    eliminated_options_json: params.eliminated,
    time_spent_seconds: timeSpentSeconds,
    submitted_at: new Date(params.submittedAtMs).toISOString(),
    submission_status: "submitted"
  };
}

export function toggleEliminated(current: OptionLabel[] | undefined, label: OptionLabel): OptionLabel[] {
  const list = current ?? [];
  return list.includes(label) ? list.filter((item) => item !== label) : [...list, label];
}

export function downloadJson(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
