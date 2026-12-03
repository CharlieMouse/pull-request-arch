import React from 'react';
import { X } from 'lucide-react';
import { FileDiff } from '../types';

interface FileChangesModalProps {
  open: boolean;
  diffs: FileDiff[];
  selectedPath: string;
  loading: boolean;
  onSelectPath: (path: string) => void;
  onClose: () => void;
}

export const FileChangesModal: React.FC<FileChangesModalProps> = ({
  open,
  diffs,
  selectedPath,
  loading,
  onSelectPath,
  onClose,
}) => {
  if (!open) return null;

  const activeDiff = diffs.find((d) => d.path === selectedPath) ?? diffs[0];
  const lines = activeDiff ? activeDiff.patch.split('\n') : [];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(0,0,0,0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(1080px, 94vw)',
          height: 'min(720px, 88vh)',
          background: 'var(--bg-panel)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 12,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 20px 50px rgba(0,0,0,0.45)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 600 }}>File Changes</div>
          <button className="icon-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          {/* Left file list */}
          <div
            style={{
              width: 260,
              borderRight: '1px solid var(--border-subtle)',
              overflowY: 'auto',
              padding: 8,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            {diffs.map((d) => {
              const isSelected = activeDiff?.path === d.path;
              const short = d.path.split('/').pop() || d.path;
              return (
                <button
                  key={d.path}
                  onClick={() => onSelectPath(d.path)}
                  title={d.path}
                  style={{
                    textAlign: 'left',
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: 'none',
                    background: isSelected ? 'var(--bg-panel-elevated)' : 'transparent',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    fontSize: 12.5,
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  }}
                >
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {short}
                  </span>
                  <span className={`badge-${d.status}`}>[{d.status}]</span>
                </button>
              );
            })}
            {!loading && diffs.length === 0 && (
              <div style={{ padding: 12, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                No changed files found.
              </div>
            )}
          </div>

          {/* Right diff viewer */}
          <div
            style={{
              flex: 1,
              overflow: 'auto',
              background: 'var(--bg-canvas)',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
              fontSize: 12.5,
              lineHeight: 1.55,
            }}
          >
            {loading ? (
              <div style={{ padding: 16, color: 'var(--text-secondary)' }}>Loading diff...</div>
            ) : activeDiff ? (
              <div>
                <div
                  style={{
                    padding: '8px 14px',
                    borderBottom: '1px solid var(--border-subtle)',
                    background: 'var(--bg-panel)',
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    position: 'sticky',
                    top: 0,
                  }}
                >
                  {activeDiff.path}
                </div>
                <div style={{ padding: '8px 0' }}>
                  {lines.map((line, i) => {
                    const isAdd = line.startsWith('+') && !line.startsWith('+++');
                    const isDel = line.startsWith('-') && !line.startsWith('---');
                    const isHunk = line.startsWith('@@');
                    return (
                      <div
                        key={i}
                        style={{
                          display: 'flex',
                          background: isAdd
                            ? 'var(--diff-add-bg)'
                            : isDel
                              ? 'var(--diff-del-bg)'
                              : 'transparent',
                          color: isHunk ? '#60a5fa' : 'var(--text-primary)',
                          padding: '0 14px',
                          whiteSpace: 'pre',
                        }}
                      >
                        <span
                          style={{
                            width: 44,
                            flexShrink: 0,
                            color: 'var(--text-muted)',
                            userSelect: 'none',
                            textAlign: 'right',
                            paddingRight: 12,
                          }}
                        >
                          {i + 1}
                        </span>
                        <span>{line}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};
