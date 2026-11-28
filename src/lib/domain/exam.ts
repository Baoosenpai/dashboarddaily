// Pre-worktree bootstrap stub — full implementation in Worktree A (Task A3)
import type { ExamCountdownSnapshot } from '@/lib/domain/contracts';
import type { ExamItem } from '@/lib/schemas/widgets';

export const VN_EXAM_PRESETS: readonly ExamItem[] = [];

export function computeExamCountdown(
  exam: ExamItem,
  nowMs: number = Date.now(),
): ExamCountdownSnapshot {
  const targetMs = Date.parse(exam.targetIso);
  const diff = Number.isFinite(targetMs) ? targetMs - nowMs : 0;
  const isPast = diff < 0;
  const absSec = Math.floor(Math.abs(diff) / 1000);
  return {
    id: exam.id,
    title: exam.title,
    targetIso: exam.targetIso,
    note: exam.note,
    isPast,
    days: Math.floor(absSec / 86400),
    hours: Math.floor((absSec % 86400) / 3600),
    minutes: Math.floor((absSec % 3600) / 60),
    seconds: absSec % 60,
    totalMsRemaining: diff,
  };
}
