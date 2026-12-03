import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, REPO_ROOT } from './settings.js';
import {
  ChatMessage,
  ChecklistVerdict,
  NodeComment,
  PlanDoc,
  PlanNode,
  ReviewCriterion,
  Workspace,
} from './types.js';

const WORKSPACES_DIR = path.join(DATA_DIR, 'workspaces');

export const SELF_WORKSPACE_ID = 'self-review-assistant';

export const DEFAULT_CHECKLIST: ReviewCriterion[] = [
  {
    id: 'test-coverage',
    label: 'Has adequate test coverage',
    description: 'New behavior and edge cases are covered by unit or integration tests.',
    verdict: 'pending',
  },
  {
    id: 'security',
    label: 'No obvious security issues',
    description: 'Inputs are validated, no secrets exposed, no injection or unsafe patterns.',
    verdict: 'pending',
  },
  {
    id: 'code-style',
    label: 'Follows project code style',
    description: 'Clean modular structure, consistent naming, and strong typing.',
    verdict: 'pending',
  },
  {
    id: 'docs-comments',
    label: 'Docs/comments',
    description: 'Public APIs and non-obvious logic are clearly documented.',
    verdict: 'pending',
  },
];

export const DEFAULT_SELF_PLANDOC: PlanDoc = {
  title: 'Review Assistant Architecture',
  nodes: [
    {
      id: 'react-frontend',
      title: 'React Frontend',
      description: 'Vite + TypeScript SPA on localhost:3000',
      children: [
        {
          id: 'plan-pane',
          title: 'PlanPane & Graph Renderer',
          description: 'Interactive blueprint diagram with pan/zoom and file pills',
          fileBadges: [{ path: 'client/src/components/PlanPane.tsx', status: 'M' }],
        },
        {
          id: 'elk-engine',
          title: 'ELK Layout Engine',
          description: 'Hierarchical node & edge layout via elkjs',
          fileBadges: [{ path: 'client/src/utils/elkLayout.ts', status: 'M' }],
        },
        {
          id: 'drawer-ui',
          title: 'PR & Workspace Drawer',
          description: 'Repo selector, open PRs list, and Light/Dark mode toggle',
          fileBadges: [{ path: 'client/src/components/Drawer.tsx', status: 'M' }],
        },
        {
          id: 'chat-ui',
          title: 'Chat & Checklist UI',
          description: 'Agent chat stream, tool calls, and review checklist sidebar',
          fileBadges: [
            { path: 'client/src/components/ChatPanel.tsx', status: 'M' },
            { path: 'client/src/components/ReviewChecklistSidebar.tsx', status: 'M' },
          ],
        },
      ],
    },
    {
      id: 'node-backend',
      title: 'Node.js Backend',
      description: 'Express + WebSocket server on port 3001',
      children: [
        {
          id: 'ws-gateway',
          title: 'WebSocket Gateway',
          description: 'Real-time workspace, diagram, and chat sync',
          fileBadges: [{ path: 'server/src/WorkspaceServer.ts', status: 'M' }],
        },
        {
          id: 'workspaces-store',
          title: 'Workspaces & Worktrees',
          description: 'Persisted PlanDocs, checklists, and local git worktrees',
          fileBadges: [
            { path: 'server/src/workspaces.ts', status: 'M' },
            { path: 'server/src/worktree.ts', status: 'M' },
          ],
        },
        {
          id: 'agent-runner',
          title: 'Gemini Agent Runner',
          description: 'Function-calling loop with PlanDoc, diff, and self-edit tools',
          fileBadges: [{ path: 'server/src/agent.ts', status: 'M' }],
        },
      ],
    },
    {
      id: 'github-apis',
      title: 'GitHub APIs',
      description: 'Open PR list, diffs, and repository metadata',
      fileBadges: [{ path: 'server/src/github.ts', status: 'M' }],
    },
    {
      id: 'gemini-sdk',
      title: 'Gemini SDK',
      description: '@google/genai inference & tool calling',
    },
  ],
  edges: [
    { id: 'e1', source: 'react-frontend', target: 'node-backend', label: 'WebSocket' },
    { id: 'e2', source: 'workspaces-store', target: 'github-apis', label: 'fetches PRs' },
    { id: 'e3', source: 'agent-runner', target: 'gemini-sdk', label: 'inference' },
    { id: 'e4', source: 'plan-pane', target: 'elk-engine', label: 'layouts' },
  ],
};

function ensureDir(): void {
  fs.mkdirSync(WORKSPACES_DIR, { recursive: true });
}

function workspaceFile(id: string): string {
  return path.join(WORKSPACES_DIR, `${id}.json`);
}

export function saveWorkspace(ws: Workspace): void {
  ensureDir();
  fs.writeFileSync(workspaceFile(ws.id), JSON.stringify(ws, null, 2), 'utf-8');
}

export function loadWorkspace(id: string): Workspace | undefined {
  ensureDir();
  const file = workspaceFile(id);
  if (!fs.existsSync(file)) return undefined;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as Workspace;
  } catch {
    return undefined;
  }
}

export function ensureSelfWorkspace(): Workspace {
  const existing = loadWorkspace(SELF_WORKSPACE_ID);
  if (existing) {
    existing.worktreePath = REPO_ROOT;
    return existing;
  }
  const ws: Workspace = {
    id: SELF_WORKSPACE_ID,
    name: 'Build Review Assistant app',
    kind: 'self',
    worktreePath: REPO_ROOT,
    status: 'ready',
    planDoc: structuredClone(DEFAULT_SELF_PLANDOC),
    checklist: structuredClone(DEFAULT_CHECKLIST),
    messages: [
      {
        id: 'welcome-self',
        role: 'assistant',
        content:
          'This is the **self-modifying workspace** for Review Assistant. Ask me to explain any part of the architecture, propose a new feature on the diagram first, or implement changes directly into the app.',
        timestamp: new Date().toISOString(),
      },
    ],
    createdAt: new Date().toISOString(),
  };
  saveWorkspace(ws);
  return ws;
}

export function listWorkspaces(): Workspace[] {
  ensureDir();
  ensureSelfWorkspace();
  const files = fs.readdirSync(WORKSPACES_DIR).filter((f) => f.endsWith('.json'));
  const list: Workspace[] = [];
  for (const file of files) {
    try {
      const ws = JSON.parse(fs.readFileSync(path.join(WORKSPACES_DIR, file), 'utf-8')) as Workspace;
      list.push(ws);
    } catch {
      // ignore corrupted workspace file
    }
  }
  return list.sort((a, b) => {
    if (a.kind === 'self') return -1;
    if (b.kind === 'self') return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function createOrResetRepoWorkspace(repo: string): Workspace {
  const id = `repo-${repo.replace(/[^a-zA-Z0-9._-]/g, '__')}`;
  const ws: Workspace = {
    id,
    name: `${repo} (Architecture)`,
    kind: 'repo',
    repo,
    worktreePath: '',
    status: 'preparing',
    planDoc: {
      title: `${repo} Architecture`,
      nodes: [
        {
          id: 'preparing-repo',
          title: 'Preparing Repository...',
          description: `Cloning ${repo} and checking docs/architecture.plandoc.json`,
          status: 'proposed',
        },
      ],
      edges: [],
    },
    checklist: structuredClone(DEFAULT_CHECKLIST),
    messages: [],
    createdAt: new Date().toISOString(),
  };
  saveWorkspace(ws);
  return ws;
}

export function createOrResetPrWorkspace(params: {
  repo: string;
  prNumber: number;
  prTitle: string;
}): Workspace {
  const id = `pr-${params.repo.replace(/[^a-zA-Z0-9._-]/g, '__')}-${params.prNumber}`;
  const ws: Workspace = {
    id,
    name: `${params.repo}#${params.prNumber}: ${params.prTitle}`,
    kind: 'pr',
    repo: params.repo,
    prNumber: params.prNumber,
    prTitle: params.prTitle,
    worktreePath: '',
    status: 'preparing',
    planDoc: {
      title: `PR #${params.prNumber}: ${params.prTitle}`,
      nodes: [
        {
          id: 'preparing',
          title: 'Preparing Review...',
          description: `Cloning ${params.repo} PR #${params.prNumber} and analyzing changes`,
          status: 'proposed',
        },
      ],
      edges: [],
    },
    checklist: structuredClone(DEFAULT_CHECKLIST),
    messages: [],
    createdAt: new Date().toISOString(),
  };
  saveWorkspace(ws);
  return ws;
}

export function appendMessage(ws: Workspace, msg: ChatMessage): Workspace {
  ws.messages.push(msg);
  saveWorkspace(ws);
  return ws;
}

export function updatePlanDoc(ws: Workspace, planDoc: PlanDoc): Workspace {
  ws.planDoc = planDoc;
  saveWorkspace(ws);
  return ws;
}

export function updateChecklistVerdict(
  ws: Workspace,
  criterionId: string,
  verdict: ChecklistVerdict,
  explanation?: string
): Workspace {
  const match = ws.checklist.find(
    (c) =>
      c.id === criterionId ||
      c.label.toLowerCase().includes(criterionId.toLowerCase()) ||
      criterionId.toLowerCase().includes(c.id.toLowerCase())
  );
  if (match) {
    match.verdict = verdict;
    if (explanation !== undefined) {
      match.explanation = explanation;
    }
  } else {
    ws.checklist.push({
      id: criterionId,
      label: criterionId,
      verdict,
      explanation,
    });
  }
  saveWorkspace(ws);
  return ws;
}

export function findNodeRecursive(nodes: PlanNode[], nodeId: string): PlanNode | undefined {
  for (const n of nodes) {
    if (n.id === nodeId) return n;
    if (n.children) {
      const found = findNodeRecursive(n.children, nodeId);
      if (found) return found;
    }
  }
  return undefined;
}

export function addNodeComment(
  ws: Workspace,
  nodeId: string,
  text: string,
  author = 'Reviewer'
): Workspace {
  const node = findNodeRecursive(ws.planDoc.nodes, nodeId);
  if (node) {
    if (!node.comments) node.comments = [];
    const comment: NodeComment = {
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author,
      text,
      timestamp: new Date().toISOString(),
    };
    node.comments.push(comment);
    saveWorkspace(ws);
  }
  return ws;
}

export function deleteNodeComment(ws: Workspace, nodeId: string, commentId: string): Workspace {
  const node = findNodeRecursive(ws.planDoc.nodes, nodeId);
  if (node && node.comments) {
    node.comments = node.comments.filter((c) => c.id !== commentId);
    saveWorkspace(ws);
  }
  return ws;
}
