import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { Content, FunctionDeclaration, GoogleGenAI, Type } from '@google/genai';
import { fetchPullRequestFiles } from './github.js';
import { getGeminiApiKey, getGeminiModel, REPO_ROOT } from './settings.js';
import { ChecklistVerdict, PlanDoc, ToolCallLog, Workspace } from './types.js';
import { saveWorkspace, updateChecklistVerdict, updatePlanDoc } from './workspaces.js';

const execFileAsync = promisify(execFile);

function resolveSafePath(root: string, relPath: string): string {
  const resolved = path.resolve(root, relPath);
  const normRoot = path.resolve(root);
  if (!resolved.startsWith(normRoot + path.sep) && resolved !== normRoot) {
    throw new Error(`Path escapes workspace root: ${relPath}`);
  }
  return resolved;
}

function listFilesRecursive(dir: string, root: string, maxFiles = 200): string[] {
  const results: string[] = [];
  const stack = [dir];
  while (stack.length > 0 && results.length < maxFiles) {
    const current = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (
        entry.name === 'node_modules' ||
        entry.name === '.git' ||
        entry.name === '.data' ||
        entry.name === 'dist'
      ) {
        continue;
      }
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else {
        results.push(path.relative(root, full).replace(/\\/g, '/'));
        if (results.length >= maxFiles) break;
      }
    }
  }
  return results.sort();
}

function getToolDeclarations(isSelfWorkspace: boolean, hasWorktree: boolean): FunctionDeclaration[] {
  const baseTools: FunctionDeclaration[] = [
    {
      name: 'view_plandoc',
      description: 'Read the current interactive architecture diagram (PlanDoc) JSON for this workspace.',
      parameters: { type: Type.OBJECT, properties: {} },
    },
    {
      name: 'edit_plandoc',
      description:
        'Update the interactive architecture diagram (PlanDoc). Use nested children for sub-components, fileBadges for clickable file diff pills (status: M, A, U, D, R), status ("existing" or "proposed" for dashed proposal boxes), and edges with short labels.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Diagram title' },
          nodesJson: {
            type: Type.STRING,
            description:
              'JSON string of PlanNode[] array. Each PlanNode: { id, title, description?, status?: "existing"|"proposed", fileBadges?: [{ path, label?, status }], children?: PlanNode[] }',
          },
          edgesJson: {
            type: Type.STRING,
            description:
              'JSON string of PlanEdge[] array. Each PlanEdge: { id, source, target, label? }',
          },
        },
        required: ['title', 'nodesJson', 'edgesJson'],
      },
    },
    {
      name: 'set_review_criteria_verdict',
      description:
        'Update a review checklist item verdict (pending, yes, or no) and optional explanation in the Review Checklist sidebar.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          criterionId: {
            type: Type.STRING,
            description: 'Criterion id (e.g. test-coverage, security, code-style, docs-comments) or label substring',
          },
          verdict: {
            type: Type.STRING,
            description: 'One of: pending, yes, no',
          },
          explanation: {
            type: Type.STRING,
            description: 'Concise 1-sentence reason for the verdict',
          },
        },
        required: ['criterionId', 'verdict'],
      },
    },
    {
      name: 'list_files',
      description: 'List files in the active workspace directory.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          subdir: { type: Type.STRING, description: 'Optional relative subdirectory' },
        },
      },
    },
    {
      name: 'read_file',
      description: 'Read a file from the active workspace.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          path: { type: Type.STRING, description: 'Relative file path' },
          startLine: { type: Type.INTEGER, description: '1-based start line (optional)' },
          endLine: { type: Type.INTEGER, description: '1-based end line (optional)' },
        },
        required: ['path'],
      },
    },
    {
      name: 'search_files',
      description: 'Search for a case-insensitive text substring across files in the workspace.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING, description: 'Text to search for' },
        },
        required: ['query'],
      },
    },
  ];

  if (!isSelfWorkspace) {
    baseTools.push({
      name: 'get_pr_diff',
      description: 'Fetch the list of changed files and patches for this Pull Request from GitHub.',
      parameters: { type: Type.OBJECT, properties: {} },
    });
  }

  if (isSelfWorkspace || hasWorktree) {
    baseTools.push(
      {
        name: 'edit_file',
        description:
          'Edit a file in the active workspace by replacing an exact target string with a replacement string.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            path: { type: Type.STRING, description: 'Relative file path' },
            target: { type: Type.STRING, description: 'Exact existing text to replace' },
            replacement: { type: Type.STRING, description: 'Replacement text' },
          },
          required: ['path', 'target', 'replacement'],
        },
      },
      {
        name: 'write_file',
        description: 'Create or overwrite a file in the active workspace.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            path: { type: Type.STRING, description: 'Relative file path' },
            content: { type: Type.STRING, description: 'Full file content' },
          },
          required: ['path', 'content'],
        },
      }
    );
  }

  if (isSelfWorkspace) {
    baseTools.push({
      name: 'run_typecheck',
      description: 'Run npm run typecheck in the Review Assistant repo to verify TypeScript compilation.',
      parameters: { type: Type.OBJECT, properties: {} },
    });
  }

  return baseTools;
}

export interface AgentCallbacks {
  onWorkspaceUpdate: (ws: Workspace) => void;
  onToolCall: (toolCall: ToolCallLog) => void;
}

export async function runAgentTurn(
  ws: Workspace,
  userPrompt: string,
  callbacks: AgentCallbacks
): Promise<{ text: string; toolCalls: ToolCallLog[] }> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return {
      text: 'No `GEMINI_API_KEY` is configured yet. Click the **Settings (gear)** icon in the top-right corner to add your Gemini API key, or set `GEMINI_API_KEY` in `.env`.',
      toolCalls: [],
    };
  }

  const ai = new GoogleGenAI({ apiKey });
  const model = getGeminiModel();
  const isSelf = ws.kind === 'self';
  const rootDir = isSelf ? REPO_ROOT : ws.worktreePath || REPO_ROOT;

  const systemInstruction = isSelf
    ? `You are the Review Assistant self-modifying agent. You are running inside the Review Assistant repository (${REPO_ROOT}).
You can inspect the codebase, update the live interactive architecture diagram (via view_plandoc / edit_plandoc), update the review checklist (set_review_criteria_verdict), and when asked to implement features or UI changes, edit files directly (edit_file / write_file) and run typecheck (run_typecheck).
When the user asks you to "propose" a feature first, update the PlanDoc with nodes having status: "proposed" before editing code. When they approve or ask to implement, edit the code and update the PlanDoc to "existing" with fileBadges.`
    : ws.kind === 'repo'
      ? `You are the Review Assistant architecture agent for the repository ${ws.repo}, checked out locally at ${ws.worktreePath}.
Use list_files, read_file, search_files, and edit_plandoc to map and explain the repository's architecture. You can also propose changes on the diagram or edit files in the worktree when the user explicitly asks.`
      : `You are the Review Assistant PR analysis agent reviewing ${ws.repo}#${ws.prNumber}: "${ws.prTitle}".
The PR is checked out locally at ${ws.worktreePath || '(API-only mode)'}.
Use get_pr_diff, list_files, read_file, and search_files to understand the PR, then use edit_plandoc to create a clear, hierarchical architectural diagram of the PR's changes with clickable fileBadges (using actual file paths from the PR). Also evaluate the review checklist items using set_review_criteria_verdict when appropriate.
Do NOT modify PR files during an initial review; only use edit_file or write_file in the PR worktree when the user explicitly asks you to apply a fix. Be concise and helpful.`;

  // Build conversation history (last 12 messages)
  const historyContents: Content[] = ws.messages.slice(-12).map((m) => ({
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: m.content }],
  }));
  historyContents.push({
    role: 'user',
    parts: [{ text: userPrompt }],
  });

  const toolCalls: ToolCallLog[] = [];
  const declarations = getToolDeclarations(isSelf, Boolean(ws.worktreePath));

  let finalText = '';
  for (let step = 0; step < 12; step++) {
    const response = await ai.models.generateContent({
      model,
      contents: historyContents,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: declarations }],
      },
    });

    const candidateContent = response.candidates?.[0]?.content;
    if (candidateContent) {
      historyContents.push(candidateContent);
    }

    const calls = response.functionCalls;
    if (!calls || calls.length === 0) {
      finalText = response.text ?? '';
      break;
    }

    const functionResponseParts = [];
    for (const call of calls) {
      const name = call.name ?? 'unknown';
      const args = (call.args ?? {}) as Record<string, unknown>;
      const logEntry: ToolCallLog = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name:
          name === 'edit_file' || name === 'write_file'
            ? `${name} ${String(args.path ?? '')}`
            : name,
        status: 'running',
      };
      toolCalls.push(logEntry);
      callbacks.onToolCall({ ...logEntry });

      let result: unknown;
      try {
        switch (name) {
          case 'view_plandoc':
            result = ws.planDoc;
            break;

          case 'edit_plandoc': {
            const nodes = JSON.parse(String(args.nodesJson ?? '[]'));
            const edges = JSON.parse(String(args.edgesJson ?? '[]'));
            const nextDoc: PlanDoc = {
              title: String(args.title ?? ws.planDoc.title),
              nodes,
              edges,
            };
            updatePlanDoc(ws, nextDoc);
            callbacks.onWorkspaceUpdate(ws);
            result = { ok: true, nodeCount: nodes.length, edgeCount: edges.length };
            break;
          }

          case 'set_review_criteria_verdict': {
            const verdict = String(args.verdict ?? 'pending') as ChecklistVerdict;
            updateChecklistVerdict(
              ws,
              String(args.criterionId ?? ''),
              verdict,
              args.explanation ? String(args.explanation) : undefined
            );
            callbacks.onWorkspaceUpdate(ws);
            result = { ok: true, checklist: ws.checklist };
            break;
          }

          case 'list_files': {
            const sub = args.subdir ? resolveSafePath(rootDir, String(args.subdir)) : rootDir;
            result = listFilesRecursive(sub, rootDir);
            break;
          }

          case 'read_file': {
            const target = resolveSafePath(rootDir, String(args.path ?? ''));
            const raw = fs.readFileSync(target, 'utf-8');
            const lines = raw.split('\n');
            const start = Math.max(1, Number(args.startLine ?? 1));
            const end = Math.min(lines.length, Number(args.endLine ?? start + 249));
            result = lines
              .slice(start - 1, end)
              .map((l, idx) => `${start + idx}: ${l}`)
              .join('\n');
            break;
          }

          case 'search_files': {
            const q = String(args.query ?? '').toLowerCase();
            const files = listFilesRecursive(rootDir, rootDir, 300);
            const matches: Array<{ path: string; line: number; text: string }> = [];
            for (const rel of files) {
              if (matches.length >= 40) break;
              try {
                const content = fs.readFileSync(path.join(rootDir, rel), 'utf-8');
                const lines = content.split('\n');
                for (let i = 0; i < lines.length; i++) {
                  if (lines[i].toLowerCase().includes(q)) {
                    matches.push({ path: rel, line: i + 1, text: lines[i].trim().slice(0, 160) });
                    if (matches.length >= 40) break;
                  }
                }
              } catch {
                // skip binary/unreadable
              }
            }
            result = matches;
            break;
          }

          case 'get_pr_diff': {
            if (!ws.repo || !ws.prNumber) {
              result = { error: 'Not a PR workspace' };
            } else {
              const diffs = await fetchPullRequestFiles(ws.repo, ws.prNumber);
              result = diffs.map((d) => ({
                path: d.path,
                status: d.status,
                additions: d.additions,
                deletions: d.deletions,
                patch: d.patch.slice(0, 4000),
              }));
            }
            break;
          }

          case 'edit_file': {
            if (!isSelf && !ws.worktreePath) throw new Error('No local worktree available to edit');
            const filePath = resolveSafePath(rootDir, String(args.path ?? ''));
            const content = fs.readFileSync(filePath, 'utf-8');
            const target = String(args.target ?? '');
            const replacement = String(args.replacement ?? '');
            if (!content.includes(target)) {
              throw new Error(`Target text not found in ${args.path}`);
            }
            fs.writeFileSync(filePath, content.replace(target, replacement), 'utf-8');
            saveWorkspace(ws);
            result = { ok: true, path: args.path };
            break;
          }

          case 'write_file': {
            if (!isSelf && !ws.worktreePath) throw new Error('No local worktree available to write');
            const filePath = resolveSafePath(rootDir, String(args.path ?? ''));
            fs.mkdirSync(path.dirname(filePath), { recursive: true });
            fs.writeFileSync(filePath, String(args.content ?? ''), 'utf-8');
            result = { ok: true, path: args.path };
            break;
          }

          case 'run_typecheck': {
            const { stdout, stderr } = await execFileAsync('npm', ['run', 'typecheck'], {
              cwd: REPO_ROOT,
              shell: true,
              maxBuffer: 4 * 1024 * 1024,
            });
            result = { ok: true, stdout: stdout.slice(-2000), stderr: stderr.slice(-1000) };
            break;
          }

          default:
            result = { error: `Unknown tool: ${name}` };
        }
        logEntry.status = 'done';
      } catch (err) {
        logEntry.status = 'error';
        result = { error: err instanceof Error ? err.message : String(err) };
      }

      callbacks.onToolCall({ ...logEntry });
      functionResponseParts.push({
        functionResponse: {
          name,
          response: { result },
        },
      });
    }

    historyContents.push({
      role: 'user',
      parts: functionResponseParts,
    });
  }

  return {
    text: finalText || 'Done.',
    toolCalls,
  };
}
