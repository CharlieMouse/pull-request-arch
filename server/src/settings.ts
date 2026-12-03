import fs from 'node:fs';
import path from 'node:path';
import { AppSettings } from './types.js';

export const REPO_ROOT = path.resolve(process.cwd(), '..');
export const DATA_DIR = path.join(REPO_ROOT, '.data');
const SETTINGS_PATH = path.join(DATA_DIR, 'settings.json');

interface StoredSettings {
  geminiApiKey?: string;
  githubToken?: string;
  geminiModel?: string;
  repos: string[];
  selectedRepo: string;
}

const DEFAULT_STORED: StoredSettings = {
  repos: ['vitejs/vite'],
  selectedRepo: 'vitejs/vite',
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readStored(): StoredSettings {
  ensureDataDir();
  if (!fs.existsSync(SETTINGS_PATH)) {
    return { ...DEFAULT_STORED };
  }
  try {
    const raw = fs.readFileSync(SETTINGS_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredSettings>;
    return {
      ...DEFAULT_STORED,
      ...parsed,
      repos: Array.isArray(parsed.repos) && parsed.repos.length > 0 ? parsed.repos : DEFAULT_STORED.repos,
    };
  } catch {
    return { ...DEFAULT_STORED };
  }
}

function writeStored(settings: StoredSettings): void {
  ensureDataDir();
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2), 'utf-8');
}

export function getGeminiApiKey(): string | undefined {
  const stored = readStored();
  return stored.geminiApiKey || process.env.GEMINI_API_KEY || undefined;
}

export function getGithubToken(): string | undefined {
  const stored = readStored();
  return stored.githubToken || process.env.GITHUB_TOKEN || undefined;
}

export function getGeminiModel(): string {
  const stored = readStored();
  return stored.geminiModel || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
}

export function getPublicSettings(): AppSettings {
  const stored = readStored();
  return {
    hasGeminiKey: Boolean(getGeminiApiKey()),
    hasGithubToken: Boolean(getGithubToken()),
    geminiModel: getGeminiModel(),
    repos: stored.repos,
    selectedRepo: stored.selectedRepo,
  };
}

export function updateSecretsAndModel(updates: {
  geminiApiKey?: string;
  githubToken?: string;
  geminiModel?: string;
}): AppSettings {
  const stored = readStored();
  if (updates.geminiApiKey !== undefined) {
    stored.geminiApiKey = updates.geminiApiKey.trim() || undefined;
  }
  if (updates.githubToken !== undefined) {
    stored.githubToken = updates.githubToken.trim() || undefined;
  }
  if (updates.geminiModel !== undefined && updates.geminiModel.trim()) {
    stored.geminiModel = updates.geminiModel.trim();
  }
  writeStored(stored);
  return getPublicSettings();
}

export function addRepo(repo: string): AppSettings {
  const normalized = repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');
  const stored = readStored();
  if (normalized && !stored.repos.includes(normalized)) {
    stored.repos.push(normalized);
  }
  if (normalized) {
    stored.selectedRepo = normalized;
  }
  writeStored(stored);
  return getPublicSettings();
}

export function removeRepo(repo: string): AppSettings {
  const stored = readStored();
  stored.repos = stored.repos.filter((r) => r !== repo);
  if (stored.selectedRepo === repo) {
    stored.selectedRepo = stored.repos[0] ?? '';
  }
  writeStored(stored);
  return getPublicSettings();
}

export function selectRepo(repo: string): AppSettings {
  const stored = readStored();
  stored.selectedRepo = repo;
  writeStored(stored);
  return getPublicSettings();
}
