import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  GitPullRequest,
  Maximize2,
  Menu,
  MessageSquare,
  Minus,
  Plus,
  RotateCcw,
  Send,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { FileBadge, PlanDoc, PlanNode } from '../types';
import { computePlanLayout, LayoutResult } from '../utils/elkLayout';

interface PlanPaneProps {
  planDoc: PlanDoc;
  onOpenDrawer: () => void;
  onOpenSettings: () => void;
  onFileBadgeClick: (badge: FileBadge) => void;
  onAskAboutNode: (nodeTitle: string) => void;
  onAddNodeComment: (nodeId: string, text: string) => void;
  onDeleteNodeComment: (nodeId: string, commentId: string) => void;
  onSendNodeCommentsToAi: (node: PlanNode) => void;
  canPublishDocsPr?: boolean;
  publishingDocsPr?: boolean;
  onPublishDocsPr?: () => void;
}

function findNode(nodes: PlanNode[], id: string): PlanNode | undefined {
  for (const n of nodes) {
    if (n.id === id) return n;
    if (n.children) {
      const found = findNode(n.children, id);
      if (found) return found;
    }
  }
  return undefined;
}

export const PlanPane: React.FC<PlanPaneProps> = ({
  planDoc,
  onOpenDrawer,
  onOpenSettings,
  onFileBadgeClick,
  onAskAboutNode,
  onAddNodeComment,
  onDeleteNodeComment,
  onSendNodeCommentsToAi,
  canPublishDocsPr,
  publishingDocsPr,
  onPublishDocsPr,
}) => {
  const [layout, setLayout] = useState<LayoutResult>({
    width: 800,
    height: 420,
    nodes: [],
    edges: [],
  });
  const [zoom, setZoom] = useState(0.78);
  const [pan, setPan] = useState({ x: 24, y: 54 });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');

  const draggingRef = useRef<{
    startX: number;
    startY: number;
    panX: number;
    panY: number;
    moved: boolean;
  } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    computePlanLayout(planDoc)
      .then((res) => {
        if (!cancelled) setLayout(res);
      })
      .catch((err) => console.error('ELK layout error:', err));
    return () => {
      cancelled = true;
    };
  }, [planDoc]);

  const selectedNode = useMemo(
    () => (selectedNodeId ? findNode(planDoc.nodes, selectedNodeId) : undefined),
    [planDoc.nodes, selectedNodeId]
  );

  const handleFit = () => {
    const el = containerRef.current;
    if (!el || layout.width === 0 || layout.height === 0) return;
    const availW = selectedNode ? el.clientWidth - 360 : el.clientWidth - 48;
    const scaleX = availW / layout.width;
    const scaleY = (el.clientHeight - 72) / layout.height;
    const nextZoom = Math.max(0.35, Math.min(1.25, Math.min(scaleX, scaleY)));
    setZoom(nextZoom);
    setPan({ x: 24, y: 54 });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, .file-pill, .node-inspector-panel')) return;
    draggingRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      panX: pan.x,
      panY: pan.y,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - draggingRef.current.startX;
    const dy = e.clientY - draggingRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      draggingRef.current.moved = true;
    }
    setPan({
      x: draggingRef.current.panX + dx,
      y: draggingRef.current.panY + dy,
    });
  };

  const handleMouseUp = () => {
    draggingRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.08 : 0.08;
      setZoom((z) => Math.max(0.3, Math.min(2, Number((z + delta).toFixed(2)))));
    }
  };

  const handleNodeClick = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    if (draggingRef.current?.moved) return;
    setSelectedNodeId((prev) => (prev === nodeId ? null : nodeId));
  };

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNode || !commentDraft.trim()) return;
    onAddNodeComment(selectedNode.id, commentDraft.trim());
    setCommentDraft('');
  };

  return (
    <div
      ref={containerRef}
      className="blueprint-bg"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onWheel={handleWheel}
      onClick={() => {
        if (!draggingRef.current?.moved) setSelectedNodeId(null);
      }}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        cursor: draggingRef.current ? 'grabbing' : 'grab',
        userSelect: 'none',
      }}
    >
      {/* Top-left floating bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'absolute',
          top: 12,
          left: 12,
          zIndex: 10,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <button className="icon-btn" onClick={onOpenDrawer} title="Open PR & Workspace Drawer">
          <Menu size={15} />
          <span>Review Assistant</span>
        </button>
        <div
          style={{
            padding: '5px 10px',
            borderRadius: 6,
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-subtle)',
            fontSize: 12,
            fontWeight: 600,
            color: 'var(--text-primary)',
          }}
        >
          {planDoc.title}
        </div>
        {canPublishDocsPr && onPublishDocsPr && (
          <button
            className="icon-btn"
            onClick={onPublishDocsPr}
            disabled={publishingDocsPr}
            title="Commit PlanDoc to docs/ and open a Pull Request on GitHub"
          >
            <GitPullRequest size={14} />
            <span>{publishingDocsPr ? 'Publishing PR...' : 'Publish Docs PR'}</span>
          </button>
        )}
      </div>

      {/* Top-right zoom & settings controls */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'absolute',
          top: 12,
          right: selectedNode ? 344 : 12,
          zIndex: 10,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          transition: 'right 0.15s ease',
        }}
      >
        <button
          className="icon-btn"
          onClick={() => setZoom((z) => Math.max(0.3, Number((z - 0.1).toFixed(2))))}
          title="Zoom out"
        >
          <Minus size={14} />
        </button>
        <span
          style={{
            fontSize: 12,
            color: 'var(--text-secondary)',
            minWidth: 42,
            textAlign: 'center',
          }}
        >
          {Math.round(zoom * 100)}%
        </span>
        <button
          className="icon-btn"
          onClick={() => setZoom((z) => Math.min(2, Number((z + 0.1).toFixed(2))))}
          title="Zoom in"
        >
          <Plus size={14} />
        </button>
        <button className="icon-btn" onClick={handleFit} title="Fit diagram">
          <Maximize2 size={14} />
        </button>
        <button
          className="icon-btn"
          onClick={() => {
            setZoom(0.78);
            setPan({ x: 24, y: 54 });
          }}
          title="Reset view"
        >
          <RotateCcw size={14} />
        </button>
        <button className="icon-btn" onClick={onOpenSettings} title="Settings (API Keys & Model)">
          <Settings size={14} />
        </button>
      </div>

      {/* Interactive ELK Canvas */}
      <div
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: '0 0',
          position: 'relative',
          width: layout.width,
          height: layout.height,
        }}
      >
        {/* Edges SVG layer (paths behind nodes) */}
        <svg
          width={layout.width}
          height={layout.height}
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            overflow: 'visible',
            zIndex: 0,
          }}
        >
          <defs>
            <marker
              id="arrowhead"
              markerWidth="8"
              markerHeight="6"
              refX="7"
              refY="3"
              orient="auto"
            >
              <polygon points="0 0, 8 3, 0 6" fill="#64748b" />
            </marker>
          </defs>
          {layout.edges.map((edge) => {
            if (edge.points.length < 2) return null;
            const d = edge.points
              .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
              .join(' ');
            return (
              <path
                key={edge.id}
                d={d}
                fill="none"
                stroke="#64748b"
                strokeWidth={1.6}
                markerEnd="url(#arrowhead)"
              />
            );
          })}
        </svg>

        {/* Edge labels SVG layer (rendered above nodes so labels are never hidden) */}
        <svg
          width={layout.width}
          height={layout.height}
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            overflow: 'visible',
            zIndex: 15,
          }}
        >
          {layout.edges.map((edge) => {
            if (!edge.label || edge.points.length < 2) return null;
            const i = Math.floor((edge.points.length - 1) / 2);
            const p1 = edge.points[i];
            const p2 = edge.points[i + 1] ?? p1;
            const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
            return (
              <g key={`${edge.id}-label`} transform={`translate(${mid.x}, ${mid.y - 10})`}>
                <rect
                  x={-edge.label.length * 3.6 - 7}
                  y={-10}
                  width={edge.label.length * 7.2 + 14}
                  height={20}
                  rx={5}
                  fill="var(--bg-panel)"
                  stroke="var(--border-node)"
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={11}
                  fontWeight={500}
                  fill="var(--text-primary)"
                >
                  {edge.label}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Nodes layer */}
        {layout.nodes.map((node) => {
          const isProposed = node.status === 'proposed';
          const isSelected = selectedNodeId === node.id;
          const commentCount = node.comments?.length ?? 0;
          return (
            <div
              key={node.id}
              onClick={(e) => handleNodeClick(e, node.id)}
              title="Click to inspect or add comments"
              style={{
                position: 'absolute',
                left: node.x,
                top: node.y,
                width: node.width,
                height: node.height,
                borderRadius: 10,
                padding: '10px 12px',
                background: node.isContainer ? 'rgba(30, 41, 59, 0.45)' : 'var(--bg-node)',
                border: isSelected
                  ? '2px solid var(--accent-blue)'
                  : isProposed
                    ? '1.5px dashed var(--border-proposed)'
                    : '1px solid var(--border-node)',
                boxShadow: isSelected
                  ? '0 0 0 3px rgba(37, 99, 235, 0.25)'
                  : node.isContainer
                    ? 'none'
                    : '0 4px 14px rgba(0,0,0,0.2)',
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
                zIndex: node.depth + 1,
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                }}
              >
                <span
                  className="diagram-node-title"
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: isProposed ? 'var(--border-proposed)' : 'var(--text-primary)',
                  }}
                >
                  {node.title}
                </span>

                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {commentCount > 0 && (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        fontSize: 10.5,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: 'rgba(37, 99, 235, 0.2)',
                        color: '#60a5fa',
                        fontWeight: 600,
                      }}
                    >
                      <MessageSquare size={10} />
                      {commentCount}
                    </span>
                  )}
                  {isProposed && (
                    <span
                      style={{
                        fontSize: 10,
                        padding: '1px 6px',
                        borderRadius: 4,
                        background: 'rgba(234, 179, 8, 0.16)',
                        color: 'var(--border-proposed)',
                        fontWeight: 600,
                      }}
                    >
                      Proposed
                    </span>
                  )}
                </div>
              </div>

              {node.description && (
                <div
                  style={{
                    fontSize: 11.5,
                    lineHeight: 1.35,
                    color: 'var(--text-secondary)',
                  }}
                >
                  {node.description}
                </div>
              )}

              {node.fileBadges && node.fileBadges.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 2 }}>
                  {node.fileBadges.map((badge) => {
                    const shortName = badge.label || badge.path.split('/').pop() || badge.path;
                    return (
                      <button
                        key={badge.path}
                        className="file-pill"
                        onClick={(e) => {
                          e.stopPropagation();
                          onFileBadgeClick(badge);
                        }}
                        title={`View diff for ${badge.path}`}
                      >
                        <span>{shortName}</span>
                        <span className={`badge-${badge.status}`}>[{badge.status}]</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Right-side Node Inspector & Comments Panel */}
      {selectedNode && (
        <div
          className="node-inspector-panel"
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            bottom: 12,
            width: 320,
            zIndex: 20,
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 10,
            boxShadow: '0 12px 32px rgba(0,0,0,0.4)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            userSelect: 'text',
            cursor: 'default',
          }}
        >
          <div
            style={{
              padding: '12px 14px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  letterSpacing: '0.07em',
                  color: 'var(--text-secondary)',
                }}
              >
                NODE INSPECTOR
              </div>
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {selectedNode.title}
              </div>
            </div>
            <button
              className="icon-btn"
              onClick={() => setSelectedNodeId(null)}
              title="Close node inspector"
            >
              <X size={14} />
            </button>
          </div>

          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            {selectedNode.description && (
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                {selectedNode.description}
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <button
                className="icon-btn"
                onClick={() => onAskAboutNode(selectedNode.title)}
                style={{ flex: 1 }}
              >
                <Sparkles size={13} />
                <span>Ask AI</span>
              </button>
              {selectedNode.comments && selectedNode.comments.length > 0 && (
                <button
                  className="primary-btn"
                  onClick={() => onSendNodeCommentsToAi(selectedNode)}
                  style={{ flex: 1, fontSize: 12, padding: '6px 10px' }}
                >
                  Send comments to AI
                </button>
              )}
            </div>

            {selectedNode.fileBadges && selectedNode.fileBadges.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>
                  FILES
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {selectedNode.fileBadges.map((b) => (
                    <button
                      key={b.path}
                      className="file-pill"
                      onClick={() => onFileBadgeClick(b)}
                    >
                      <span>{b.path.split('/').pop() || b.path}</span>
                      <span className={`badge-${b.status}`}>[{b.status}]</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>
                COMMENTS ({selectedNode.comments?.length ?? 0})
              </div>
              {(selectedNode.comments ?? []).length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  No comments yet. Add a review note or question below.
                </div>
              ) : (
                (selectedNode.comments ?? []).map((c) => (
                  <div
                    key={c.id}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: 'var(--bg-panel-elevated)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: 11,
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <span style={{ fontWeight: 600 }}>{c.author}</span>
                      <button
                        type="button"
                        onClick={() => onDeleteNodeComment(selectedNode.id, c.id)}
                        title="Delete comment"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          padding: 2,
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                    <div style={{ fontSize: 12.5, lineHeight: 1.4, whiteSpace: 'pre-wrap' }}>
                      {c.text}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <form
            onSubmit={handleCommentSubmit}
            style={{
              padding: 10,
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              gap: 6,
            }}
          >
            <input
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
              placeholder="Add comment on this node..."
              style={{
                flex: 1,
                padding: '7px 10px',
                borderRadius: 6,
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
                fontSize: 12.5,
              }}
            />
            <button
              type="submit"
              className="primary-btn"
              disabled={!commentDraft.trim()}
              style={{ padding: '7px 10px' }}
              title="Add comment"
            >
              <Send size={13} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
