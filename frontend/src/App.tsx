import { useEffect, useMemo, useRef, useState } from 'react';

type TimeUnit = 'day' | 'week' | 'month' | 'quarter';
type ItemStatus = 'draft' | 'open' | 'closed';
type ThemeMode = 'system' | 'light' | 'dark';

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

type AnalystColor = {
  id: string;
  name: string;
  color: string;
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

const statusText: Record<ItemStatus, string> = {
  draft: 'Draft',
  open: 'Open',
  closed: 'Closed',
};

const fallbackItemColor = '#8c959f';
const headerHeight = 70;
const rowHeight = 48;
const themeStorageKey = 'roadmap-theme-mode';
const assetBaseUrl = import.meta.env.BASE_URL;

function readStoredThemeMode(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  try {
    const stored = window.localStorage.getItem(themeStorageKey);
    return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system';
  } catch {
    return 'system';
  }
}

function writeStoredThemeMode(mode: ThemeMode) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(themeStorageKey, mode);
  } catch {
    // Ignore storage failures and keep runtime state working.
  }
}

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

function fractionalUnitIndex(date: Date, start: Date, unit: TimeUnit) {
  const currentUnitStart = getUnitStart(date, unit);
  const nextUnitStart = addUnit(currentUnitStart, unit, 1);
  const wholeIndex = unitIndex(currentUnitStart, start, unit);
  const progress = (date.getTime() - currentUnitStart.getTime()) / (nextUnitStart.getTime() - currentUnitStart.getTime());
  return wholeIndex + Math.min(Math.max(progress, 0), 1);
}

export default function App() {
  const [data, setData] = useState<RoadmapData | null>(null);
  const [analystColors, setAnalystColors] = useState<AnalystColor[]>([]);
  const [timeUnit, setTimeUnit] = useState<TimeUnit>('day');
  const [selectedItem, setSelectedItem] = useState<RoadmapItem | null>(null);
  const [query, setQuery] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => readStoredThemeMode());
  const [systemPrefersDark, setSystemPrefersDark] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const sidebarListRef = useRef<HTMLDivElement | null>(null);
  const syncScrollRef = useRef<null | 'timeline' | 'sidebar'>(null);

  useEffect(() => {
    Promise.all([
      fetch(`${assetBaseUrl}roadmap-data.json`).then((res) => res.json()),
      fetch(`${assetBaseUrl}analysts.json`).then((res) => res.json()),
    ])
      .then(([roadmapJson, analystsJson]: [RoadmapData, AnalystColor[]]) => {
        setData(roadmapJson);
        setAnalystColors(analystsJson);
        setTimeUnit('day');
        setSelectedItem(roadmapJson.items[0] ?? null);
      })
      .catch(() => {
        setData(null);
        setAnalystColors([]);
      });
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => setSystemPrefersDark(event.matches);
    setSystemPrefersDark(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme = themeMode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : themeMode;

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.style.colorScheme = resolvedTheme;
    writeStoredThemeMode(themeMode);
  }, [resolvedTheme, themeMode]);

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
      const color = analystColors.find((entry) => entry.id === item.assignee)?.color ?? fallbackItemColor;
      return { item, left, barWidth, start, end, color };
    });

    const height = Math.max(rowHeight, items.length * rowHeight);

    return { items, columns, bars, width, rangeStart, rangeEnd, height };
  }, [analystColors, data, query, timeUnit]);

  const todayLineLeft = useMemo(() => {
    if (!visible) return null;
    const position = fractionalUnitIndex(now, visible.rangeStart, timeUnit) * unitWidths[timeUnit];
    if (position < 0 || position > visible.width) return null;
    return position;
  }, [now, timeUnit, visible]);

  const scrollToToday = () => {
    const el = timelineRef.current;
    if (!el || !visible) return;

    const offset = fractionalUnitIndex(now, visible.rangeStart, timeUnit) * unitWidths[timeUnit];
    el.scrollTo({ left: Math.max(0, offset - 220), behavior: 'smooth' });
  };

  const syncTimelineScroll = () => {
    if (syncScrollRef.current === 'sidebar') return;
    syncScrollRef.current = 'timeline';
    if (timelineRef.current && sidebarListRef.current) {
      sidebarListRef.current.scrollTop = timelineRef.current.scrollTop;
    }
    window.requestAnimationFrame(() => {
      syncScrollRef.current = null;
    });
  };

  const syncSidebarScroll = () => {
    if (syncScrollRef.current === 'timeline') return;
    syncScrollRef.current = 'sidebar';
    if (timelineRef.current && sidebarListRef.current) {
      timelineRef.current.scrollTop = sidebarListRef.current.scrollTop;
    }
    window.requestAnimationFrame(() => {
      syncScrollRef.current = null;
    });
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
          <h1>FM Logistics</h1>
        </div>

        <div className="header-controls">
          <div className="segmented theme-switcher">
            {(['system', 'dark', 'light'] as ThemeMode[]).map((mode) => (
              <button key={mode} className={themeMode === mode ? 'active' : ''} onClick={() => setThemeMode(mode)}>
                {mode === 'system' ? 'System' : mode === 'dark' ? 'Dark' : 'Light'}
              </button>
            ))}
          </div>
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

          <div className="sidebar-list" ref={sidebarListRef} onScroll={syncSidebarScroll}>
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

        <section className="timeline-wrap" ref={timelineRef} onScroll={syncTimelineScroll}>
          <div className="timeline-overlay" style={{ width: visible.width, height: visible.height + headerHeight }}>
            {todayLineLeft !== null ? (
              <div className="timeline-today-line" style={{ left: todayLineLeft }} />
            ) : null}
          </div>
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

          <div className="timeline-grid" style={{ width: visible.width, height: visible.height }}>
            {visible.columns.map((column, index) => (
              <div key={index} className="timeline-grid-cell" style={{ width: unitWidths[timeUnit], height: visible.height }} />
            ))}
            {visible.items.map((item, rowIndex) => {
              const bar = visible.bars.find((entry) => entry.item.id === item.id);
              if (!bar) return null;
              return (
                <div key={item.id} className="timeline-row" style={{ top: rowIndex * rowHeight }}>
                  <button
                    className={`bar status-${item.status} ${selectedItem?.id === item.id ? 'selected' : ''}`}
                    style={{
                      left: bar.left,
                      width: bar.barWidth,
                      background: bar.color,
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
          <button className="details-close details-close--corner" onClick={() => setSelectedItem(null)} aria-label="Close selected item preview">
            X
          </button>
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
