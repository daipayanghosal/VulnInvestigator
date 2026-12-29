import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import Prism from 'prismjs';
import 'prismjs/components/prism-json';
import 'prismjs/components/prism-bash';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-sql';
import 'prismjs/components/prism-splunk-spl';
import { FiAlertTriangle, FiCheck, FiCopy, FiTerminal } from 'react-icons/fi';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content, className = '' }) => {
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  const handleCopy = (codeText: string, id: string) => {
    navigator.clipboard.writeText(codeText);
    setCopiedCodeId(id);
    setTimeout(() => {
      setCopiedCodeId((cur) => (cur === id ? null : cur));
    }, 2000);
  };

  const getGrammarForLang = (lang: string) => {
    const l = lang.toLowerCase();
    if (l === 'spl' || l === 'splunk' || l === 'splunk-spl') {
      return { grammar: Prism.languages['splunk-spl'], id: 'splunk-spl', label: 'SPL / Splunk' };
    }
    if (l === 'elasticsearch' || l === 'elastic' || l === 'json') {
      return {
        grammar: Prism.languages['json'],
        id: 'json',
        label: l === 'elasticsearch' ? 'Elasticsearch DSL' : 'JSON',
      };
    }
    if (l === 'bash' || l === 'sh' || l === 'shell' || l === 'zsh') {
      return { grammar: Prism.languages['bash'], id: 'bash', label: 'Bash / CLI' };
    }
    if (l === 'python' || l === 'py') {
      return { grammar: Prism.languages['python'], id: 'python', label: 'Python' };
    }
    if (l === 'sql') {
      return { grammar: Prism.languages['sql'], id: 'sql', label: 'SQL' };
    }
    return { grammar: null, id: 'plain', label: lang ? lang.toUpperCase() : 'Plain text' };
  };

  const preprocessUnsupported = (rawText: string) => {
    return rawText.replace(/(\s*)\[UNSUPPORTED\]\s*/g, '\n\n[UNSUPPORTED] ');
  };

  return (
    <div className={`max-w-none text-xs sm:text-[13px] text-dpy-text leading-relaxed ${className}`}>
      <ReactMarkdown
        components={{
          code({ className: codeClassName, children, ...props }) {
            const rawString = String(children);
            const match = /language-(\w+)/.exec(codeClassName || '');
            const isBlock = Boolean(match || rawString.includes('\n'));

            if (!isBlock) {
              return (
                <code
                  className="px-1.5 py-0.5 rounded-[2px] border border-dpy-border font-mono text-[11px] font-medium bg-dpy-subtle text-dpy-text inline-block my-0.5"
                  {...props}
                >
                  {children}
                </code>
              );
            }

            const lang = match ? match[1] : '';
            const { grammar, id: prismId, label } = getGrammarForLang(lang);
            const cleanCode = rawString.replace(/\n$/, '');
            const codeHash = Math.abs(
              cleanCode.split('').reduce((acc, c) => (acc << 5) - acc + c.charCodeAt(0), 0),
            ).toString(36);

            let highlightedHtml: string | null = null;
            if (grammar) {
              try {
                highlightedHtml = Prism.highlight(cleanCode, grammar, prismId);
              } catch {
                highlightedHtml = null;
              }
            }

            return (
              <div className="my-3.5 rounded-[6px] border border-dpy-console-border bg-dpy-console text-dpy-console-text overflow-hidden">
                <div className="px-3.5 py-2 bg-dpy-console-bar border-b border-dpy-console-border flex items-center justify-between gap-2 font-mono">
                  <div className="flex items-center gap-2 min-w-0">
                    <FiTerminal className="w-3.5 h-3.5 text-[#75E69A] shrink-0" aria-hidden="true" />
                    <span className="text-[11px] font-medium text-dpy-console-text truncate">
                      {label}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopy(cleanCode, codeHash)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border border-dpy-console-border bg-dpy-console hover:bg-[#2A312D] text-dpy-console-text text-[11px] font-mono transition-colors cursor-pointer shrink-0"
                    aria-label={copiedCodeId === codeHash ? 'Copied query' : `Copy ${label} query`}
                  >
                    {copiedCodeId === codeHash ? (
                      <>
                        <FiCheck className="w-3 h-3 text-[#75E69A]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <FiCopy className="w-3 h-3" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <pre className="p-4 overflow-x-auto font-mono text-[11.5px] leading-relaxed select-text bg-dpy-console text-dpy-console-text m-0">
                  {highlightedHtml !== null ? (
                    <code
                      className={`language-${prismId}`}
                      dangerouslySetInnerHTML={{ __html: highlightedHtml }}
                    />
                  ) : (
                    <code>{cleanCode}</code>
                  )}
                </pre>
              </div>
            );
          },

          strong({ children }) {
            return (
              <strong className="font-semibold text-dpy-text">
                {children}
              </strong>
            );
          },

          em({ children }) {
            return <em className="italic text-dpy-muted">{children}</em>;
          },

          p({ children }) {
            const hasUnsupported = React.Children.toArray(children).some(
              (child) => typeof child === 'string' && child.includes('[UNSUPPORTED]'),
            );

            if (hasUnsupported) {
              const cleanedChildren = React.Children.map(children, (child) => {
                if (typeof child === 'string') {
                  return child.replace(/\[UNSUPPORTED\]/g, '').trimStart();
                }
                return child;
              });

              return (
                <div
                  role="note"
                  className="my-3 p-3.5 rounded-[4px] border border-dpy-oxide bg-dpy-danger-tint text-dpy-danger-text flex items-start gap-2.5"
                >
                  <FiAlertTriangle className="w-4 h-4 text-dpy-oxide shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-xs leading-relaxed">
                    <span className="font-mono font-semibold text-[11px] block mb-1">
                      Unverified claim (no matching log evidence)
                    </span>
                    <div className="text-dpy-text">{cleanedChildren}</div>
                  </div>
                </div>
              );
            }

            return <p className="mb-2.5 leading-relaxed font-sans">{children}</p>;
          },

          ul({ children }) {
            return <ul className="list-disc pl-5 space-y-1 my-2 leading-relaxed">{children}</ul>;
          },

          ol({ children }) {
            return <ol className="list-decimal pl-5 space-y-1 my-2 leading-relaxed">{children}</ol>;
          },

          li({ children }) {
            return <li className="pl-0.5 leading-relaxed font-sans">{children}</li>;
          },
        }}
      >
        {preprocessUnsupported(content)}
      </ReactMarkdown>
    </div>
  );
};
