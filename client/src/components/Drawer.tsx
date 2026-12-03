import React, { useState } from 'react';
import { FolderGit2, GitPullRequest, Moon, RefreshCw, Sun, Trash2, Wrench, X } from 'lucide-react';
import { AppSettings, PullRequestSummary, Workspace } from '../types';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  prs: PullRequestSummary[];
  prsLoading: boolean;
  prsError: string | null;
  workspaces: Workspace[];
  activeWorkspaceId: string;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onAddRepo: (repo: string) => void;
  onRemoveRepo: (repo: string) => void;
  onSelectRepo: (repo: string) => void;
  onRefreshPrs: () => void;
  onStartReview: (pr: PullRequestSummary) => void;
  onOpenRepoWorkspace: (repo: string) => void;
  onSelectWorkspace: (workspaceId: string) => void;
}

export const Drawer: React.FC<DrawerProps> = ({
  open,
  onClose,
  settings,
  prs,
  prsLoading,
  prsError,
  workspaces,
  activeWorkspaceId,
  theme,
  onToggleTheme,
  onAddRepo,
  onRemoveRepo,
  onSelectRepo,
  onRefreshPrs,
  onStartReview,
  onOpenRepoWorkspace,
  onSelectWorkspace,
}) => {
  const [tab, setTab] = useState<'prs' | 'workspaces'>('prs');
  const [repoInput, setRepoInput] = useState('');

  if (!open) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoInput.trim()) return;
    onAddRepo(repoInput.trim());
    setRepoInput('');
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        display: 'flex',
        background: 'rgba(0,0,0,0.45)',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 390,
          maxWidth: '92vw',
          height: '100%',
          background: 'var(--bg-panel)',
          borderRight: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '6px 0 28px rgba(0,0,0,0.35)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 16px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.08em',
                color: 'var(--text-secondary)',
              }}
            >
              REVIEW ASSISTANT
            </div>
            <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>
              {tab === 'prs' ? 'Open pull requests' : 'Workspaces'}
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} title="Close drawer">
            <X size={15} />
          </button>
        </div>

        {/* Tabs */}
        <div
          style={{
            display: 'flex',
            borderBottom: '1px solid var(--border-subtle)',
            padding: '0 16px',
            gap: 16,
          }}
        >
          <button
            onClick={() => setTab('prs')}
            style={{
              background: 'none',
              border: 'none',
              borderBottom: tab === 'prs' ? '2px solid var(--accent-blue)' : '2px solid transparent',
              color: tab === 'prs' ? 'var(--text-primary)' : 'var(--text-secondary)',
              padding: '10px 4px',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            PRs
          </button>
          <button
            onClick={() => setTab('workspaces')}
            style={{
              background: 'none',
              border: 'none',
              borderBottom:
                tab === 'workspaces' ? '2px solid var(--accent-blue)' : '2px solid transparent',
              color: tab === 'workspaces' ? 'var(--text-primary)' : 'var(--text-secondary)',
              padding: '10px 4px',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Workspaces ({workspaces.length})
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
          {tab === 'prs' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <form onSubmit={handleAdd} style={{ display: 'flex', gap: 8 }}>
                <input
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  placeholder="owner/repository"
                  style={{
                    flex: 1,
                    padding: '7px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-canvas)',
                    color: 'var(--text-primary)',
                    fontSize: 13,
                  }}
                />
                <button
                  type="submit"
                  style={{
                    background: 'var(--accent-green)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 6,
                    padding: '7px 14px',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Add
                </button>
              </form>

              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <select
                  value={settings.selectedRepo}
                  onChange={(e) => onSelectRepo(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '7px 8px',
                    borderRadius: 6,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-canvas)',
                    color: 'var(--text-primary)',
                    fontSize: 13,
                  }}
                >
                  {settings.repos.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <button
                  className="icon-btn"
                  onClick={() => onRemoveRepo(settings.selectedRepo)}
                  title="Remove repo"
                  disabled={settings.repos.length <= 1}
                >
                  <Trash2 size={14} />
                </button>
                <button className="icon-btn" onClick={onRefreshPrs} title="Refresh PRs">
                  <RefreshCw size={14} className={prsLoading ? 'spin' : ''} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => onOpenRepoWorkspace(settings.selectedRepo)}
                  title="Map full repository architecture (loads docs/architecture.plandoc.json if cached)"
                  disabled={!settings.selectedRepo}
                >
                  <FolderGit2 size={14} />
                  <span>Map Repo</span>
                </button>
              </div>

              {prsError && (
                <div
                  style={{
                    padding: 10,
                    borderRadius: 6,
                    background: 'var(--checklist-no-bg)',
                    border: '1px solid var(--checklist-no-border)',
                    fontSize: 12,
                    wordBreak: 'break-word',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {prsError}
                </div>
              )}

              {prsLoading && prs.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Loading open PRs...</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {prs.map((pr) => {
                    const existingWs = workspaces.find(
                      (w) => w.kind === 'pr' && w.repo === settings.selectedRepo && w.prNumber === pr.number
                    );
                    const isPreparing = existingWs?.status === 'preparing';
                    return (
                      <div
                        key={pr.number}
                        style={{
                          padding: 12,
                          borderRadius: 8,
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-panel-elevated)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                          <GitPullRequest size={15} style={{ marginTop: 2, color: '#4ade80', flexShrink: 0 }} />
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>
                              #{pr.number} {pr.title}
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                              by {pr.author} · {pr.headRef} → {pr.baseRef}
                            </div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 2 }}>
                          {existingWs && !isPreparing && (
                            <button
                              className="icon-btn"
                              onClick={() => {
                                onSelectWorkspace(existingWs.id);
                                onClose();
                              }}
                            >
                              Open review
                            </button>
                          )}
                          <button
                            className="primary-btn"
                            style={{ padding: '5px 10px', fontSize: 12 }}
                            disabled={isPreparing}
                            onClick={() => onStartReview(pr)}
                          >
                            {isPreparing ? 'Preparing review...' : 'Start review →'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {!prsLoading && prs.length === 0 && !prsError && (
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      No open pull requests found.
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {workspaces.map((ws) => {
                const active = ws.id === activeWorkspaceId;
                return (
                  <button
                    key={ws.id}
                    onClick={() => {
                      onSelectWorkspace(ws.id);
                      onClose();
                    }}
                    style={{
                      textAlign: 'left',
                      padding: 12,
                      borderRadius: 8,
                      border: active ? '1.5px solid var(--accent-blue)' : '1px solid var(--border-subtle)',
                      background: 'var(--bg-panel-elevated)',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    {ws.kind === 'self' ? (
                      <Wrench size={16} style={{ color: '#fbbf24', flexShrink: 0 }} />
                    ) : ws.kind === 'repo' ? (
                      <FolderGit2 size={16} style={{ color: '#60a5fa', flexShrink: 0 }} />
                    ) : (
                      <GitPullRequest size={16} style={{ color: '#4ade80', flexShrink: 0 }} />
                    )}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {ws.name}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {ws.kind === 'self'
                          ? 'Self-modifying workspace'
                          : ws.kind === 'repo'
                            ? `Repo architecture · ${ws.status}`
                            : `Status: ${ws.status}`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer with Light/Dark mode toggle */}
        <div
          style={{
            padding: '12px 16px',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <button className="icon-btn" onClick={onToggleTheme} style={{ width: '100%' }}>
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
