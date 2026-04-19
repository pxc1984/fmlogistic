import { useEffect, useMemo, useRef, useState } from 'react';

type TimeUnit = 'day' | 'week' | 'month' | 'quarter';
type ItemStatus = 'draft' | 'open' | 'closed';

type RoadmapItem = {
  id: number;
  title: string;
  status: ItemStatus;
  start: string;
  end: string;
  assignee?: string;
  milestone?: string;
};

type RoadmapData = {
  startDate: string;
  timeUnit: TimeUnit;
  items: RoadmapItem[];
};

const unitLabels: Record<TimeUnit, string> = {
  day: 'Day',
  week: 'Week',
  month: 'Month',
  quarter: 'Quarter',
};

const unitWidths: Record<TimeUnit, number> = {
  day: 76,
  week: 120,
  month: 160,
  quarter: 220,
};

const itemColors: Record<ItemStatus, string> = {
  draft: '#e9ecef',
  open: '#0969da',
  closed: '#8250df',
};

const statusText: Record<ItemStatus, string> = {
  draft: 'Draft',
  open: 'Open',
  closed: 'Closed',
};

function parseDate(value: string) {
  return new Date(`${value}T00:00:00`);
}

function startOfWeek(date: Date) {
  const d = new Date(date);
  const day = d.getDay() || 7;
  d.setDate(d.getDate() - day + 1);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function addMonths(date: Date, months: number) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

function addQuarters(date: Date, quarters: number) {
  return addMonths(date, quarters * 3);
}

function formatUnitLabel(date: Date, unit: TimeUnit) {
  if (unit === 'day') {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  if (unit === 'week') {
    const end = addDays(date, 6);
    return `${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  }
  if (unit === 'month') {
    return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  }
  const quarter = Math.floor(date.getMonth() / 3) + 1;
  return `Q${quarter} ${date.getFullYear()}`;
}

function sameQuarter(a: Date, b: Date) {
  return Math.floor(a.getMonth() / 3) === Math.floor(b.getMonth() / 3) && a.getFullYear() === b.getFullYear();
}

function getUnitStart(date: Date, unit: TimeUnit) {
  if (unit === 'day') return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  if (unit === 'week') return startOfWeek(date);
  if (unit === 'month') return new Date(date.getFullYear(), date.getMonth(), 1);
  return new Date(date.getFullYear(), Math.floor(date.getMonth() / 3) * 3, 1);
}

function addUnit(date: Date, unit: TimeUnit, count: number) {
  if (unit === 'day') return addDays(date, count);
  if (unit === 'week') return addDays(date, 7 * count);
  if (unit === 'month') return addMonths(date, count);
  return addQuarters(date, count);
}

function unitsBetween(start: Date, end: Date, unit: TimeUnit) {
  if (unit === 'day') return Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  if (unit === 'week') return Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 7));
  if (unit === 'month') {
    return (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth()) + 1;
  }
  return ((end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth())) / 3 + 1;
}

function unitIndex(date: Date, start: Date, unit: TimeUnit) {
  if (unit === 'day') return Math.floor((date.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  if (unit === 'week') return Math.floor((date.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 7));
  if (unit === 'month') return (date.getFullYear() - start.getFullYear()) * 12 + (date.getMonth() - start.getMonth());
  return Math.floor(((date.getFullYear() - start.getFullYear()) * 12 + (date.getMonth() - start.getMonth())) / 3);
}

export default function App() {
  const [data, setData] = useState<RoadmapData | null>(null);
  const [timeUnit, setTimeUnit] = useState<TimeUnit>('day');
  const [selectedItem, setSelectedItem] = useState<RoadmapItem | null>(null);
  const [query, setQuery] = useState('');
  const timelineRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetch('/roadmap-data.json')
      .then((res) => res.json())
      .then((json: RoadmapData) => {
        setData(json);
        setTimeUnit('day');
        setSelectedItem(json.items[0] ?? null);
      })
      .catch(() => setData(null));
  }, []);

  const visible = useMemo(() => {
    if (!data) return null;

    const items = data.items.filter((item) => item.title.toLowerCase().includes(query.toLowerCase()));
    const starts = items.map((item) => parseDate(item.start));
    const ends = items.map((item) => parseDate(item.end));

    const minDate = starts.length ? new Date(Math.min(...starts.map((d) => d.getTime()))) : parseDate(data.startDate);
    const maxDate = ends.length ? new Date(Math.max(...ends.map((d) => d.getTime()))) : parseDate(data.startDate);
    const rangeStart = getUnitStart(minDate, timeUnit);
    const rangeEnd = addUnit(getUnitStart(maxDate, timeUnit), timeUnit, 1);

    const totalUnits = Math.max(1, unitsBetween(rangeStart, rangeEnd, timeUnit));
    const width = totalUnits * unitWidths[timeUnit];
    const unitCount = Math.max(1, totalUnits);

    const columns = Array.from({ length: unitCount }, (_, index) => {
      const date = addUnit(rangeStart, timeUnit, index);
      return { index, date, label: formatUnitLabel(date, timeUnit) };
    });

    const bars = items.map((item) => {
      const start = parseDate(item.start);
      const end = parseDate(item.end);
      const leftUnits = Math.max(0, unitIndex(start, rangeStart, timeUnit));
      const rightUnits = Math.max(leftUnits + 1, unitIndex(end, rangeStart, timeUnit) + 1);
      const left = leftUnits * unitWidths[timeUnit];
      const barWidth = Math.max(unitWidths[timeUnit] * 0.6, (rightUnits - leftUnits) * unitWidths[timeUnit] - 8);
      return { item, left, barWidth, start, end };
    });

    return { items, columns, bars, width, rangeStart, rangeEnd };
  }, [data, query, timeUnit]);

  const scrollToToday = () => {
    const el = timelineRef.current;
    if (!el || !visible) return;

    const today = new Date();
    const todayUnit = getUnitStart(today, timeUnit);
    const offset = unitIndex(todayUnit, visible.rangeStart, timeUnit) * unitWidths[timeUnit];
    el.scrollTo({ left: Math.max(0, offset - 220), behavior: 'smooth' });
  };

  if (!data || !visible) {
    return (
      <div className="roadmap-container roadmap-loading">
        <div className="loading-card">Loading roadmap-data.json...</div>
      </div>
    );
  }

  return (
    <div className="roadmap-container">
      <header className="roadmap-header">
        <div>
          <h1>Roadmap</h1>
          <p>Static GitHub Projects style roadmap loaded from local JSON.</p>
        </div>

        <div className="header-controls">
          <div className="segmented">
            {(['day', 'week', 'month', 'quarter'] as TimeUnit[]).map((unit) => (
              <button key={unit} className={timeUnit === unit ? 'active' : ''} onClick={() => setTimeUnit(unit)}>
                {unitLabels[unit]}
              </button>
            ))}
          </div>
          <button className="today-btn" onClick={scrollToToday}>Today</button>
        </div>
      </header>

      <div className="roadmap-body">
        <aside className="sidebar">
          <div className="sidebar-search">
            <input id="roadmap-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search items..." />
          </div>

          <div className="sidebar-list">
            {visible.items.map((item) => (
              <button
                key={item.id}
                className={`sidebar-row ${selectedItem?.id === item.id ? 'selected' : ''}`}
                onClick={() => setSelectedItem(item)}
                title={`${item.title} | ${item.start} - ${item.end} | ${statusText[item.status]}`}
              >
                <span className={`status-dot ${item.status}`} />
                <span className="sidebar-row__title">{item.title}</span>
                <span className="sidebar-row__meta">{item.milestone ?? ''}</span>
              </button>
            ))}
          </div>
        </aside>

        <section className="timeline-wrap" ref={timelineRef}>
          <div className="timeline-headers" style={{ width: visible.width }}>
            {visible.columns.map((column, index) => {
              const isToday = getUnitStart(new Date(), timeUnit).getTime() === column.date.getTime();
              return (
                <div key={index} className={`timeline-header-cell ${isToday ? 'today' : ''}`} style={{ width: unitWidths[timeUnit] }}>
                  <strong>{column.label}</strong>
                  <span>{column.date.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' })}</span>
                </div>
              );
            })}
          </div>

          <div className="timeline-grid" style={{ width: visible.width }}>
            {visible.columns.map((column, index) => (
              <div key={index} className="timeline-grid-cell" style={{ width: unitWidths[timeUnit] }} />
            ))}
            {visible.items.map((item, rowIndex) => {
              const bar = visible.bars.find((entry) => entry.item.id === item.id);
              if (!bar) return null;
              return (
                <div key={item.id} className="timeline-row" style={{ top: rowIndex * 48 }}>
                  <button
                    className={`bar status-${item.status} ${selectedItem?.id === item.id ? 'selected' : ''}`}
                    style={{
                      left: bar.left,
                      width: bar.barWidth,
                      background: itemColors[item.status],
                    }}
                    title={`${item.title} | ${item.start} → ${item.end} | ${statusText[item.status]}`}
                    onClick={() => setSelectedItem(item)}
                  >
                    <span>{item.title}</span>
                    <small>
                      {item.start} - {item.end}
                      {item.milestone ? ` • ${item.milestone}` : ''}
                    </small>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {selectedItem && (
        <aside className="details-panel">
          <div className="details-head">
            <div>
              <p className="eyebrow">Selected item</p>
              <h2>{selectedItem.title}</h2>
            </div>
            <span className={`status-pill ${selectedItem.status}`}>{statusText[selectedItem.status]}</span>
          </div>
          <div className="details-grid">
            <div><span>Start</span><strong>{selectedItem.start}</strong></div>
            <div><span>End</span><strong>{selectedItem.end}</strong></div>
            <div><span>Assignee</span><strong>{selectedItem.assignee ?? 'None'}</strong></div>
            <div><span>Milestone</span><strong>{selectedItem.milestone ?? 'None'}</strong></div>
          </div>
          <p className="details-note">
            Data source: local JSON file. No backend, no authentication, no live GitHub API.
          </p>
        </aside>
      )}
    </div>
  );
}
