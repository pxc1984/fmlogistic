export type AnalystId = 'ana' | 'bor' | 'chr' | 'den';

export type ProjectId = 'copacking' | 'smart-pallet';

export type Task = {
  id: string;
  projectId: ProjectId;
  dayStart: number;
  dayEnd: number;
  title: string;
  summary: string;
  deliverables: string[];
  blockers: string[];
  dependencies: string[];
  analystId: AnalystId | null;
  priority: 'high' | 'medium' | 'low';
  status: 'planned' | 'in-progress' | 'done';
  tags: string[];
  kpis: string[];
};

export type Project = {
  id: ProjectId;
  title: string;
  subtitle: string;
  outcome: string;
  risks: string[];
};

export type Analyst = {
  id: AnalystId;
  name: string;
  role: string;
  focus: string;
};
