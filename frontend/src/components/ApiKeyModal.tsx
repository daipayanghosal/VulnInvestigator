import React, { useEffect, useState } from 'react';
import { FiCheck, FiExternalLink, FiKey, FiTrash2, FiX } from 'react-icons/fi';
import { getStoredApiKey, setStoredApiKey } from '../utils/gemini';
import { Button } from './common/Button';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onKeySaved: (hasKey: boolean) => void;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  onClose,
  onKeySaved,
}) => {
  const [apiKey, setApiKey] = useState(getStoredApiKey());
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setStoredApiKey(apiKey);
    setIsSaved(true);
    onKeySaved(Boolean(apiKey.trim()));
    setTimeout(() => {
      setIsSaved(false);
      onClose();
    }, 600);
  };

  const handleClear = () => {
    setApiKey('');
    setStoredApiKey('');
    onKeySaved(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071B10]/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-[10px] border border-dpy-border bg-dpy-surface dpy-modal-shadow overflow-hidden">
        <div className="px-5 py-4 border-b border-dpy-border bg-dpy-subtle flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[6px] border border-dpy-border bg-dpy-surface text-dpy-primary-text flex items-center justify-center shrink-0">
              <FiKey className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="api-key-modal-title"
                className="font-display text-sm font-bold text-dpy-text truncate"
              >
                Gemini API Key
              </h2>
              <p className="text-[11px] text-dpy-muted">
                Stored locally in browser for AI reports
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close API key modal"
            className="w-7 h-7 rounded-[4px] border border-transparent text-dpy-muted hover:text-dpy-text hover:bg-dpy-raised hover:border-dpy-border flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <FiX className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div>
            <label
              htmlFor="gemini-api-key-input"
              className="block text-xs font-medium text-dpy-text mb-1.5"
            >
              API Key
            </label>
            <input
              id="gemini-api-key-input"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIzaSy..."
              autoFocus
              className="w-full px-3 py-2 text-xs font-mono rounded-[6px] border border-dpy-border bg-dpy-bg text-dpy-text placeholder:text-dpy-muted/70 focus:border-dpy-primary transition-colors"
            />
            <p className="mt-2 text-[11px] text-dpy-muted leading-relaxed">
              Saved locally in <code className="font-mono text-dpy-text">localStorage</code> and sent directly from your browser to Google without an intermediary server.
            </p>
          </div>

          <div className="p-3.5 rounded-[6px] border border-dpy-border bg-dpy-subtle text-xs">
            <span className="font-medium text-dpy-text block mb-1">
              Need an API key?
            </span>
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="text-dpy-primary-text font-medium inline-flex items-center gap-1 underline underline-offset-2 hover:opacity-80 transition-opacity"
            >
              <span>Create a key in Google AI Studio</span>
              <FiExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-dpy-border">
            <Button
              type="button"
              variant="danger"
              size="sm"
              icon={<FiTrash2 className="w-3.5 h-3.5" />}
              onClick={handleClear}
            >
              Clear
            </Button>
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                icon={isSaved ? <FiCheck className="w-3.5 h-3.5" /> : undefined}
              >
                {isSaved ? 'Saved' : 'Save key'}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
