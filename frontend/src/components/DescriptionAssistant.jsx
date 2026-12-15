import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  RotateCcw,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { getDescriptionSuggestions } from '../api/organizer';

const MODES = [
  { id: 'auto', label: 'All Suggestions' },
  { id: 'grammar', label: 'Fix Grammar' },
  { id: 'clarity', label: 'Improve Clarity' },
  { id: 'engaging', label: 'Make Engaging' },
];

const TYPE_STYLES = {
  grammar: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
  clarity: 'bg-brand-violet/20 text-purple-200 border-brand-violet/40',
  engaging: 'bg-brand-magenta/20 text-pink-200 border-brand-magenta/40',
};

/**
 * Inline AI Writing Assistant rendered smoothly beneath organizer description fields.
 * Never overwrites the organizer's draft unless the organizer clicks Accept.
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
  const [mode, setMode] = useState('auto');
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [source, setSource] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [dismissedIds, setDismissedIds] = useState([]);
  const [undoSnapshot, setUndoSnapshot] = useState(null);

  const reqSeqRef = useRef(0);
  const debounceRef = useRef(null);

  const fetchSuggestions = useCallback(
    async (requestedMode, currentDesc) => {
      const trimmed = (currentDesc || '').trim();
      if (trimmed.length < 12) {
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
          mode: requestedMode,
        });
        if (seq !== reqSeqRef.current) return;
        setSource(res?.source || 'builtin');
        setSuggestions(res?.suggestions || []);
        setDismissedIds([]);
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        setError(err?.message || 'Unable to generate writing suggestions right now.');
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [title, category, city, venue, artist]
  );

  // Debounced live assistance while organizer types (non-blocking)
  useEffect(() => {
    if (!enabled) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);

    const trimmed = (description || '').trim();
    if (trimmed.length < 12) {
      setSuggestions([]);
      setError('');
      return;
    }

    debounceRef.current = setTimeout(() => {
      fetchSuggestions(mode, description);
    }, 850);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [description, mode, enabled, fetchSuggestions]);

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
  };

  const handleDismiss = (id) => {
    setDismissedIds((prev) => [...prev, id]);
  };

  const handleUndo = () => {
    if (undoSnapshot === null || !onApply) return;
    onApply(undoSnapshot);
    setUndoSnapshot(null);
  };

  return (
    <div className="mt-2.5 rounded-2xl bg-[#101B3D]/55 border border-white/10 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          <Sparkles className="w-3.5 h-3.5 text-brand-fuchsia" />
          <span>Writing Assistant</span>
          {source && visibleSuggestions.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-medium text-slate-400">
              {source === 'builtin' ? 'Smart Assist' : source.toUpperCase()}
            </span>
          )}
          {loading && (
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 font-normal">
              <Loader2 className="w-3 h-3 animate-spin text-brand-violet" />
              Analyzing draft...
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {undoSnapshot !== null && (
            <button
              type="button"
              onClick={handleUndo}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-medium text-amber-200 inline-flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Undo apply
            </button>
          )}
          {enabled &&
            MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id);
                  if (description.trim().length >= 12) {
                    fetchSuggestions(m.id, description);
                  }
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  mode === m.id
                    ? 'bg-brand-violet/30 border-brand-violet/60 text-white'
                    : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {m.label}
              </button>
            ))}
          <button
            type="button"
            onClick={() => setEnabled((prev) => !prev)}
            className="px-2 py-1 rounded-lg text-[11px] text-slate-400 hover:text-white transition-colors"
          >
            {enabled ? 'Pause' : 'Enable'}
          </button>
        </div>
      </div>

      {!enabled ? (
        <p className="text-xs text-slate-400">
          Writing suggestions are paused. Click Enable anytime for grammar and clarity tips.
        </p>
      ) : description.trim().length < 12 ? (
        <p className="text-xs text-slate-400 flex items-center gap-1.5">
          <Wand2 className="w-3.5 h-3.5 text-brand-violet shrink-0" />
          Type a short description (12+ characters) to receive contextual grammar, clarity, and engagement suggestions.
        </p>
      ) : error ? (
        <div
          role="alert"
          className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : visibleSuggestions.length === 0 && !loading ? (
        <p className="text-xs text-slate-400">
          Your draft already looks crisp! Try switching suggestion modes above for another angle.
        </p>
      ) : (
        <div className="space-y-2">
          {visibleSuggestions.map((item) => (
            <div
              key={item.id}
              className="rounded-xl bg-surface-950/70 border border-white/10 p-3 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      TYPE_STYLES[item.type] || TYPE_STYLES.clarity
                    }`}
                  >
                    {item.title}
                  </span>
                  <span className="text-[11px] text-slate-400">{item.reason}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAccept(item)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1 transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDismiss(item.id)}
                    aria-label={`Dismiss ${item.title}`}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line">
                {item.suggested_text}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
