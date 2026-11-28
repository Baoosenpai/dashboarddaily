import type { ExamCountdownSnapshot } from '@/lib/domain/contracts';
import type { ExamItem } from '@/lib/schemas/widgets';

export const VN_EXAM_PRESETS: readonly ExamItem[] = [
  {
    id: 'preset-dgnl-2027',
    title: 'Đánh giá năng lực ĐHQG 2027 (Đợt 1)',
    targetIso: '2027-03-28T08:00:00+07:00',
    note: 'Giờ thi dự kiến theo múi giờ Việt Nam (+07:00)',
  },
  {
    id: 'preset-thpt-2027',
    title: 'Kỳ thi Tốt nghiệp THPT 2027',
    targetIso: '2027-06-26T07:30:00+07:00',
    note: 'Môn Ngữ văn — Giờ làm bài chính thức (+07:00)',
  },
];

export function computeExamCountdown(
  exam: ExamItem,
  nowMs: number = Date.now(),
): ExamCountdownSnapshot {
  const targetMs = Date.parse(exam.targetIso);
  const diff = Number.isFinite(targetMs) ? targetMs - nowMs : 0;
  const isPast = diff < 0;
  const totalSeconds = Math.floor(Math.abs(diff) / 1000);

  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    id: exam.id,
    title: exam.title,
    targetIso: exam.targetIso,
    note: exam.note,
    isPast,
    days,
    hours,
    minutes,
    seconds,
    totalMsRemaining: diff,
  };
}
