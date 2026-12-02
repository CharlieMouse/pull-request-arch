import { WebSocket, WebSocketServer } from 'ws';
import { Server as HttpServer } from 'node:http';
import { runAgentTurn } from './agent.js';
import { fetchPullRequestDetail, fetchPullRequestFiles } from './github.js';
import { getPublicSettings } from './settings.js';
import { ToolCallLog, Workspace } from './types.js';
import {
  addNodeComment,
  appendMessage,
  createOrResetPrWorkspace,
  deleteNodeComment,
  ensureSelfWorkspace,
  listWorkspaces,
  loadWorkspace,
  saveWorkspace,
  updateChecklistVerdict,
} from './workspaces.js';
import { preparePrWorktree } from './worktree.js';

export class WorkspaceServer {
  private wss: WebSocketServer;

  constructor(httpServer: HttpServer) {
    this.wss = new WebSocketServer({ server: httpServer, path: '/ws' });
    this.wss.on('connection', (ws) => {
      this.send(ws, {
        type: 'init',
        workspaces: listWorkspaces(),
        settings: getPublicSettings(),
      });

      ws.on('message', async (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as {
            type: string;
            workspaceId?: string;
            content?: string;
            nodeId?: string;
            commentId?: string;
            criterionId?: string;
            verdict?: 'pending' | 'yes' | 'no';
          };
          if (msg.type === 'chat' && msg.workspaceId && msg.content) {
            await this.handleChat(msg.workspaceId, msg.content);
          } else if (msg.type === 'add_node_comment' && msg.workspaceId && msg.nodeId && msg.content) {
            const targetWs = loadWorkspace(msg.workspaceId) ?? ensureSelfWorkspace();
            addNodeComment(targetWs, msg.nodeId, msg.content);
            this.broadcast({ type: 'workspace_updated', workspace: targetWs });
          } else if (
            msg.type === 'delete_node_comment' &&
            msg.workspaceId &&
            msg.nodeId &&
            msg.commentId
          ) {
            const targetWs = loadWorkspace(msg.workspaceId) ?? ensureSelfWorkspace();
            deleteNodeComment(targetWs, msg.nodeId, msg.commentId);
            this.broadcast({ type: 'workspace_updated', workspace: targetWs });
          } else if (
            msg.type === 'set_checklist_verdict' &&
            msg.workspaceId &&
            msg.criterionId &&
            msg.verdict
          ) {
            const targetWs = loadWorkspace(msg.workspaceId) ?? ensureSelfWorkspace();
            updateChecklistVerdict(targetWs, msg.criterionId, msg.verdict);
            this.broadcast({ type: 'workspace_updated', workspace: targetWs });
          }
        } catch (err) {
          this.send(ws, {
            type: 'error',
            message: err instanceof Error ? err.message : String(err),
          });
        }
      });
    });
  }

  private send(client: WebSocket, payload: unknown): void {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(payload));
    }
  }

  public broadcast(payload: unknown): void {
    const encoded = JSON.stringify(payload);
    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(encoded);
      }
    }
  }

  public async handleChat(workspaceId: string, content: string): Promise<void> {
    const ws = loadWorkspace(workspaceId) ?? ensureSelfWorkspace();
    appendMessage(ws, {
      id: `user-${Date.now()}`,
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    });
    this.broadcast({ type: 'workspace_updated', workspace: ws });
    this.broadcast({ type: 'agent_thinking', workspaceId: ws.id, thinking: true });

    const liveToolCalls: ToolCallLog[] = [];
    try {
      const result = await runAgentTurn(ws, content, {
        onWorkspaceUpdate: (updated) => {
          this.broadcast({ type: 'workspace_updated', workspace: updated });
        },
        onToolCall: (tc) => {
          const idx = liveToolCalls.findIndex((t) => t.id === tc.id);
          if (idx >= 0) liveToolCalls[idx] = tc;
          else liveToolCalls.push(tc);
          this.broadcast({
            type: 'agent_tool_calls',
            workspaceId: ws.id,
            toolCalls: [...liveToolCalls],
          });
        },
      });

      appendMessage(ws, {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: result.text,
        toolCalls: result.toolCalls,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      appendMessage(ws, {
        id: `assistant-err-${Date.now()}`,
        role: 'assistant',
        content: `Error: ${err instanceof Error ? err.message : String(err)}`,
        timestamp: new Date().toISOString(),
      });
    } finally {
      this.broadcast({ type: 'agent_thinking', workspaceId: ws.id, thinking: false });
      this.broadcast({ type: 'workspace_updated', workspace: ws });
    }
  }

  public async startPrReview(repo: string, prNumber: number, prTitle: string): Promise<Workspace> {
    const ws = createOrResetPrWorkspace({ repo, prNumber, prTitle });
    this.broadcast({ type: 'workspace_created', workspace: ws });

    // Run preparation & initial AI analysis asynchronously
    void (async () => {
      try {
        try {
          ws.worktreePath = await preparePrWorktree(repo, prNumber);
        } catch (gitErr) {
          // Graceful fallback to API-only analysis if git clone fails (e.g. offline/private without token)
          console.warn(`Worktree setup skipped for ${repo}#${prNumber}:`, gitErr);
        }

        const [detail, files] = await Promise.all([
          fetchPullRequestDetail(repo, prNumber),
          fetchPullRequestFiles(repo, prNumber),
        ]);

        ws.status = 'ready';
        saveWorkspace(ws);
        this.broadcast({ type: 'workspace_updated', workspace: ws });

        const filesSummary = files
          .slice(0, 40)
          .map((f) => `- ${f.path} [${f.status}] (+${f.additions ?? 0}/-${f.deletions ?? 0})`)
          .join('\n');

        const reviewPrompt = `Analyze Pull Request #${prNumber} ("${detail.title}") in ${repo}.
Author: ${detail.author} (${detail.headRef} -> ${detail.baseRef})
Description:
${detail.body.slice(0, 1500)}

Changed files:
${filesSummary}

1. Call \`get_pr_diff\` (and \`read_file\` if needed) to inspect the key changes.
2. Call \`edit_plandoc\` to build a clear, hierarchical architecture diagram grouping the PR's changes by component/concern, with clickable \`fileBadges\` for the modified/added files and labeled edges showing how the components interact.
3. Evaluate the 4 review checklist items using \`set_review_criteria_verdict\`.
4. Provide a concise architectural summary of what this PR changes.`;

        await this.handleChat(ws.id, reviewPrompt);
      } catch (err) {
        ws.status = 'error';
        ws.error = err instanceof Error ? err.message : String(err);
        saveWorkspace(ws);
        this.broadcast({ type: 'workspace_updated', workspace: ws });
      }
    })();

    return ws;
  }
}
