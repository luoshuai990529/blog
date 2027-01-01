import { copyFile, cp, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { loadPosts } from './content.mjs'
import { homePage, notesPage, articlePage, siteUrl } from './templates.mjs'
import { noteDates, readHistory, sortNotes } from './dates.mjs'

// Build away from the running site. Invalid Markdown must not break the last good preview.
const output = resolve('.site-build')
await rm(output, { recursive: true, force: true })
await mkdir(join(output, 'assets'), { recursive: true })

const posts = await loadPosts(output)
const slide = {
  title: '如何设计 KV Cache 友好的上下文工程',
  category: 'Agent 工程',
  tags: ['Prompt Cache', '上下文', '分享稿', 'Slidev'],
  url: '/kv-cache-share/',
  slug: 'kv-cache-share',
  slides: true,
  source: 'docs/kv-cache-share/index.html',
}
const history = readHistory()
const entries = [...posts, slide]
for (const entry of entries) Object.assign(entry, noteDates(entry, history))
const notes = sortNotes(entries)

const assets = join(output, 'assets')
await cp('site/public', assets, { recursive: true })
for (const [pkg, name, face] of [
  ['@fontsource-variable', 'fraunces', 'wght'],
  ['@fontsource', 'ibm-plex-mono', '500'],
]) {
  const base = join('node_modules', pkg, name)
  await copyFile(join(base, 'files', `${name}-latin-${face}-normal.woff2`), join(assets, name + '.woff2'))
  await copyFile(join(base, 'LICENSE'), join(assets, name + '-LICENSE.txt'))
}
await sharp('docs/assets/avatar.png').webp({ quality: 88 }).toFile(join(assets, 'avatar.webp'))

// Preserve the existing public URLs without publishing source trees, scripts, or drafts.
for (const dir of ['kv-cache-share', 'card', 'superpowers']) {
  await cp(join('docs', dir), join(output, dir), { recursive: true })
}

await writeFile(join(output, 'index.html'), homePage())
await mkdir(join(output, 'notes'))
await writeFile(join(output, 'notes', 'index.html'), notesPage(notes))
for (const post of posts) {
  const dir = join(output, 'notes', post.slug)
  await mkdir(dir, { recursive: true })
  const related = notes.filter(note => note !== post && note.category === post.category)
  await writeFile(join(dir, 'index.html'), articlePage(post, related))
}
const urls = ['/', '/notes/', ...notes.map(note => note.url)]
await writeFile(
  join(output, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => `  <url><loc>${siteUrl}${url}</loc></url>`).join('\n')}
</urlset>`,
)
await writeFile(join(output, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`)
await rm(resolve('dist'), { recursive: true, force: true })
await rename(output, resolve('dist'))
console.log(`Built ${posts.length} articles and ${notes.length} index entries in dist/.`)
