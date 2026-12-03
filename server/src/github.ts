import { getGithubToken } from './settings.js';
import { CheckRunSummary, FileDiff, FileStatus, PullRequestSummary } from './types.js';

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

export async function fetchCheckRuns(repo: string, headSha: string): Promise<CheckRunSummary[]> {
  if (!headSha) return [];
  const res = await fetch(
    `https://api.github.com/repos/${repo}/commits/${headSha}/check-runs?per_page=30`,
    { headers: githubHeaders() }
  );
  if (!res.ok) {
    return [];
  }
  const data = (await res.json()) as {
    check_runs?: Array<{
      id: number;
      name: string;
      status: string;
      conclusion: string | null;
      html_url: string;
    }>;
  };
  return (data.check_runs ?? []).map((cr) => ({
    id: cr.id,
    name: cr.name,
    status: cr.status,
    conclusion: cr.conclusion,
    htmlUrl: cr.html_url,
  }));
}

export async function publishPlanDocPr(params: {
  repo: string;
  filePath: string;
  contentJson: string;
  branchName: string;
  commitMessage: string;
  prTitle: string;
  prBody: string;
}): Promise<{ prNumber: number; prUrl: string }> {
  const token = getGithubToken();
  if (!token) {
    throw new Error('A GitHub token with Contents and Pull requests write access is required.');
  }
  const headers = {
    ...githubHeaders(),
    'Content-Type': 'application/json',
  };

  // 1. Get default branch
  const repoRes = await fetch(`https://api.github.com/repos/${params.repo}`, { headers });
  if (!repoRes.ok) {
    throw new Error(`Failed to fetch repo info (${repoRes.status})`);
  }
  const repoInfo = (await repoRes.json()) as { default_branch: string };
  const baseBranch = repoInfo.default_branch || 'main';

  // 2. Get base branch SHA
  const refRes = await fetch(
    `https://api.github.com/repos/${params.repo}/git/ref/heads/${encodeURIComponent(baseBranch)}`,
    { headers }
  );
  if (!refRes.ok) {
    throw new Error(`Failed to read base branch "${baseBranch}" (${refRes.status})`);
  }
  const refInfo = (await refRes.json()) as { object: { sha: string } };

  // 3. Create branch (ignore 422 if branch already exists)
  const createRefRes = await fetch(`https://api.github.com/repos/${params.repo}/git/refs`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ref: `refs/heads/${params.branchName}`,
      sha: refInfo.object.sha,
    }),
  });
  if (!createRefRes.ok && createRefRes.status !== 422) {
    const errText = await createRefRes.text();
    throw new Error(
      `Failed to create branch (${createRefRes.status} — ensure token has Contents: Read & write): ${errText.slice(0, 180)}`
    );
  }

  // 4. Check if file already exists on branch to get its sha
  let existingFileSha: string | undefined;
  const existingRes = await fetch(
    `https://api.github.com/repos/${params.repo}/contents/${params.filePath}?ref=${encodeURIComponent(params.branchName)}`,
    { headers }
  );
  if (existingRes.ok) {
    const existingData = (await existingRes.json()) as { sha?: string };
    existingFileSha = existingData.sha;
  }

  // 5. Commit the file via Contents API
  const putRes = await fetch(
    `https://api.github.com/repos/${params.repo}/contents/${params.filePath}`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: params.commitMessage,
        content: Buffer.from(params.contentJson, 'utf-8').toString('base64'),
        branch: params.branchName,
        ...(existingFileSha ? { sha: existingFileSha } : {}),
      }),
    }
  );
  if (!putRes.ok) {
    const errText = await putRes.text();
    throw new Error(
      `Failed to commit ${params.filePath} (${putRes.status} — ensure token has Contents: Read & write): ${errText.slice(0, 180)}`
    );
  }

  // 6. Open Pull Request
  const prRes = await fetch(`https://api.github.com/repos/${params.repo}/pulls`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: params.prTitle,
      head: params.branchName,
      base: baseBranch,
      body: params.prBody,
    }),
  });
  if (!prRes.ok) {
    const errText = await prRes.text();
    throw new Error(
      `Committed ${params.filePath} to ${params.branchName}, but failed to open PR (${prRes.status} — ensure token has Pull requests: Read & write): ${errText.slice(0, 180)}`
    );
  }
  const prData = (await prRes.json()) as { number: number; html_url: string };
  return { prNumber: prData.number, prUrl: prData.html_url };
}
