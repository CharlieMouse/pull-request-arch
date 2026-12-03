export type FileStatus = 'M' | 'A' | 'U' | 'D' | 'R';

export interface FileBadge {
  path: string;
  label?: string;
  status: FileStatus;
}

export interface NodeComment {
  id: string;
  author: string;
  text: string;
  timestamp: string;
}

export interface PlanNode {
  id: string;
  title: string;
  description?: string;
  status?: 'existing' | 'proposed';
  fileBadges?: FileBadge[];
  comments?: NodeComment[];
  children?: PlanNode[];
}

export interface PlanEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface PlanDoc {
  title: string;
  nodes: PlanNode[];
  edges: PlanEdge[];
}

export type ChecklistVerdict = 'pending' | 'yes' | 'no';

export interface ReviewCriterion {
  id: string;
  label: string;
  description?: string;
  verdict: ChecklistVerdict;
  explanation?: string;
}

export interface ToolCallLog {
  id: string;
  name: string;
  status: 'running' | 'done' | 'error';
  summary?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: ToolCallLog[];
  timestamp: string;
}

export interface PullRequestSummary {
  number: number;
  title: string;
  author: string;
  state: string;
  headRef: string;
  baseRef: string;
  url: string;
  updatedAt: string;
}

export interface FileDiff {
  path: string;
  status: FileStatus;
  patch: string;
  additions?: number;
  deletions?: number;
}

export interface CheckRunSummary {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  htmlUrl: string;
}

export interface Workspace {
  id: string;
  name: string;
  kind: 'self' | 'pr' | 'repo';
  repo?: string;
  prNumber?: number;
  prTitle?: string;
  worktreePath: string;
  status: 'ready' | 'preparing' | 'error';
  error?: string;
  planDoc: PlanDoc;
  checklist: ReviewCriterion[];
  checkRuns?: CheckRunSummary[];
  messages: ChatMessage[];
  createdAt: string;
}

export interface AppSettings {
  hasGeminiKey: boolean;
  hasGithubToken: boolean;
  geminiModel: string;
  repos: string[];
  selectedRepo: string;
}
