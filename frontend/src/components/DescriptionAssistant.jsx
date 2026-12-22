import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Loader2, RotateCcw, Sparkles, X } from 'lucide-react';
import { getDescriptionSuggestions } from '../api/organizer';

const TYPE_STYLES = {
  grammar: 'text-cyan-300',
  clarity: 'text-brand-violet',
  engaging: 'text-brand-magenta',
};

const TYPE_LABELS = {
  grammar: 'Grammar',
  clarity: 'Clarity',
  engaging: 'Engagement',
};

/**
 * Compact inline writing suggestions shown directly beneath the Description textarea
 * while the organizer types, without a heavy card or auto-replacing their text.
 */
export default function DescriptionAssistant({
  title = '',
  category = '',
  city = '',
  venue = '',
  artist = '',
  description = '',
  onApply,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [dismissedIds, setDismissedIds] = useState([]);
  const [expandedId, setExpandedId] = useState(null);
  const [undoSnapshot, setUndoSnapshot] = useState(null);

  const reqSeqRef = useRef(0);
  const debounceRef = useRef(null);

  const fetchSuggestions = useCallback(
    async (currentDesc) => {
      const trimmed = (currentDesc || '').trim();
      if (trimmed.length < 20) {
        setSuggestions([]);
        setError('');
        setLoading(false);
        return;
      }

      const seq = ++reqSeqRef.current;
      setLoading(true);
      setError('');

      try {
        const res = await getDescriptionSuggestions({
          title,
          category,
          city,
          venue,
          artist,
          description: trimmed,
          mode: 'auto',
        });
        if (seq !== reqSeqRef.current) return;
        setSuggestions(res?.suggestions || []);
        setDismissedIds([]);
        setExpandedId(null);
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        setError(err?.message || '');
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [title, category, city, venue, artist]
  );

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    const trimmed = (description || '').trim();
    if (trimmed.length < 20) {
      setSuggestions([]);
      setError('');
      setLoading(false);
      return undefined;
    }

    debounceRef.current = setTimeout(() => {
      fetchSuggestions(description);
    }, 950);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [description, fetchSuggestions]);

  const visibleSuggestions = suggestions.filter(
    (s) =>
      !dismissedIds.includes(s.id) &&
      s.suggested_text?.trim() &&
      s.suggested_text.trim() !== description.trim()
  );

  const handleAccept = (item) => {
    if (!onApply) return;
    setUndoSnapshot(description);
    onApply(item.suggested_text);
    setDismissedIds((prev) => [...prev, item.id]);
    setExpandedId(null);
  };

  const handleDismiss = (id) => {
    setDismissedIds((prev) => [...prev, id]);
    if (expandedId === id) setExpandedId(null);
  };

  const handleUndo = () => {
    if (undoSnapshot === null || !onApply) return;
    onApply(undoSnapshot);
    setUndoSnapshot(null);
  };

  if (
    description.trim().length < 20 &&
    !loading &&
    !error &&
    undoSnapshot === null
  ) {
    return null;
  }

  return (
    <div className="mt-1.5 space-y-1.5" aria-live="polite">
      {(loading || undoSnapshot !== null || error) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 px-0.5">
          {loading ? (
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="w-3 h-3 animate-spin text-brand-violet" />
              Checking writing suggestions...
            </span>
          ) : error ? (
            <span className="text-rose-300/90">{error}</span>
          ) : (
            <span />
          )}

          {undoSnapshot !== null && (
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex items-center gap-1 text-amber-200 hover:text-amber-100 font-medium"
            >
              <RotateCcw className="w-3 h-3" />
              Undo applied suggestion
            </button>
          )}
        </div>
      )}

      {visibleSuggestions.length > 0 && (
        <div className="space-y-1">
          {visibleSuggestions.map((item) => {
            const isExpanded = expandedId === item.id;
            return (
              <div
                key={item.id}
                className="rounded-lg bg-white/[0.03] border border-white/10 px-2.5 py-1.5 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : item.id)}
                    className="flex items-center gap-1.5 text-left min-w-0 flex-1 group"
                  >
                    <Sparkles
                      className={`w-3 h-3 shrink-0 ${
                        TYPE_STYLES[item.type] || 'text-brand-violet'
                      }`}
                    />
                    <span
                      className={`font-semibold shrink-0 ${
                        TYPE_STYLES[item.type] || 'text-brand-violet'
                      }`}
                    >
                      {TYPE_LABELS[item.type] || item.title}:
                    </span>
                    <span className="text-slate-300 group-hover:text-white truncate">
                      {item.reason}
                    </span>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleAccept(item)}
                      className="px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                    >
                      <Check className="w-3 h-3" />
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDismiss(item.id)}
                      aria-label={`Dismiss ${item.title}`}
                      className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <p className="text-[11px] text-slate-300/90 pl-4.5 pt-0.5 leading-relaxed whitespace-pre-line border-t border-white/5">
                    {item.suggested_text}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
