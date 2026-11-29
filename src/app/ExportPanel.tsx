import { useEffect, useMemo, useRef, useState } from 'react'
import type { Store } from '../model/store'
import { useStore } from '../model/store'
import { TARGETS, exportFiles, type ExportFile, type Target } from '../export/files'
import { slug } from '../compile/compile'
import { shareUrl } from '../model/share'
import { Icon } from '../ui/Icon'

const KW =
  /\b(import|from|export|function|const|let|return|interface|extends|type|true|false|null|undefined|for|of|if|else|new|default)\b/
const TOKEN = new RegExp(
  [
    /(\/\*[\s\S]*?\*\/|\/\/[^\n]*|<!--[\s\S]*?-->)/.source, // comments
    /("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)/.source, // strings
    KW.source, // keywords
    /(\b\d+(?:\.\d+)?(?:px|ms|em|deg|%)?\b)/.source, // numbers
    /(<\/?[A-Za-z][\w.-]*|\/?>)/.source, // tags
    /(--[\w-]+)/.source, // custom properties
  ].join('|'),
  'g',
)
const CLS = ['c', 's', 'k', 'n', 't', 'v']

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** A small highlighter: comments, strings, keywords, numbers, tags and custom properties. */
export function highlight(src: string, lang: ExportFile['lang']): string {
  if (lang === 'md') return esc(src).replace(/^(#+ .*)$/gm, '<b class="hl-k">$1</b>').replace(/(`[^`\n]+`)/g, '<i class="hl-s">$1</i>')
  let out = ''
  let last = 0
  for (const m of src.matchAll(TOKEN)) {
    const i = m.index ?? 0
    out += esc(src.slice(last, i))
    const g = m.slice(1).findIndex((x) => x !== undefined)
    out += `<i class="hl-${CLS[g] ?? 'x'}">${esc(m[0])}</i>`
    last = i + m[0].length
  }
  return out + esc(src.slice(last))
}

export function ExportSheet({ store, onClose }: { store: Store; onClose: () => void }) {
  const d = useStore(store, (s) => s.doc.designs.find((x) => x.id === s.doc.selected) ?? s.doc.designs[0]!)
  const [target, setTarget] = useState<Target>('react-tailwind')
  const [file, setFile] = useState(0)
  const [copied, setCopied] = useState<string | null>(null)
  const files = useMemo(() => exportFiles(d, target), [d, target])
  const f = files[Math.min(file, files.length - 1)]!
  const html = useMemo(() => highlight(f.content, f.lang), [f])

  const flash = (what: string) => {
    setCopied(what)
    window.setTimeout(() => setCopied((c) => (c === what ? null : c)), 1400)
  }
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text)
      flash(what)
    } catch {
      flash('blocked')
    }
  }
  const download = () => {
    for (const x of files) {
      const url = URL.createObjectURL(new Blob([x.content], { type: 'text/plain' }))
      const a = document.createElement('a')
      a.href = url
      a.download = x.path
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
  }
  const lines = f.content.split('\n').length
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => ref.current?.focus(), [])
  const link = async () => {
    const url = await shareUrl(store.get().doc)
    // the address bar carries it too, so a reload or a bookmark keeps the button
    history.replaceState(null, '', url)
    await copy(url, 'link')
  }

  return (
    <div className="bm-export" role="dialog" aria-label="Export" tabIndex={-1} ref={ref}>
      <div className="bm-export-head">
        <button type="button" className="bm-btn-quiet" onClick={link}>
          <Icon name={copied === 'link' ? 'check' : 'link'} />
          {copied === 'link' ? 'link copied' : 'copy link'}
        </button>
        <button type="button" className="bm-btn-quiet" aria-label="Close" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <div className="bm-tabs" role="tablist" aria-label="Export as">
        {TARGETS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={t.id === target}
            aria-controls="export-code"
            tabIndex={t.id === target ? 0 : -1}
            className="bm-tab"
            onClick={() => {
              setTarget(t.id)
              setFile(0)
            }}
            onKeyDown={(e) => {
              const i = TARGETS.findIndex((x) => x.id === target)
              const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
              if (!dir) return
              const n = TARGETS[(i + dir + TARGETS.length) % TARGETS.length]!
              setTarget(n.id)
              setFile(0)
              document.getElementById(`tab-${n.id}`)?.focus()
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      {files.length > 1 && (
        <div className="bm-files" aria-label="Files">
          {files.map((x, i) => (
            <button key={x.path} type="button" className="bm-file" aria-pressed={i === file} onClick={() => setFile(i)}>
              {x.path}
            </button>
          ))}
        </div>
      )}
      <p className="bm-export-how">
        {target === 'react-tailwind' && 'Tailwind v4, React 19. Drop the files next to each other and import the component.'}
        {target === 'react-css' && 'React 18 or 19 and plain CSS. No Tailwind needed.'}
        {target === 'html' && 'One file. Open it in a browser or paste it into any page.'}
        {target === 'shadcn' && (
          <>
            Save as <code>{slug(d.name)}.json</code>, then run <code>npx shadcn@latest add ./{slug(d.name)}.json</code>
          </>
        )}
        {target === 'prompt' && 'Paste into Claude Code, Cursor or v0. It rebuilds this button exactly, shader included.'}
      </p>
      <div className="bm-code-well">
        <pre id="export-code" role="tabpanel" aria-labelledby={`tab-${target}`} tabIndex={0} className="bm-code" aria-label={`${f.path}, ${lines} lines`}>
          <code dangerouslySetInnerHTML={{ __html: html }} />
        </pre>
      </div>
      <div className="bm-export-actions">
        <button type="button" className="bm-btn-ink" onClick={() => copy(f.content, f.path)}>
          <Icon name={copied === f.path ? 'check' : 'copy'} />
          {copied === f.path ? 'copied' : target === 'prompt' ? 'copy prompt' : `copy ${f.path}`}
        </button>
        <button type="button" className="bm-btn-quiet" onClick={download}>
          <Icon name="download" />
          {files.length > 1 ? `download ${files.length} files` : 'download'}
        </button>
      </div>
      <p className="bm-sr" aria-live="polite">
        {copied === 'blocked' ? 'The browser blocked the clipboard' : copied ? `Copied ${copied}` : ''}
      </p>
    </div>
  )
}
