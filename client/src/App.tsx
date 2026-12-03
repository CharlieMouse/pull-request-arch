import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChatPanel } from './components/ChatPanel';
import { Drawer } from './components/Drawer';
import { FileChangesModal } from './components/FileChangesModal';
import { PlanPane } from './components/PlanPane';
import { ReviewChecklistSidebar } from './components/ReviewChecklistSidebar';
import { SettingsModal } from './components/SettingsModal';
import {
  AppSettings,
  ChecklistVerdict,
  FileBadge,
  FileDiff,
  PlanNode,
  PullRequestSummary,
  ToolCallLog,
  Workspace,
} from './types';

const DEFAULT_SETTINGS: AppSettings = {
  hasGeminiKey: false,
  hasGithubToken: false,
  geminiModel: 'gemini-3.5-flash-lite',
  repos: ['vitejs/vite'],
  selectedRepo: 'vitejs/vite',
};

export const App: React.FC = () => {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [connected, setConnected] = useState(false);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('self-review-assistant');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [prs, setPrs] = useState<PullRequestSummary[]>([]);
  const [prsLoading, setPrsLoading] = useState(false);
  const [prsError, setPrsError] = useState<string | null>(null);

  const [thinkingByWs, setThinkingByWs] = useState<Record<string, boolean>>({});
  const [liveToolsByWs, setLiveToolsByWs] = useState<Record<string, ToolCallLog[]>>({});

  const [diffModalOpen, setDiffModalOpen] = useState(false);
  const [diffLoading, setDiffLoading] = useState(false);
  const [diffs, setDiffs] = useState<FileDiff[]>([]);
  const [selectedDiffPath, setSelectedDiffPath] = useState('');

  const [publishingDocsPr, setPublishingDocsPr] = useState(false);
  const [docsPrNotice, setDocsPrNotice] = useState<{
    ok: boolean;
    message: string;
    url?: string;
  } | null>(null);

  const [topHeightPct, setTopHeightPct] = useState(56);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const loadPrs = useCallback(async (repo: string) => {
    if (!repo) return;
    setPrsLoading(true);
    setPrsError(null);
    try {
      const res = await fetch(`/api/prs?repo=${encodeURIComponent(repo)}`);
      const data = (await res.json()) as { prs?: PullRequestSummary[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to load PRs');
      setPrs(data.prs ?? []);
    } catch (err) {
      setPrsError(err instanceof Error ? err.message : String(err));
      setPrs([]);
    } finally {
      setPrsLoading(false);
    }
  }, []);

  useEffect(() => {
    let reconnectTimer: number | undefined;
    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = socket;

      socket.onopen = () => setConnected(true);
      socket.onclose = () => {
        setConnected(false);
        reconnectTimer = window.setTimeout(connect, 2000);
      };
      socket.onmessage = (ev) => {
        const msg = JSON.parse(ev.data) as {
          type: string;
          workspaces?: Workspace[];
          workspace?: Workspace;
          settings?: AppSettings;
          workspaceId?: string;
          thinking?: boolean;
          toolCalls?: ToolCallLog[];
        };
        if (msg.type === 'init') {
          if (msg.workspaces) {
            setWorkspaces(msg.workspaces);
            if (!msg.workspaces.some((w) => w.id === activeWorkspaceId) && msg.workspaces[0]) {
              setActiveWorkspaceId(msg.workspaces[0].id);
            }
          }
          if (msg.settings) {
            setSettings(msg.settings);
          }
        } else if (msg.type === 'workspace_created' && msg.workspace) {
          setWorkspaces((prev) => {
            const exists = prev.some((w) => w.id === msg.workspace!.id);
            return exists
              ? prev.map((w) => (w.id === msg.workspace!.id ? msg.workspace! : w))
              : [msg.workspace!, ...prev];
          });
          setActiveWorkspaceId(msg.workspace.id);
        } else if (msg.type === 'workspace_updated' && msg.workspace) {
          setWorkspaces((prev) => {
            const exists = prev.some((w) => w.id === msg.workspace!.id);
            return exists
              ? prev.map((w) => (w.id === msg.workspace!.id ? msg.workspace! : w))
              : [msg.workspace!, ...prev];
          });
        } else if (msg.type === 'settings_updated' && msg.settings) {
          setSettings(msg.settings);
        } else if (msg.type === 'agent_thinking' && msg.workspaceId) {
          setThinkingByWs((prev) => ({ ...prev, [msg.workspaceId!]: Boolean(msg.thinking) }));
          if (!msg.thinking) {
            setLiveToolsByWs((prev) => ({ ...prev, [msg.workspaceId!]: [] }));
          }
        } else if (msg.type === 'agent_tool_calls' && msg.workspaceId) {
          setLiveToolsByWs((prev) => ({ ...prev, [msg.workspaceId!]: msg.toolCalls ?? [] }));
        }
      };
    };

    connect();
    return () => {
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  useEffect(() => {
    if (drawerOpen && settings.selectedRepo) {
      void loadPrs(settings.selectedRepo);
    }
  }, [drawerOpen, settings.selectedRepo, loadPrs]);

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];

  const handleSendChat = (text: string) => {
    if (!activeWorkspace || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'chat',
        workspaceId: activeWorkspace.id,
        content: text,
      })
    );
  };

  const handleAddNodeComment = (nodeId: string, text: string) => {
    if (!activeWorkspace || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'add_node_comment',
        workspaceId: activeWorkspace.id,
        nodeId,
        content: text,
      })
    );
  };

  const handleDeleteNodeComment = (nodeId: string, commentId: string) => {
    if (!activeWorkspace || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'delete_node_comment',
        workspaceId: activeWorkspace.id,
        nodeId,
        commentId,
      })
    );
  };

  const handleToggleChecklistVerdict = (criterionId: string, verdict: ChecklistVerdict) => {
    if (!activeWorkspace || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'set_checklist_verdict',
        workspaceId: activeWorkspace.id,
        criterionId,
        verdict,
      })
    );
  };

  const handleFileBadgeClick = async (badge: FileBadge) => {
    if (!activeWorkspace) return;
    setDiffModalOpen(true);
    setDiffLoading(true);
    setSelectedDiffPath(badge.path);
    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(activeWorkspace.id)}/diffs?path=${encodeURIComponent(badge.path)}`
      );
      const data = (await res.json()) as { diffs?: FileDiff[] };
      setDiffs(data.diffs ?? []);
    } finally {
      setDiffLoading(false);
    }
  };

  const handleStartReview = async (pr: PullRequestSummary) => {
    const res = await fetch('/api/reviews/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repo: settings.selectedRepo,
        prNumber: pr.number,
        prTitle: pr.title,
      }),
    });
    const data = (await res.json()) as { workspace?: Workspace };
    if (data.workspace) {
      setActiveWorkspaceId(data.workspace.id);
      setDrawerOpen(false);
    }
  };

  const handleOpenRepoWorkspace = async (repo: string) => {
    const res = await fetch('/api/repos/workspace', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repo }),
    });
    const data = (await res.json()) as { workspace?: Workspace };
    if (data.workspace) {
      setActiveWorkspaceId(data.workspace.id);
      setDrawerOpen(false);
    }
  };

  const handlePublishDocsPr = async () => {
    if (!activeWorkspace) return;
    setPublishingDocsPr(true);
    setDocsPrNotice(null);
    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(activeWorkspace.id)}/publish-docs-pr`,
        { method: 'POST' }
      );
      const data = (await res.json()) as {
        prNumber?: number;
        prUrl?: string;
        filePath?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Failed to publish Docs PR');
      setDocsPrNotice({
        ok: true,
        message: `Published ${data.filePath} in PR #${data.prNumber}`,
        url: data.prUrl,
      });
    } catch (err) {
      setDocsPrNotice({
        ok: false,
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setPublishingDocsPr(false);
    }
  };

  const handleAddRepo = async (repo: string) => {
    const res = await fetch('/api/repos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repo }),
    });
    const updated = (await res.json()) as AppSettings;
    setSettings(updated);
    void loadPrs(updated.selectedRepo);
  };

  const handleRemoveRepo = async (repo: string) => {
    const res = await fetch(`/api/repos?repo=${encodeURIComponent(repo)}`, { method: 'DELETE' });
    const updated = (await res.json()) as AppSettings;
    setSettings(updated);
    void loadPrs(updated.selectedRepo);
  };

  const handleSelectRepo = async (repo: string) => {
    const res = await fetch('/api/repos/select', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repo }),
    });
    const updated = (await res.json()) as AppSettings;
    setSettings(updated);
    void loadPrs(updated.selectedRepo);
  };

  const handleSaveSettings = async (updates: {
    geminiApiKey?: string;
    githubToken?: string;
    geminiModel?: string;
  }) => {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    const updated = (await res.json()) as AppSettings;
    setSettings(updated);
  };

  const startSplitResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startPct = topHeightPct;
    const totalH = window.innerHeight - 28;
    const onMove = (moveEv: MouseEvent) => {
      const deltaPct = ((moveEv.clientY - startY) / totalH) * 100;
      setTopHeightPct(Math.max(25, Math.min(80, startPct + deltaPct)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div className="app-shell">
      {/* Top Interactive ELK Architecture Diagram */}
      <div style={{ height: `${topHeightPct}%`, minHeight: 180, position: 'relative' }}>
        {activeWorkspace && (
          <PlanPane
            planDoc={activeWorkspace.planDoc}
            onOpenDrawer={() => setDrawerOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onFileBadgeClick={handleFileBadgeClick}
            onAskAboutNode={(title) => handleSendChat(`Explain "${title}" and break down its details in the diagram.`)}
            onAddNodeComment={handleAddNodeComment}
            onDeleteNodeComment={handleDeleteNodeComment}
            onSendNodeCommentsToAi={(node: PlanNode) => {
              const list = (node.comments ?? []).map((c) => `- ${c.text}`).join('\n');
              handleSendChat(`Review comments on "${node.title}":\n${list}`);
            }}
            canPublishDocsPr={activeWorkspace.kind === 'repo' || activeWorkspace.kind === 'pr'}
            publishingDocsPr={publishingDocsPr}
            onPublishDocsPr={handlePublishDocsPr}
          />
        )}
        {docsPrNotice && (
          <div
            style={{
              position: 'absolute',
              bottom: 12,
              left: 12,
              zIndex: 25,
              padding: '8px 12px',
              borderRadius: 8,
              background: docsPrNotice.ok ? 'var(--checklist-yes-bg)' : 'var(--checklist-no-bg)',
              border: docsPrNotice.ok
                ? '1px solid var(--checklist-yes-border)'
                : '1px solid var(--checklist-no-border)',
              fontSize: 12.5,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              maxWidth: '75%',
            }}
          >
            <span>{docsPrNotice.message}</span>
            {docsPrNotice.url && (
              <a
                href={docsPrNotice.url}
                target="_blank"
                rel="noreferrer"
                style={{ color: '#60a5fa', fontWeight: 600 }}
              >
                Open PR →
              </a>
            )}
            <button
              type="button"
              onClick={() => setDocsPrNotice(null)}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                fontWeight: 700,
              }}
            >
              ×
            </button>
          </div>
        )}
      </div>

      {/* Horizontal Split Resizer */}
      <div className="split-resizer" onMouseDown={startSplitResize} />

      {/* Bottom Docked Area: Review Checklist Sidebar + Agent Chat */}
      <div style={{ flex: 1, display: 'flex', minHeight: 160 }}>
        {activeWorkspace && (
          <>
            <ReviewChecklistSidebar
              checklist={activeWorkspace.checklist}
              checkRuns={activeWorkspace.checkRuns}
              isPrWorkspace={activeWorkspace.kind === 'pr'}
              onToggleVerdict={handleToggleChecklistVerdict}
              onRefreshCheckRuns={() => {
                if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
                wsRef.current.send(
                  JSON.stringify({ type: 'refresh_check_runs', workspaceId: activeWorkspace.id })
                );
              }}
            />
            <ChatPanel
              messages={activeWorkspace.messages}
              thinking={Boolean(thinkingByWs[activeWorkspace.id])}
              liveToolCalls={liveToolsByWs[activeWorkspace.id] ?? []}
              onSend={handleSendChat}
            />
          </>
        )}
      </div>

      {/* Blue Bottom Status Bar */}
      <div className="status-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ color: connected ? '#86efac' : '#fca5a5' }}>●</span>
          <span>{connected ? 'Connected' : 'Reconnecting...'}</span>
        </div>
        <div style={{ opacity: 0.95 }}>
          {activeWorkspace ? activeWorkspace.name : 'Loading...'}
        </div>
      </div>

      {/* Drawers & Modals */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        settings={settings}
        prs={prs}
        prsLoading={prsLoading}
        prsError={prsError}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onAddRepo={handleAddRepo}
        onRemoveRepo={handleRemoveRepo}
        onSelectRepo={handleSelectRepo}
        onRefreshPrs={() => loadPrs(settings.selectedRepo)}
        onStartReview={handleStartReview}
        onOpenRepoWorkspace={handleOpenRepoWorkspace}
        onSelectWorkspace={setActiveWorkspaceId}
      />

      <FileChangesModal
        open={diffModalOpen}
        diffs={diffs}
        selectedPath={selectedDiffPath}
        loading={diffLoading}
        onSelectPath={setSelectedDiffPath}
        onClose={() => setDiffModalOpen(false)}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />
    </div>
  );
};
