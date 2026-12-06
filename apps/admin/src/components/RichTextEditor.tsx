import { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Quote,
  Link as LinkIcon,
  Heading2,
  Heading3,
  AlignLeft,
  AlignCenter,
  Code,
  RemoveFormatting,
} from 'lucide-react';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = 'Write your story or switch to HTML mode to paste custom HTML...',
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const [htmlMode, setHtmlMode] = useState(false);

  useEffect(() => {
    const el = editorRef.current;
    if (!el || htmlMode) return;
    if (el.innerHTML !== value) {
      el.innerHTML = value || '';
    }
  }, [value, htmlMode]);

  const exec = (command: string, commandValue?: string) => {
    if (htmlMode) return;
    editorRef.current?.focus();
    document.execCommand(command, false, commandValue);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const handleLink = () => {
    if (htmlMode) return;
    const url = window.prompt('Enter link URL (https://...)');
    if (url) {
      exec('createLink', url);
    }
  };

  return (
    <div className="border border-gray-300 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-1 border-b bg-gray-50 px-2 py-1.5">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            disabled={htmlMode}
            onClick={() => exec('bold')}
            title="Bold"
            className="rounded p-1.5 text-gray-700 hover:bg-gray-200 disabled:opacity-40"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={htmlMode}
            onClick={() => exec('italic')}
            title="Italic"
            className="rounded p-1.5 text-gray-700 hover:bg-gray-200 disabled:opacity-40"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={htmlMode}
            onClick={() => exec('underline')}
            title="Underline"
            className="rounded p-1.5 text-gray-700 hover:bg-gray-200 disabled:opacity-40"
          >
            <Underline className="h-3.5 w-3.5" />
          </button>
          <span className="mx-1 h-4 w-px bg-gray-300" />
          <button
            type="button"
            disabled={htmlMode}
            onClick={() => exec('formatBlock', '<h2>')}
            title="Heading 2"
            className="rounded p-1.5 text-gray-700 hover:bg-gray-200 disabled:opacity-40"
          >
            <Heading2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={htmlMode}
            onClick={() => exec('formatBlock', '<h3>')}
            title="Heading 3"
            className="rounded p-1.5 text-gray-700 hover:bg-gray-200 disabled:opacity-40"
          >
            <Heading3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={htmlMode}
            onClick={() => exec('formatBlock', '<p>')}
            title="Paragraph"
            className="rounded px-1.5 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-200 disabled:opacity-40"
          >
            P
          </button>
          <span className="mx-1 h-4 w-px bg-gray-300" />
          <button
            type="button"
            disabled={htmlMode}
            onClick={() => exec('insertUnorderedList')}
            title="Bullet List"
            className="rounded p-1.5 text-gray-700 hover:bg-gray-200 disabled:opacity-40"
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={htmlMode}
            onClick={() => exec('insertOrderedList')}
            title="Numbered List"
            className="rounded p-1.5 text-gray-700 hover:bg-gray-200 disabled:opacity-40"
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={htmlMode}
            onClick={() => exec('formatBlock', '<blockquote>')}
            title="Quote"
            className="rounded p-1.5 text-gray-700 hover:bg-gray-200 disabled:opacity-40"
          >
            <Quote className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={htmlMode}
            onClick={handleLink}
            title="Insert Link"
            className="rounded p-1.5 text-gray-700 hover:bg-gray-200 disabled:opacity-40"
          >
            <LinkIcon className="h-3.5 w-3.5" />
          </button>
          <span className="mx-1 h-4 w-px bg-gray-300" />
          <button
            type="button"
            disabled={htmlMode}
            onClick={() => exec('justifyLeft')}
            title="Align Left"
            className="rounded p-1.5 text-gray-700 hover:bg-gray-200 disabled:opacity-40"
          >
            <AlignLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={htmlMode}
            onClick={() => exec('justifyCenter')}
            title="Align Center"
            className="rounded p-1.5 text-gray-700 hover:bg-gray-200 disabled:opacity-40"
          >
            <AlignCenter className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={htmlMode}
            onClick={() => exec('removeFormat')}
            title="Clear Formatting"
            className="rounded p-1.5 text-gray-700 hover:bg-gray-200 disabled:opacity-40"
          >
            <RemoveFormatting className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setHtmlMode((prev) => !prev)}
          className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold uppercase ${
            htmlMode
              ? 'bg-charcoal text-ivory'
              : 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-100'
          }`}
        >
          <Code className="h-3 w-3" />
          {htmlMode ? 'Visual' : 'HTML'}
        </button>
      </div>

      {htmlMode ? (
        <textarea
          rows={8}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full resize-y bg-gray-950 p-3 font-mono text-xs text-emerald-200 outline-none"
        />
      ) : (
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={(e) => onChange(e.currentTarget.innerHTML)}
          data-placeholder={placeholder}
          className="min-h-[160px] max-h-[360px] overflow-y-auto p-3 text-sm leading-relaxed outline-none [&_a]:text-terracotta [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-terracotta [&_blockquote]:pl-3 [&_blockquote]:italic [&_h2]:mt-3 [&_h2]:font-serif [&_h2]:text-xl [&_h2]:font-medium [&_h3]:mt-2 [&_h3]:font-serif [&_h3]:text-lg [&_h3]:font-medium [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5"
        />
      )}
    </div>
  );
}
