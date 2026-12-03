import React from 'react';
import { CheckCircle2, CircleDashed, ExternalLink, RefreshCw, XCircle } from 'lucide-react';
import { CheckRunSummary, ChecklistVerdict, ReviewCriterion } from '../types';

interface ReviewChecklistSidebarProps {
  checklist: ReviewCriterion[];
  checkRuns?: CheckRunSummary[];
  isPrWorkspace?: boolean;
  onToggleVerdict: (criterionId: string, nextVerdict: ChecklistVerdict) => void;
  onRefreshCheckRuns?: () => void;
}

const NEXT_VERDICT: Record<ChecklistVerdict, ChecklistVerdict> = {
  pending: 'yes',
  yes: 'no',
  no: 'pending',
};

export const ReviewChecklistSidebar: React.FC<ReviewChecklistSidebarProps> = ({
  checklist,
  checkRuns,
  isPrWorkspace,
  onToggleVerdict,
  onRefreshCheckRuns,
}) => {
  return (
    <div
      style={{
        width: 280,
        minWidth: 230,
        borderRight: '1px solid var(--border-subtle)',
        background: 'var(--bg-panel)',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
      }}
    >
      <div
        style={{
          padding: '10px 14px',
          borderBottom: '1px solid var(--border-subtle)',
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: '0.08em',
          color: 'var(--text-secondary)',
        }}
      >
        REVIEW CHECKLIST
      </div>

      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: 10,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        {checklist.map((item) => {
          const isYes = item.verdict === 'yes';
          const isNo = item.verdict === 'no';
          const bg = isYes
            ? 'var(--checklist-yes-bg)'
            : isNo
              ? 'var(--checklist-no-bg)'
              : 'var(--bg-panel-elevated)';
          const border = isYes
            ? '1px solid var(--checklist-yes-border)'
            : isNo
              ? '1px solid var(--checklist-no-border)'
              : '1px solid var(--border-subtle)';

          return (
            <div
              key={item.id}
              style={{
                padding: '9px 10px',
                borderRadius: 8,
                background: bg,
                border,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  {isYes ? (
                    <CheckCircle2 size={14} style={{ color: '#22c55e', flexShrink: 0 }} />
                  ) : isNo ? (
                    <XCircle size={14} style={{ color: '#ef4444', flexShrink: 0 }} />
                  ) : (
                    <CircleDashed size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                  )}
                  <span>{item.label}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleVerdict(item.id, NEXT_VERDICT[item.verdict])}
                  title="Click to cycle verdict (Pending / Yes / No)"
                  style={{
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: 10.5,
                    fontWeight: 700,
                    textTransform: 'capitalize',
                    padding: '2px 7px',
                    borderRadius: 999,
                    background: isYes
                      ? 'rgba(34, 197, 94, 0.22)'
                      : isNo
                        ? 'rgba(239, 68, 68, 0.22)'
                        : 'rgba(100, 116, 139, 0.2)',
                    color: isYes ? '#4ade80' : isNo ? '#f87171' : 'var(--text-secondary)',
                  }}
                >
                  {item.verdict}
                </button>
              </div>
              {item.explanation && (
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                  {item.explanation}
                </div>
              )}
            </div>
          );
        })}

        {isPrWorkspace && (
          <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: 8,
                borderTop: '1px solid var(--border-subtle)',
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.08em',
                color: 'var(--text-secondary)',
              }}
            >
              <span>CI CHECK RUNS</span>
              {onRefreshCheckRuns && (
                <button
                  type="button"
                  onClick={onRefreshCheckRuns}
                  title="Refresh GitHub Check Runs"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    padding: 2,
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                >
                  <RefreshCw size={12} />
                </button>
              )}
            </div>

            {!checkRuns || checkRuns.length === 0 ? (
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                No GitHub Check Runs reported for this PR yet.
              </div>
            ) : (
              checkRuns.map((cr) => {
                const passed = cr.conclusion === 'success';
                const failed =
                  cr.conclusion === 'failure' ||
                  cr.conclusion === 'timed_out' ||
                  cr.conclusion === 'cancelled';
                return (
                  <a
                    key={cr.id}
                    href={cr.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      textDecoration: 'none',
                      color: 'var(--text-primary)',
                      padding: '7px 9px',
                      borderRadius: 7,
                      background: passed
                        ? 'var(--checklist-yes-bg)'
                        : failed
                          ? 'var(--checklist-no-bg)'
                          : 'var(--bg-panel-elevated)',
                      border: passed
                        ? '1px solid var(--checklist-yes-border)'
                        : failed
                          ? '1px solid var(--checklist-no-border)'
                          : '1px solid var(--border-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 6,
                      fontSize: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      {passed ? (
                        <CheckCircle2 size={13} style={{ color: '#22c55e', flexShrink: 0 }} />
                      ) : failed ? (
                        <XCircle size={13} style={{ color: '#ef4444', flexShrink: 0 }} />
                      ) : (
                        <CircleDashed size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                      )}
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {cr.name}
                      </span>
                    </div>
                    <ExternalLink size={11} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                  </a>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
