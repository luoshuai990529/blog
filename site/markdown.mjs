import { hash } from 'node:crypto'
import { realpath, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { renderMermaidSVG } from 'beautiful-mermaid'
import hljs from 'highlight.js'
import katex from 'katex'
import MarkdownIt from 'markdown-it'
import texmath from 'markdown-it-texmath'
import sharp from 'sharp'

export const md = new MarkdownIt({
  html: false,
  linkify: true,
  highlight(code, language) {
    if (!language || language === 'text' || !hljs.getLanguage(language)) return ''
    return hljs.highlight(code, { language }).value
  },
}).use(texmath, { engine: katex })
md.linkify.set({ fuzzyLink: false, fuzzyEmail: false })

// Parse wiki links at the inline level so examples inside code remain untouched.
md.inline.ruler.before('link', 'wiki', (state, silent) => {
  if (state.linkLevel || !state.src.startsWith('[[', state.pos)) return false
  const match = state.src.slice(state.pos, state.posMax).match(/^\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/)
  if (!match) return false
  if (!silent) {
    const open = state.push('link_open', 'a', 1)
    open.meta = { wiki: true }
    open.attrSet('href', encodeURI(match[1].trim()))
    state.push('text', '', 0).content = (match[2] || match[1]).trim()
    state.push('link_close', 'a', -1)
  }
  state.pos += match[0].length
  return true
})

const { escapeHtml } = md.utils
const rules = md.renderer.rules
rules.table_open = () => '<div class="table-scroll" tabindex="0" role="region" aria-label="表格"><table>\n'
rules.table_close = () => '</table></div>\n'
rules.callout_title = (tokens, i) =>
  '<strong class="callout-title">' + escapeHtml(tokens[i].content) + '</strong>'

// Emit native MathML without a stylesheet, webfont or client-side math engine.
const math = (tex, displayMode) => katex.renderToString(tex, { output: 'mathml', displayMode })
rules.math_inline = (tokens, i) => math(tokens[i].content, false)
rules.math_inline_double = (tokens, i) =>
  '<span class="math-block">' + math(tokens[i].content, true) + '</span>'
rules.math_block = (tokens, i) => '<div class="math-block">' + math(tokens[i].content, true) + '</div>\n'

const image = rules.image
const fence = rules.fence
const mediaLink = ({ src, alt, width, height }) =>
  '<a class="media-link" href="' +
  src +
  '" target="_blank" rel="noopener noreferrer">' +
  '<img src="' +
  src +
  '" alt="' +
  escapeHtml(alt) +
  '" width="' +
  width +
  '" height="' +
  height +
  '" loading="lazy" decoding="async"></a>'
rules.image = (tokens, i, ...args) =>
  tokens[i].meta?.src ? mediaLink(tokens[i].meta) : image(tokens, i, ...args)
rules.fence = (tokens, i, ...args) =>
  tokens[i].meta?.src ? '<figure>' + mediaLink(tokens[i].meta) + '</figure>\n' : fence(tokens, i, ...args)

async function saveMedia(outDir, data, ext, alt) {
  const src = '/media/' + hash('sha256', data, 'hex').slice(0, 16) + '.' + ext
  const { width, height } = await sharp(data).metadata()
  await writeFile(path.join(outDir, src), data)
  return { src, width, height, alt }
}

// Check both the author's path and the target of any symlinks before reading.
export async function contentFile(source) {
  const file = path.resolve(source)
  if (file.startsWith(path.resolve('AI') + path.sep)) {
    const target = await realpath(file)
    if (target.startsWith(path.join(await realpath('.'), 'AI') + path.sep)) return target
  }
  throw new Error('文件不在 AI 目录内 ' + source)
}

export async function prepareMedia(tokens, post, outDir) {
  let section = post.title
  for (const [i, token] of tokens.entries()) {
    if (token.type === 'heading_open') section = tokens[i + 1].content
    if (token.type === 'fence' && token.info.trim() === 'mermaid') {
      const svg = renderMermaidSVG(token.content, {
        bg: '#fafaf8',
        fg: '#20243b',
        accent: '#3155bd',
        font: 'system-ui',
      }).replace(/^\s*@import url\(.*\);/gm, '')
      token.meta = await saveMedia(outDir, Buffer.from(svg), 'svg', section)
    }
    for (const child of token.children ?? []) {
      if (child.type !== 'image') continue
      child.attrSet('loading', 'lazy')
      child.attrSet('decoding', 'async')
      const src = child.attrGet('src')
      if (/^https?:\/\//i.test(src)) continue
      const file = await contentFile(path.resolve(path.dirname(post.source), decodeURIComponent(src)))
      const data = await sharp(file).autoOrient().webp({ quality: 92 }).toBuffer()
      child.meta = await saveMedia(outDir, data, 'webp', child.content)
    }
  }
}
