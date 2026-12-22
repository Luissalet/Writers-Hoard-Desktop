import { useState, useCallback } from 'react';
import { Play, Settings } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import type { EngineComponentProps } from '@/engines/_types';
import EngineSpinner from '@/engines/_shared/components/EngineSpinner';
import { useWritingSessions, useWritingGoals, useWritingStats } from '../hooks';
import type { WritingGoal } from '../types';
import type { WritingSession } from '../types';
import SprintTimer from './SprintTimer';
import ProgressChart from './ProgressChart';
import GoalSetter from './GoalSetter';
import SessionCard from './SessionCard';
import SprintHistory from './SprintHistory';
import { getGoal } from '../operations';
import './stats.css';

// ============================================================================
// WritingStatsEngine
// ============================================================================

export default function WritingStatsEngine({ projectId }: EngineComponentProps) {
  const { t } = useTranslation();
  const {
    items: sessions,
    loading: sessionsLoading,
    addItem: addSession,
  } = useWritingSessions(projectId);

  const {
    items: goals,
    loading: goalsLoading,
    editItem: editGoal,
    addItem: addGoal,
  } = useWritingGoals(projectId);

  const stats = useWritingStats(sessions);

  const [sprintActive, setSprintActive] = useState(false);
  const [goalSettingOpen, setGoalSettingOpen] = useState(false);

  const dailyGoal = goals.find((g) => g.type === 'daily' && g.active);
  const projectGoal = goals.find((g) => g.type === 'project' && g.active);
  const deadlineGoal = goals.find((g) => g.type === 'deadline' && g.active);

  const handleSprintComplete = useCallback(
    async (session: WritingSession) => {
      await addSession(session);
      setSprintActive(false);
    },
    [addSession]
  );

  const handleGoalSave = useCallback(
    async (goal: WritingGoal) => {
      if (await getGoal(goal.id)) {
        // Update existing
        await editGoal(goal.id, goal);
      } else {
        // Create new
        await addGoal(goal);
      }
    },
    [addGoal, editGoal]
  );

  const loading = sessionsLoading || goalsLoading;

  if (loading) return <EngineSpinner />;

  // Upcoming deadline info
  const deadlineInfo = deadlineGoal
    ? (() => {
        const deadline = new Date(deadlineGoal.deadline + 'T23:59:59');
        const now = new Date();
        const rawDays = Math.floor((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        const daysLeft = rawDays === 0 ? 0 : rawDays;
        return { daysLeft, target: deadlineGoal.targetWords };
      })()
    : null;

  const recentSessions = sessions.slice(0, 5);
  const dailyGoalTarget = dailyGoal?.targetWords || 0;
  const todayProgress = dailyGoalTarget > 0 ? (stats.todayWords / dailyGoalTarget) * 100 : 0;

  const spent = [stats.todayTime >= 3600 ? `${Math.floor(stats.todayTime / 3600)} h` : '', `${Math.floor((stats.todayTime % 3600) / 60)} min`].filter(Boolean).join(' ');

  return (
    <div className="wh-stats">
      <header className="wh-stats-today">
        <p>
          <strong>{stats.todayWords.toLocaleString()}</strong> {t('stats.wordsWrittenToday').toLocaleLowerCase()}
        </p>
        <dl>
          {dailyGoalTarget > 0 && <div><dt>{t('stats.goal')}</dt><dd>{dailyGoalTarget.toLocaleString()}, {Math.min(100, Math.round(todayProgress))} %</dd></div>}
          <div><dt>{t('stats.timeSpent')}</dt><dd>{spent}</dd></div>
          <div><dt>{t('stats.streak')}</dt><dd>{stats.streak}</dd></div>
        </dl>
        <div className="wh-stats-acts">
          <button type="button" onClick={() => setGoalSettingOpen(true)} className="h-btn"><Settings size={15} aria-hidden="true" />{t('stats.goals')}</button>
          <button type="button" onClick={() => setSprintActive(true)} className="h-btn h-btn-1"><Play size={14} aria-hidden="true" />{t('stats.startSprint')}</button>
        </div>
        {dailyGoalTarget > 0 && <div className="wh-stats-bar"><i style={{ width: `${Math.min(100, todayProgress)}%` }} /></div>}
      </header>

      {sprintActive && (
        <section>
          <h2>{t('stats.focusSession')}</h2>
          <SprintTimer projectId={projectId} onComplete={handleSprintComplete} onCancel={() => setSprintActive(false)} />
        </section>
      )}

      <section>
        <h2>{t('stats.last7Days')}</h2>
        <ProgressChart stats={stats} dailyGoal={dailyGoalTarget} />
        {(projectGoal || deadlineGoal) && (
          <dl className="wh-stats-goals">
            {projectGoal && <div><dt>{t('stats.projectGoal')}</dt><dd>
              {t('stats.goalCard.progress').replace('{current}', stats.totalWords.toLocaleString()).replace('{target}', projectGoal.targetWords.toLocaleString())}, {Math.round((stats.totalWords / projectGoal.targetWords) * 100)} %
            </dd></div>}
            {deadlineGoal && deadlineInfo && <div><dt>{t('stats.deadlineGoal')}</dt><dd>
              {t('stats.goalCard.wordsBy').replace('{target}', deadlineGoal.targetWords.toLocaleString()).replace('{date}', new Date(deadlineGoal.deadline + 'T00:00:00').toLocaleDateString())}, {(deadlineInfo.daysLeft > 0
                ? t('stats.goalCard.daysLeft').replace('{count}', String(deadlineInfo.daysLeft))
                : deadlineInfo.daysLeft === 0 ? t('stats.goalCard.dueToday') : t('stats.goalCard.daysOverdue').replace('{count}', String(Math.abs(deadlineInfo.daysLeft)))).toLocaleLowerCase()}
            </dd></div>}
          </dl>
        )}
      </section>

      {/* =====================================================================
          SECTION 4: RECENT SESSIONS
          ===================================================================== */}
      {recentSessions.length > 0 && (
        <section>
          <h2>{t('stats.recentSessions')}</h2>
          {recentSessions.map((session) => (
            <SessionCard key={session.id} session={session} />
          ))}
        </section>
      )}

      {/* =====================================================================
          SECTION 5: SPRINT LOG
          Timed sprints started from the manuscript editor. They are kept in
          the settings store rather than `writingSessions`, because the words
          they measure are already counted for the day by the editor itself —
          filing them as sessions too would count every sprint twice.
          ===================================================================== */}
      <SprintHistory projectId={projectId} />

      {/* =====================================================================
          Goal Setter Modal
          ===================================================================== */}
      {goalSettingOpen && (
        <GoalSetter
          goals={goals}
          projectId={projectId}
          onSave={handleGoalSave}
          onClose={() => setGoalSettingOpen(false)}
        />
      )}
    </div>
  );
}
