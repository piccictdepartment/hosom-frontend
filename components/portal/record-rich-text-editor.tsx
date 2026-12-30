'use client';

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Code2, Copy, Redo2, Undo2 } from 'lucide-react';
import type Quill from 'quill';

type RecordRichTextEditorProps = {
  initialHtml: string;
  onChange: (html: string) => void;
  onMentionQueryChange?: (query: string | undefined) => void;
  onMentionPositionChange?: (position: { top: number; left: number } | null) => void;
  label?: string;
  placeholder?: string;
  showCopyHtml?: boolean;
  ref?: Ref<RichTextEditorHandle>;
};

export type RichTextEditorHandle = {
  insertMention: (name: string) => void;
};

export function RecordRichTextEditor({ initialHtml, onChange, onMentionQueryChange, onMentionPositionChange, label = 'Description', placeholder = 'Write the record description…', showCopyHtml = true, ref }: RecordRichTextEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<Quill | null>(null);
  const cursorRef = useRef<number | null>(null);
  const mentionActiveRef = useRef(false);
  const mentionTriggerPendingRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [wordCount, setWordCount] = useState(0);
  const [showHtml, setShowHtml] = useState(false);
  const [sourceHtml, setSourceHtml] = useState('');
  const [copyStatus, setCopyStatus] = useState('Copy HTML');

  useImperativeHandle(ref, () => ({
    insertMention(name: string) {
      const editor = editorRef.current;
      if (!editor) return;
      const index = cursorRef.current ?? editor.getLength() - 1;
      const beforeCursor = editor.getText(0, index);
      const match = beforeCursor.match(/(?:^|\s)@([^\n@]*)$/);
      if (!match) return;
      const start = index - match[1].length - 1;
      editor.deleteText(start, index - start, 'user');
      editor.insertText(start, `@${name}`, { bold: true }, 'user');
      editor.insertText(start + name.length + 1, ' ', { bold: false }, 'user');
      editor.setSelection(start + name.length + 2, 0, 'user');
      editor.format('bold', false, 'silent');
      mentionTriggerPendingRef.current = false;
      mentionActiveRef.current = false;
      onMentionQueryChange?.(undefined);
      onMentionPositionChange?.(null);
      editor.focus();
    },
  }), [onMentionQueryChange, onMentionPositionChange]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let mentionFrame = 0;
    let cleanupEditor = () => {};

    void import('quill').then(({ default: Quill }) => {
      if (cancelled) return;
      const editorElement = document.createElement('div');
      host.appendChild(editorElement);
      const editor = new Quill(editorElement, {
        theme: 'snow',
        placeholder,
        modules: {
          toolbar: [
            [{ header: [1, 2, 3, false] }],
            [{ font: [] }, { size: ['small', false, 'large', 'huge'] }],
            ['bold', 'italic', 'underline', 'strike'],
            [{ color: [] }, { background: [] }],
            [{ list: 'ordered' }, { list: 'bullet' }],
            [{ align: [] }, 'blockquote'],
            ['link', 'clean'],
          ],
        },
      });
      editor.root.setAttribute('aria-label', label);
      editor.root.setAttribute('aria-multiline', 'true');

      if (initialHtml) editor.clipboard.dangerouslyPasteHTML(initialHtml, 'silent');
      editorRef.current = editor;
      setReady(true);
      const updateMentionPosition = (index: number) => {
        if (!onMentionPositionChange) return;
        const bounds = editor.getBounds(index);
        if (!bounds) return;
        const container = editor.container.getBoundingClientRect();
        const left = Math.max(12, Math.min(container.left + bounds.left, window.innerWidth - 292));
        const below = container.top + bounds.bottom + 8;
        const above = container.top + bounds.top - 208;
        const top = below + 200 > window.innerHeight && above >= 12 ? above : Math.max(12, Math.min(below, window.innerHeight - 212));
        onMentionPositionChange({ top, left });
      };
      const updateMention = (index: number | null) => {
        cursorRef.current = index;
        if (!onMentionQueryChange) return;
        if (!mentionActiveRef.current) {
          onMentionQueryChange(undefined);
          onMentionPositionChange?.(null);
          return;
        }
        const beforeCursor = index === null ? '' : editor.getText(0, index);
        const query = beforeCursor.match(/(?:^|\s)@([^\n@]*)$/)?.[1];
        mentionActiveRef.current = query !== undefined;
        onMentionQueryChange(query);
        if (query !== undefined && index !== null) updateMentionPosition(index);
        else onMentionPositionChange?.(null);
      };
      const updateCount = () => {
        const words = editor.getText().trim().match(/\S+/g);
        setWordCount(words?.length ?? 0);
      };
      updateCount();
      const handleChange = (delta: { ops?: Array<{ insert?: unknown }> }, _oldDelta: unknown, source: string) => {
        if (source === 'user' && delta.ops?.some((operation) => typeof operation.insert === 'string' && operation.insert.includes('@'))) {
          mentionTriggerPendingRef.current = true;
        }
        onChange(editor.root.innerHTML);
        updateCount();
        setCopyStatus('Copy HTML');
        window.cancelAnimationFrame(mentionFrame);
        mentionFrame = window.requestAnimationFrame(() => {
          if (mentionTriggerPendingRef.current) mentionActiveRef.current = true;
          mentionTriggerPendingRef.current = false;
          updateMention(editor.getSelection()?.index ?? cursorRef.current);
        });
      };
      const handleSelection = (range: { index: number } | null) => {
        if (range) {
          cursorRef.current = range.index;
          if (!mentionTriggerPendingRef.current) updateMention(range.index);
        }
      };
      editor.on('text-change', handleChange);
      editor.on('selection-change', handleSelection);
      const repositionMention = () => {
        if (mentionActiveRef.current && cursorRef.current !== null) updateMentionPosition(cursorRef.current);
      };
      document.addEventListener('scroll', repositionMention, true);
      window.addEventListener('resize', repositionMention);
      cleanupEditor = () => {
        window.cancelAnimationFrame(mentionFrame);
        editor.off('text-change', handleChange);
        editor.off('selection-change', handleSelection);
        document.removeEventListener('scroll', repositionMention, true);
        window.removeEventListener('resize', repositionMention);
        editorRef.current = null;
        cursorRef.current = null;
        mentionActiveRef.current = false;
        mentionTriggerPendingRef.current = false;
        onMentionPositionChange?.(null);
        host.replaceChildren();
      };
    });

    return () => {
      cancelled = true;
      cleanupEditor();
    };
  }, [initialHtml, onChange, onMentionQueryChange, onMentionPositionChange, label, placeholder]);

  function changeHistory(direction: 'undo' | 'redo') {
    const history = editorRef.current?.getModule('history') as { undo: () => void; redo: () => void } | undefined;
    history?.[direction]();
  }

  function toggleHtml() {
    if (!showHtml) setSourceHtml(editorRef.current?.root.innerHTML ?? '');
    setShowHtml((current) => !current);
  }

  async function copyHtml() {
    try {
      await navigator.clipboard.writeText(editorRef.current?.root.innerHTML ?? '');
      setCopyStatus('Copied');
    } catch {
      setCopyStatus('Copy unavailable');
    }
  }

  return (
    <div className="record-quill-editor">
      <div ref={hostRef} hidden={showHtml} />
      {showHtml && (
        <textarea
          aria-label="Description HTML source"
          className="record-quill-source"
          value={sourceHtml}
          readOnly
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
      <div className="record-quill-footer">
        <div className="record-quill-actions">
          <button type="button" onClick={() => changeHistory('undo')} disabled={!ready || showHtml} title="Undo (Ctrl+Z)"><Undo2 size={16} /> Undo</button>
          <button type="button" onClick={() => changeHistory('redo')} disabled={!ready || showHtml} title="Redo (Ctrl+Y)"><Redo2 size={16} /> Redo</button>
          <button type="button" onClick={toggleHtml} disabled={!ready} aria-pressed={showHtml}><Code2 size={16} /> {showHtml ? 'Back to editor' : 'View HTML'}</button>
        </div>
        <div className="record-quill-actions">
          <span className="record-quill-count">{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
          {showCopyHtml && <button type="button" onClick={() => void copyHtml()} disabled={!ready}><Copy size={16} /> {copyStatus}</button>}
        </div>
      </div>
    </div>
  );
}
