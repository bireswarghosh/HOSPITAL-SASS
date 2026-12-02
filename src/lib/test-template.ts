const MAX_TEMPLATE_BYTES = 512 * 1024

const ALLOWED_TAGS = new Set([
  'p', 'br', 'div', 'span', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'sub', 'sup',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'blockquote', 'pre', 'code', 'hr',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
  'a', 'img', 'font',
  'label', 'section', 'article', 'figure', 'figcaption', 'small', 'mark',
])

const VOID_TAGS = new Set(['br', 'hr', 'img', 'col'])

// when one of these appears, its entire content is discarded as well as the tag
// itself, so raw text (css, js) can never leak out as visible document text
const SKIP_CONTENT_TAGS = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'noscript',
  'template', 'head', 'title', 'form', 'select', 'textarea', 'button', 'applet', 'frameset',
])

// presentational-only legacy attributes: no scripting or navigation risk, and the
// Word-generated report templates rely on align="center" for their layout
const GLOBAL_ATTRS = new Set(['style', 'class', 'title', 'dir', 'lang', 'align', 'valign'])

const TAG_ATTRS: Record<string, Set<string>> = {
  a: new Set(['href', 'target', 'rel']),
  img: new Set(['src', 'alt', 'width', 'height', 'border']),
  font: new Set(['color', 'face', 'size']),
  table: new Set(['border', 'cellpadding', 'cellspacing', 'width', 'align', 'bgcolor']),
  td: new Set(['colspan', 'rowspan', 'align', 'valign', 'width', 'height', 'bgcolor', 'nowrap']),
  th: new Set(['colspan', 'rowspan', 'align', 'valign', 'width', 'height', 'bgcolor', 'nowrap', 'scope']),
  tr: new Set(['align', 'valign', 'bgcolor', 'height']),
  col: new Set(['span', 'width', 'align', 'valign']),
  colgroup: new Set(['span', 'width', 'align', 'valign']),
  ol: new Set(['start', 'type']),
  li: new Set(['value', 'type']),
  hr: new Set(['width', 'align', 'size', 'noshade']),
}

const URL_ATTRS = new Set(['href', 'src'])
const SAFE_URL = /^(https?:|mailto:|tel:)/i
const UNSAFE_CSS = /(expression\s*\(|javascript\s*:|vbscript\s*:|behaviou?r\s*:|@import|-moz-binding|url\s*\(\s*['"]?\s*(javascript|vbscript|data):)/i
const ATTR_NAME = /^[a-z][a-z0-9-]*$/

export type TemplateValidation =
  | { ok: true; html: string }
  | { ok: false; error: string }

const escapeText = (s: string) =>
  s.replace(/&(?!#?[a-z0-9]+;)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const cleanAttrs = (raw: string, tag: string): string => {
  const allowed = TAG_ATTRS[tag]
  const kept: string[] = []
  const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  let m: RegExpExecArray | null
  while ((m = attrRe.exec(raw)) !== null) {
    const name = m[1].toLowerCase()
    if (name.startsWith('on')) continue
    if (name === 'srcset' || name === 'formaction' || name === 'xlink:href') continue
    if (!ATTR_NAME.test(name)) continue
    const isAllowed = GLOBAL_ATTRS.has(name) || (allowed ? allowed.has(name) : false)
    if (!isAllowed) continue
    const value = m[2] ?? m[3] ?? m[4] ?? ''
    if (URL_ATTRS.has(name) && !SAFE_URL.test(value.trim())) continue
    if (name === 'style' && UNSAFE_CSS.test(value)) continue
    if (name === 'target') {
      kept.push('target="_blank"', 'rel="noopener noreferrer"')
      continue
    }
    kept.push(`${name}="${escapeText(value).replace(/"/g, '&quot;')}"`)
  }
  return kept.join(' ')
}

/**
 * Allowlist sanitizer for lab report templates.
 *
 * The real security boundary for rendering is the opaque-origin sandboxed iframe
 * in the viewer; this pass keeps stored data clean and gives a second layer.
 */
export function sanitizeTemplateHtml(input: unknown): TemplateValidation {
  if (input === null || input === undefined) return { ok: true, html: '' }
  if (typeof input !== 'string') return { ok: false, error: 'Template must be HTML text' }

  const raw = input.replace(/\0/g, '')
  if (Buffer.byteLength(raw, 'utf8') > MAX_TEMPLATE_BYTES) {
    return {
      ok: false,
      error: `Template is too large (maximum ${Math.floor(MAX_TEMPLATE_BYTES / 1024)} KB)`,
    }
  }

  // strip comments, CDATA and processing instructions before tokenising
  const cleaned = raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')

  const out: string[] = []
  const open: string[] = []
  let depthGuard = 0
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g
  let cursor = 0
  let m: RegExpExecArray | null

  while ((m = tagRe.exec(cleaned)) !== null) {
    if (++depthGuard > 20000) break
    out.push(escapeText(cleaned.slice(cursor, m.index)))
    cursor = m.index + m[0].length

    const isClose = m[0][1] === '/'
    const tag = m[1].toLowerCase()

    if (!ALLOWED_TAGS.has(tag)) {
      // drop the whole subtree for tags whose text content must not be shown
      if (!isClose && SKIP_CONTENT_TAGS.has(tag)) {
        const closeRe = new RegExp(`</${tag}\\s*>`, 'i')
        const rest = cleaned.slice(cursor)
        const found = rest.match(closeRe)
        cursor += found ? found.index! + found[0].length : rest.length
        tagRe.lastIndex = cursor
      }
      continue
    }

    if (isClose) {
      const at = open.lastIndexOf(tag)
      if (at === -1) continue
      while (open.length > at) out.push(`</${open.pop()}>`)
      continue
    }

    const attrs = cleanAttrs(m[2] ?? '', tag)
    if (VOID_TAGS.has(tag)) {
      out.push(`<${tag}${attrs ? ` ${attrs}` : ''}>`)
      continue
    }
    out.push(`<${tag}${attrs ? ` ${attrs}` : ''}>`)
    open.push(tag)
  }

  out.push(escapeText(cleaned.slice(cursor)))
  while (open.length) out.push(`</${open.pop()}>`)

  return { ok: true, html: out.join('') }
}

export const TEMPLATE_MAX_BYTES = MAX_TEMPLATE_BYTES

/**
 * Drive exports a whole document (`<html><head><style>…`), but the templates
 * in this database are body fragments. Pulling out the body keeps an imported
 * template the same shape as the 350+ that are already stored, and drops the
 * generated stylesheet.
 */
export function toTemplateFragment(input: string): string {
  const html = String(input ?? '').trim()
  if (!html) return ''

  const body = /<body\b[^>]*>([\s\S]*?)<\/body\s*>/i.exec(html)
  const inner = body ? body[1] : html

  return inner
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<meta\b[^>]*>/gi, '')
    .replace(/<link\b[^>]*>/gi, '')
    .replace(/<title\b[^>]*>[\s\S]*?<\/title\s*>/gi, '')
    .trim()
}
