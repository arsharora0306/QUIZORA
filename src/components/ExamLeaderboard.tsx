import { Trophy } from 'lucide-react'
import type { ExamAttemptRow } from '../types/database'

export interface LeaderboardEntry {
  attempt: ExamAttemptRow
  score: number
  maxScore: number
  percentage: number
  accuracy: number
}

export function ExamLeaderboard({
  entries,
}: {
  entries: LeaderboardEntry[]
}) {
  const ranked = [...entries]
    .filter((item) => item.attempt.status !== 'in_progress')
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy
      const aTime = a.attempt.submitted_at
        ? new Date(a.attempt.submitted_at).getTime()
        : Number.MAX_SAFE_INTEGER
      const bTime = b.attempt.submitted_at
        ? new Date(b.attempt.submitted_at).getTime()
        : Number.MAX_SAFE_INTEGER
      return aTime - bTime
    })

  return (
    <section
      aria-label="Exam leaderboard"
      className="rounded-2xl border border-slate-blue bg-deep-blue p-6"
    >
      <div className="mb-4 flex items-center gap-2">
        <Trophy className="h-4 w-4 text-coral" />
        <h2 className="text-base font-semibold text-warm-white">
          Exam Leaderboard ({ranked.length})
        </h2>
      </div>

      {ranked.length === 0 ? (
        <p className="py-6 text-center text-xs text-steel-blue">
          No submitted attempts available for ranking yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-blue/70 text-steel-blue">
                <th className="py-2 pr-3 font-semibold">Rank</th>
                <th className="py-2 pr-3 font-semibold">Student</th>
                <th className="py-2 pr-3 font-semibold">ID</th>
                <th className="py-2 pr-3 font-semibold">Score</th>
                <th className="py-2 pr-3 font-semibold">%</th>
                <th className="py-2 font-semibold">Accuracy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-blue/40">
              {ranked.map((item, idx) => (
                <tr key={item.attempt.id} className="text-warm-white">
                  <td className="py-2.5 pr-3 font-mono font-bold text-coral">
                    #{idx + 1}
                  </td>
                  <td className="py-2.5 pr-3 font-medium">
                    {item.attempt.student_name}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-steel-blue">
                    {item.attempt.student_identifier}
                  </td>
                  <td className="py-2.5 pr-3 font-semibold">
                    {item.score} / {item.maxScore}
                  </td>
                  <td className="py-2.5 pr-3">{item.percentage}%</td>
                  <td className="py-2.5">{item.accuracy}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
