import http from 'node:http';
import path from 'node:path';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import { fetchOpenPullRequests, fetchPullRequestFiles } from './github.js';
import {
  addRepo,
  getPublicSettings,
  removeRepo,
  REPO_ROOT,
  selectRepo,
  updateSecretsAndModel,
} from './settings.js';
import { ensureSelfWorkspace, listWorkspaces, loadWorkspace } from './workspaces.js';
import { getLocalFileDiff } from './worktree.js';
import { WorkspaceServer } from './WorkspaceServer.js';

dotenv.config({ path: path.join(REPO_ROOT, '.env') });

const app = express();
app.use(cors());
app.use(express.json());

const httpServer = http.createServer(app);
const wsServer = new WorkspaceServer(httpServer);

ensureSelfWorkspace();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/settings', (_req, res) => {
  res.json(getPublicSettings());
});

app.post('/api/settings', (req, res) => {
  const { geminiApiKey, githubToken, geminiModel } = req.body as {
    geminiApiKey?: string;
    githubToken?: string;
    geminiModel?: string;
  };
  const updated = updateSecretsAndModel({ geminiApiKey, githubToken, geminiModel });
  wsServer.broadcast({ type: 'settings_updated', settings: updated });
  res.json(updated);
});

app.post('/api/repos', (req, res) => {
  const { repo } = req.body as { repo?: string };
  if (!repo) {
    res.status(400).json({ error: 'repo is required' });
    return;
  }
  const updated = addRepo(repo);
  wsServer.broadcast({ type: 'settings_updated', settings: updated });
  res.json(updated);
});

app.delete('/api/repos', (req, res) => {
  const repo = String(req.query.repo ?? '');
  if (!repo) {
    res.status(400).json({ error: 'repo query param is required' });
    return;
  }
  const updated = removeRepo(repo);
  wsServer.broadcast({ type: 'settings_updated', settings: updated });
  res.json(updated);
});

app.post('/api/repos/select', (req, res) => {
  const { repo } = req.body as { repo?: string };
  const updated = selectRepo(repo ?? '');
  res.json(updated);
});

app.get('/api/prs', async (req, res) => {
  const repo = String(req.query.repo ?? '');
  if (!repo || !repo.includes('/')) {
    res.status(400).json({ error: 'Valid owner/repo is required' });
    return;
  }
  try {
    const prs = await fetchOpenPullRequests(repo);
    res.json({ prs });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.get('/api/workspaces', (_req, res) => {
  res.json({ workspaces: listWorkspaces() });
});

app.post('/api/reviews/start', async (req, res) => {
  const { repo, prNumber, prTitle } = req.body as {
    repo?: string;
    prNumber?: number;
    prTitle?: string;
  };
  if (!repo || !prNumber) {
    res.status(400).json({ error: 'repo and prNumber are required' });
    return;
  }
  const ws = await wsServer.startPrReview(repo, prNumber, prTitle ?? `PR #${prNumber}`);
  res.json({ workspace: ws });
});

app.get('/api/workspaces/:id/diffs', async (req, res) => {
  const ws = loadWorkspace(req.params.id);
  if (!ws) {
    res.status(404).json({ error: 'Workspace not found' });
    return;
  }
  const requestedPath = req.query.path ? String(req.query.path) : undefined;

  try {
    if (ws.kind === 'pr' && ws.repo && ws.prNumber) {
      const diffs = await fetchPullRequestFiles(ws.repo, ws.prNumber);
      res.json({ diffs });
      return;
    }

    // Self workspace: collect diffs for requested path or all fileBadges in PlanDoc
    const paths = new Set<string>();
    if (requestedPath) paths.add(requestedPath);
    const collect = (nodes: typeof ws.planDoc.nodes) => {
      for (const n of nodes) {
        for (const b of n.fileBadges ?? []) paths.add(b.path);
        if (n.children) collect(n.children);
      }
    };
    collect(ws.planDoc.nodes);

    const diffs = await Promise.all([...paths].map((p) => getLocalFileDiff(REPO_ROOT, p)));
    res.json({ diffs });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

const port = Number(process.env.PORT ?? 3001);
httpServer.listen(port, () => {
  console.log(`Review Assistant server listening on http://localhost:${port}`);
});
