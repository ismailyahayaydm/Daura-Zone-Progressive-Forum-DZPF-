import { useState } from 'react';
import { Loader2, RotateCcw, Sparkles } from 'lucide-react';

interface AiRewriteButtonProps {
  /** Current text value to rewrite when written in English. */
  value: string;
  /** Brief label sent to the server so Gemini matches the right tone (e.g. "Broadcast Notice"). */
  context: string;
  /** Called with the rewritten text (or restored previous text on Undo). */
  onChange: (nextValue: string) => void;
  /** Optional compact label override. */
  label?: string;
  /** Optional callback fired after text changes (e.g. reset review checkbox). */
  onAfterChange?: () => void;
  /** Disabled state from parent. */
  disabled?: boolean;
}

/**
 * Reusable inline AI Rewrite control for English message boxes.
 * Calls POST /api/rewrite-letter (server-side Gemini). Leaves non-English text
 * untouched, never invents facts, and offers one-click Undo.
 */
export function AiRewriteButton({
  value,
  context,
  onChange,
  label = 'AI Rewrite (English)',
  onAfterChange,
  disabled = false,
}: AiRewriteButtonProps) {
  const [loading, setLoading] = useState(false);
  const [prevValue, setPrevValue] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState<'success' | 'info'>('success');
  const [error, setError] = useState('');

  const handleRewrite = async () => {
    setError('');
    setNotice('');
    if (!value.trim()) {
      setError('Type a message first before using AI Rewrite.');
      return;
    }
    setLoading(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18_000);
    try {
      const response = await fetch('/api/rewrite-letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: value, context }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Could not rewrite text right now.');
        return;
      }
      if (data.skipped) {
        setNoticeTone('info');
        setNotice(data.notice || 'AI Rewrite only rewrites messages written in English.');
        return;
      }
      if (data.rewritten) {
        setPrevValue(value);
        onChange(data.rewritten);
        onAfterChange?.();
        setNoticeTone('success');
        setNotice('Done! Rewritten in clear, simple English above. Tap Undo anytime to revert.');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('Request took too long. Please check your internet and tap AI Rewrite again.');
      } else {
        setError(err instanceof Error ? err.message : 'Network error calling rewrite service.');
      }
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  };

  const handleUndo = () => {
    if (prevValue === null) return;
    onChange(prevValue);
    setPrevValue(null);
    setNotice('');
    setError('');
    onAfterChange?.();
  };

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <div className="inline-flex items-center gap-2">
        {prevValue !== null && (
          <button
            type="button"
            onClick={handleUndo}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52635D] hover:text-[#0F1E1A] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Undo
          </button>
        )}
        <button
          type="button"
          onClick={handleRewrite}
          disabled={disabled || loading || !value.trim()}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0B5345] bg-[#EAF2EF] border border-[#0B5345]/25 rounded-md hover:bg-[#d7e8e1] disabled:opacity-50 whitespace-nowrap cursor-pointer"
        >
          {loading ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Sparkles className="w-3 h-3" />
          )}
          {label}
        </button>
      </div>
      {notice && (
        <div
          className={`text-[11px] rounded-md px-2.5 py-1 text-left max-w-md border ${
            noticeTone === 'success'
              ? 'bg-[#EAF2EF] text-[#0B5345] border-[#0B5345]/25'
              : 'bg-[#FCF6DE] text-[#0F1E1A] border-[#D4AC0D]/40'
          }`}
        >
          {notice}
        </div>
      )}
      {error && (
        <div className="text-[11px] bg-red-50 text-red-700 border border-red-200 rounded-md px-2.5 py-1 text-left max-w-md">
          {error}
        </div>
      )}
    </div>
  );
}
