import { execFileSync } from 'node:child_process'
import { statSync } from 'node:fs'

// Read the history once per build. Carry the original publication through directory moves.
export function readHistory() {
  const log = execFileSync(
    'git',
    [
      '-c',
      'core.quotepath=false',
      'log',
      '--reverse',
      '--topo-order',
      '--format=@%aI',
      '--find-renames',
      '--name-status',
      '--',
      'AI',
      'docs/kv-cache-share/index.html',
    ],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, windowsHide: true },
  )
  return parseHistory(log)
}

export function parseHistory(log) {
  const files = new Map()
  let date
  for (const line of log.split(/\r?\n/)) {
    if (!line) continue
    if (line.startsWith('@')) {
      date = line.slice(1)
      continue
    }
    const [status, path, renamed] = line.split('\t')
    const previous = files.get(path)
    if (renamed || status === 'D') files.delete(path)
    if (status === 'D') continue
    files.set(renamed ?? path, {
      published: previous?.published ?? date,
      updated: status === 'R100' && previous ? previous.updated : date,
    })
  }
  return files
}

function checkDate(value, source) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value.slice(0, 10)).toISOString().slice(0, 10) !== value.slice(0, 10)
  ) {
    throw new Error(source + ' 日期无效，请使用 YYYY-MM-DD 或带时区的 ISO 时间')
  }
  return value
}

export function noteDates(note, history) {
  const record = history.get(note.source)
  // Only new, uncommitted notes need a preview date. Checkout times must not reorder existing posts.
  const published = checkDate(
    note.published ?? record?.published ?? statSync(note.source).mtime.toISOString(),
    note.source,
  )
  let updated = checkDate(note.updated ?? record?.updated ?? published, note.source)
  if (record && Date.parse(record.updated) > Date.parse(updated)) updated = record.updated
  if (updated.slice(0, 10) < published.slice(0, 10)) updated = published
  return { published, updated }
}

export function sortNotes(notes) {
  return [...notes].sort(
    (a, b) => Date.parse(b.published) - Date.parse(a.published) || a.title.localeCompare(b.title, 'zh-CN'),
  )
}
