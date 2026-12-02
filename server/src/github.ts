import { getGithubToken } from './settings.js';
import { FileDiff, FileStatus, PullRequestSummary } from './types.js';

function githubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'pull-request-analyser',
  };
  const token = getGithubToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function mapGitHubStatus(status: string): FileStatus {
  switch (status) {
    case 'added':
      return 'A';
    case 'removed':
      return 'D';
    case 'renamed':
      return 'R';
    case 'modified':
    case 'changed':
    default:
      return 'M';
  }
}

export async function fetchOpenPullRequests(repo: string): Promise<PullRequestSummary[]> {
  const res = await fetch(`https://api.github.com/repos/${repo}/pulls?state=open&per_page=30`, {
    headers: githubHeaders(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub API error (${res.status}): ${text.slice(0, 200)}`);
  }
  const data = (await res.json()) as Array<{
    number: number;
    title: string;
    state: string;
    html_url: string;
    updated_at: string;
    user?: { login?: string };
    head?: { ref?: string };
    base?: { ref?: string };
  }>;

  return data.map((pr) => ({
    number: pr.number,
    title: pr.title,
    author: pr.user?.login ?? 'unknown',
    state: pr.state,
    headRef: pr.head?.ref ?? '',
    baseRef: pr.base?.ref ?? 'main',
    url: pr.html_url,
    updatedAt: pr.updated_at,
  }));
}

export async function fetchPullRequestDetail(
  repo: string,
  prNumber: number
): Promise<{
  number: number;
  title: string;
  body: string;
  author: string;
  baseRef: string;
  headRef: string;
  headSha: string;
  baseSha: string;
  url: string;
}> {
  const res = await fetch(`https://api.github.com/repos/${repo}/pulls/${prNumber}`, {
    headers: githubHeaders(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub API error (${res.status}): ${text.slice(0, 200)}`);
  }
  const pr = (await res.json()) as {
    number: number;
    title: string;
    body: string | null;
    html_url: string;
    user?: { login?: string };
    head?: { ref?: string; sha?: string };
    base?: { ref?: string; sha?: string };
  };
  return {
    number: pr.number,
    title: pr.title,
    body: pr.body ?? '',
    author: pr.user?.login ?? 'unknown',
    baseRef: pr.base?.ref ?? 'main',
    headRef: pr.head?.ref ?? '',
    headSha: pr.head?.sha ?? '',
    baseSha: pr.base?.sha ?? '',
    url: pr.html_url,
  };
}

export async function fetchPullRequestFiles(repo: string, prNumber: number): Promise<FileDiff[]> {
  const res = await fetch(`https://api.github.com/repos/${repo}/pulls/${prNumber}/files?per_page=100`, {
    headers: githubHeaders(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub API error (${res.status}): ${text.slice(0, 200)}`);
  }
  const files = (await res.json()) as Array<{
    filename: string;
    status: string;
    patch?: string;
    additions?: number;
    deletions?: number;
  }>;

  return files.map((f) => ({
    path: f.filename,
    status: mapGitHubStatus(f.status),
    patch: f.patch ?? '(binary or large diff omitted by GitHub API)',
    additions: f.additions,
    deletions: f.deletions,
  }));
}
