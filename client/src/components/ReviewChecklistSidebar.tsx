import React from 'react';
import { CheckCircle2, CircleDashed, XCircle } from 'lucide-react';
import { ChecklistVerdict, ReviewCriterion } from '../types';

interface ReviewChecklistSidebarProps {
  checklist: ReviewCriterion[];
  onToggleVerdict: (criterionId: string, nextVerdict: ChecklistVerdict) => void;
}

const NEXT_VERDICT: Record<ChecklistVerdict, ChecklistVerdict> = {
  pending: 'yes',
  yes: 'no',
  no: 'pending',
};

export const ReviewChecklistSidebar: React.FC<ReviewChecklistSidebarProps> = ({
  checklist,
  onToggleVerdict,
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
      </div>
    </div>
  );
};
