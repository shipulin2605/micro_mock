export type OptionLabel = "A" | "B" | "C" | "D" | "E";

export type ExamOption = {
  label: OptionLabel;
  text: string;
};

export type ExamQuestion = {
  id: string;
  number: number;
  text: string;
  image: string | null;
  options: ExamOption[];
  correctAnswer: OptionLabel;
  explanation: string;
};

export type ExamData = {
  examId: string;
  title: string;
  durationMinutes: number;
  breakMinutes: number;
  frqMinutes: number;
  questions: ExamQuestion[];
};

export type StudentInfo = {
  name: string;
  groupName: string;
  telegram: string;
};

export type AnswerMap = Record<string, OptionLabel>;
export type MarkedMap = Record<string, boolean>;
export type EliminatedMap = Record<string, OptionLabel[]>;

export type SubmissionPayload = {
  exam_id: string;
  student_name: string;
  group_name: string;
  telegram: string;
  raw_score: number;
  total_questions: number;
  percentage: number;
  answers_json: AnswerMap;
  marked_questions_json: string[];
  eliminated_options_json: EliminatedMap;
  time_spent_seconds: number;
  submitted_at: string;
  submission_status: "submitted" | "pending" | "failed";
};
