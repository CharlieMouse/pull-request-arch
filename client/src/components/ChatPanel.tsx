import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Send, X } from 'lucide-react';
import { ChatMessage, ToolCallLog } from '../types';

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={i}
          style={{
            padding: '1px 5px',
            borderRadius: 4,
            background: 'rgba(148, 163, 184, 0.16)',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: '0.9em',
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

interface ChatPanelProps {
  messages: ChatMessage[];
  thinking: boolean;
  liveToolCalls: ToolCallLog[];
  onSend: (text: string) => void;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  thinking,
  liveToolCalls,
  onSend,
}) => {
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, thinking, liveToolCalls]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || thinking) return;
    onSend(trimmed);
    setInput('');
  };

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: 'var(--bg-panel)',
        minWidth: 0,
      }}
    >
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '12px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start',
              gap: 6,
            }}
          >
            {msg.toolCalls && msg.toolCalls.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, width: '100%' }}>
                {msg.toolCalls.map((tc) => (
                  <div
                    key={tc.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 11.5,
                      color: 'var(--text-secondary)',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                    }}
                  >
                    {tc.status === 'done' ? (
                      <Check size={13} style={{ color: '#4ade80' }} />
                    ) : tc.status === 'error' ? (
                      <X size={13} style={{ color: '#f87171' }} />
                    ) : (
                      <Loader2 size={13} />
                    )}
                    <span>{tc.name}</span>
                  </div>
                ))}
              </div>
            )}

            <div
              style={{
                maxWidth: msg.role === 'user' ? '75%' : '100%',
                padding: msg.role === 'user' ? '8px 14px' : '4px 0',
                borderRadius: msg.role === 'user' ? 12 : 0,
                background: msg.role === 'user' ? 'var(--user-bubble-bg)' : 'transparent',
                color: msg.role === 'user' ? 'var(--user-bubble-text)' : 'var(--text-primary)',
                fontSize: 13.5,
                lineHeight: 1.5,
                whiteSpace: 'pre-wrap',
              }}
            >
              {renderInlineMarkdown(msg.content)}
            </div>
          </div>
        ))}

        {thinking && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {liveToolCalls.map((tc) => (
              <div
                key={tc.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11.5,
                  color: 'var(--text-secondary)',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                }}
              >
                {tc.status === 'done' ? (
                  <Check size={13} style={{ color: '#4ade80' }} />
                ) : (
                  <Loader2 size={13} />
                )}
                <span>{tc.name}</span>
              </div>
            ))}
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontStyle: 'italic' }}>
              Thinking...
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        style={{
          padding: '10px 14px',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          gap: 8,
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Send a message... (e.g. 'Propose how to add...' or 'Mark security as yes')"
          style={{
            flex: 1,
            padding: '8px 12px',
            borderRadius: 8,
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-canvas)',
            color: 'var(--text-primary)',
            fontSize: 13.5,
          }}
        />
        <button type="submit" className="primary-btn" disabled={!input.trim() || thinking}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Send size={13} />
            Send
          </span>
        </button>
      </form>
    </div>
  );
};
