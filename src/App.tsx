import { useEffect, useMemo, useState } from 'react';
import { analysts, projects, tasks } from './config/roadmap';
import type { AnalystId, Task } from './types';

const dayCount = 10;

function dayLabel(day: number) {
  return `Д${day}`;
}

function formatNowLine() {
  return new Date().toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
}

export default function App() {
  const [selectedTaskId, setSelectedTaskId] = useState(tasks[0]?.id ?? '');
  const [now, setNow] = useState(() => new Date());
  const [configText, setConfigText] = useState(() => JSON.stringify(tasks, null, 2));

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const selectedTask = useMemo(() => tasks.find((task) => task.id === selectedTaskId) ?? tasks[0], [selectedTaskId]);

  const currentDayFraction = useMemo(() => {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const msSinceMidnight = now.getTime() - start.getTime();
    const dayProgress = msSinceMidnight / (24 * 60 * 60 * 1000);
    return 1 + dayProgress * (dayCount - 1);
  }, [now]);

  const analytics = useMemo(() => {
    return analysts.map((analyst) => {
      const assigned = tasks.filter((task) => task.analystId === analyst.id);
      const blockers = assigned.flatMap((task) => task.blockers);
      return { analyst, assigned, blockers };
    });
  }, []);

  return (
    <div className="app-shell">
      <header className="hero">
        <div>
          <p className="eyebrow">FM Logistic · 10-day analysis roadmap</p>
          <h1>Аналитическая схема с роадмапом, блокерами и назначением задач</h1>
          <p className="lede">
            Два трека: цифровая система управления копакингом и smart pallet / sensor tracking. Визуализация статична по структуре,
            но линия текущего времени обновляется в реальном времени.
          </p>
        </div>
        <div className="hero-card">
          <div className="hero-card__row"><span>Сегодня</span><strong>{formatNowLine()}</strong></div>
          <div className="hero-card__row"><span>Текущая позиция</span><strong>{currentDayFraction.toFixed(2)} / 10 дней</strong></div>
          <div className="hero-card__row"><span>Аналитиков</span><strong>{analysts.length}</strong></div>
        </div>
      </header>

      <section className="timeline-panel">
        <div className="timeline-header">
          <h2>Roadmap timeline</h2>
          <p>Красная линия показывает текущий день и дробную часть дня по локальному времени.</p>
        </div>
        <div className="timeline-grid">
          {Array.from({ length: dayCount }, (_, idx) => idx + 1).map((day) => (
            <div key={day} className={`timeline-day ${Math.floor(currentDayFraction) === day ? 'active' : ''}`}>
              <span>{dayLabel(day)}</span>
            </div>
          ))}
          <div className="timeline-now" style={{ left: `${((currentDayFraction - 1) / (dayCount - 1)) * 100}%` }} />
        </div>
      </section>

      <section className="content-grid">
        <div className="streams">
          {projects.map((project) => {
            const projectTasks = tasks.filter((task) => task.projectId === project.id);
            return (
              <article key={project.id} className="stream-card">
                <h3>{project.title}</h3>
                <p className="muted">{project.subtitle}</p>
                <p>{project.outcome}</p>
                <div className="task-list">
                  {projectTasks.map((task) => (
                    <button key={task.id} className={`task-pill priority-${task.priority}`} onClick={() => setSelectedTaskId(task.id)}>
                      <span>{task.title}</span>
                      <small>{dayLabel(task.dayStart)}-{dayLabel(task.dayEnd)}</small>
                    </button>
                  ))}
                </div>
                <ul className="risk-list">
                  {project.risks.map((risk) => <li key={risk}>{risk}</li>)}
                </ul>
              </article>
            );
          })}
        </div>

        <aside className="detail-panel">
          {selectedTask && (
            <>
              <div className="detail-top">
                <div>
                  <p className="eyebrow">{projects.find((project) => project.id === selectedTask.projectId)?.title}</p>
                  <h2>{selectedTask.title}</h2>
                  <p>{selectedTask.summary}</p>
                </div>
                <label className="analyst-picker">
                  <span>Аналитик</span>
                  <select
                    value={selectedTask.analystId ?? ''}
                    onChange={() => {
                      // Static demo: config is edited via file, not persisted from UI.
                    }}
                  >
                    {analysts.map((analyst) => (
                      <option key={analyst.id} value={analyst.id}>{analyst.name}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="meta-grid">
                <div><span>Срок</span><strong>{dayLabel(selectedTask.dayStart)} - {dayLabel(selectedTask.dayEnd)}</strong></div>
                <div><span>Статус</span><strong>{selectedTask.status}</strong></div>
                <div><span>Приоритет</span><strong>{selectedTask.priority}</strong></div>
                <div><span>Зависимости</span><strong>{selectedTask.dependencies.length ? selectedTask.dependencies.join(', ') : 'нет'}</strong></div>
              </div>

              <div className="section-block">
                <h4>Deliverables</h4>
                <ul>{selectedTask.deliverables.map((item) => <li key={item}>{item}</li>)}</ul>
              </div>

              <div className="section-block">
                <h4>Blockers</h4>
                <ul>{selectedTask.blockers.map((item) => <li key={item}>{item}</li>)}</ul>
              </div>

              <div className="section-block">
                <h4>KPIs / tags</h4>
                <div className="tags">{[...selectedTask.kpis, ...selectedTask.tags].map((tag) => <span key={tag}>{tag}</span>)}</div>
              </div>
            </>
          )}
        </aside>
      </section>

      <section className="analytics-grid">
        {analytics.map(({ analyst, assigned, blockers }) => (
          <article key={analyst.id} className="analyst-card">
            <div className="analyst-header">
              <h3>{analyst.name}</h3>
              <span>{analyst.role}</span>
            </div>
            <p>{analyst.focus}</p>
            <div className="assigned">
              {assigned.map((task) => <span key={task.id}>{task.title}</span>)}
            </div>
            <div className="blocker-box">
              <strong>Риски / blockers</strong>
              <ul>{blockers.slice(0, 3).map((blocker) => <li key={blocker}>{blocker}</li>)}</ul>
            </div>
          </article>
        ))}
      </section>

      <section className="config-panel">
        <div className="timeline-header">
          <h2>Text config mode</h2>
          <p>Источник параметров хранится в `src/config/roadmap.ts`. Ниже показан JSON-слой для ручной правки структуры задач.</p>
        </div>
        <textarea value={configText} onChange={(e) => setConfigText(e.target.value)} spellCheck={false} />
      </section>
    </div>
  );
}
