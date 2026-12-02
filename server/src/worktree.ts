import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { DATA_DIR, getGithubToken } from './settings.js';
import { FileDiff, FileStatus } from './types.js';

const execFileAsync = promisify(execFile);

const REPOS_DIR = path.join(DATA_DIR, 'repos');
const WORKTREES_DIR = path.join(DATA_DIR, 'worktrees');

function ensureDirs(): void {
  fs.mkdirSync(REPOS_DIR, { recursive: true });
  fs.mkdirSync(WORKTREES_DIR, { recursive: true });
}

function repoSlug(repo: string): string {
  return repo.replace(/[^a-zA-Z0-9._-]/g, '__');
}

function cloneUrl(repo: string): string {
  const token = getGithubToken();
  if (token) {
    return `https://x-access-token:${token}@github.com/${repo}.git`;
  }
  return `https://github.com/${repo}.git`;
}

async function runGit(args: string[], cwd: string): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    maxBuffer: 10 * 1024 * 1024,
  });
  return stdout;
}

/**
 * Clones (if needed) a bare mirror of the repo and creates/updates a git worktree
 * checked out at the PR's head commit. Returns the worktree directory path.
 */
export async function preparePrWorktree(repo: string, prNumber: number): Promise<string> {
  ensureDirs();
  const slug = repoSlug(repo);
  const bareRepoDir = path.join(REPOS_DIR, `${slug}.git`);
  const worktreeDir = path.join(WORKTREES_DIR, `${slug}__pr-${prNumber}`);

  if (!fs.existsSync(bareRepoDir)) {
    await execFileAsync('git', ['clone', '--bare', '--depth=1', cloneUrl(repo), bareRepoDir], {
      maxBuffer: 10 * 1024 * 1024,
    });
  }

  // Fetch the specific PR head ref
  const prRef = `refs/pull/${prNumber}/head`;
  const localBranch = `pr-${prNumber}`;
  await runGit(['fetch', '--depth=1', cloneUrl(repo), `${prRef}:${localBranch}`], bareRepoDir);

  if (fs.existsSync(worktreeDir)) {
    // Update existing worktree
    await runGit(['checkout', '--force', localBranch], worktreeDir);
  } else {
    await runGit(['worktree', 'add', '--force', worktreeDir, localBranch], bareRepoDir);
  }

  return worktreeDir;
}

/**
 * Gets local git diff / status for the self-modifying workspace or a local repo.
 */
export async function getLocalFileDiff(repoPath: string, filePath: string): Promise<FileDiff> {
  const normalized = filePath.replace(/\\/g, '/');
  try {
    const statusOut = await runGit(['status', '--porcelain', '--', normalized], repoPath);
    const code = statusOut.slice(0, 2).trim();
    let status: FileStatus = 'M';
    if (code === '??' || code === 'A') status = code === '??' ? 'U' : 'A';
    else if (code === 'D') status = 'D';
    else if (code === 'R') status = 'R';

    let patch = '';
    if (status === 'U') {
      const full = path.join(repoPath, normalized);
      if (fs.existsSync(full)) {
        const content = fs.readFileSync(full, 'utf-8');
        patch = content
          .split('\n')
          .map((l) => `+${l}`)
          .join('\n');
      }
    } else {
      patch = await runGit(['diff', 'HEAD', '--', normalized], repoPath);
      if (!patch.trim()) {
        const full = path.join(repoPath, normalized);
        if (fs.existsSync(full)) {
          patch = fs.readFileSync(full, 'utf-8');
        }
      }
    }

    return { path: normalized, status, patch: patch || '(no local diff)' };
  } catch {
    const full = path.join(repoPath, normalized);
    if (fs.existsSync(full)) {
      const content = fs.readFileSync(full, 'utf-8');
      return {
        path: normalized,
        status: 'M',
        patch: content,
      };
    }
    return { path: normalized, status: 'M', patch: '(file not found)' };
  }
}
