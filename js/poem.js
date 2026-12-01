/* 시 입력 정리 유틸 — 외부 의존성 없음 */

export function normalizeText(raw = '') {
  return String(raw)
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B-\u200D]/g, '')
    .normalize('NFC');
}

function smartQuotes(text) {
  let openDouble = true;
  let openSingle = true;
  return text
    .replace(/"/g, () => {
      const q = openDouble ? '\u201C' : '\u201D';
      openDouble = !openDouble;
      return q;
    })
    .replace(/'/g, () => {
      const q = openSingle ? '\u2018' : '\u2019';
      openSingle = !openSingle;
      return q;
    });
}

function formatLine(line) {
  const normalized = String(line).replace(/\t/g, '  ');
  const lead = (normalized.match(/^ */) || [''])[0].slice(0, 6);
  let rest = normalized.slice(lead.length).replace(/ +/g, ' ').trimEnd();

  // 문장부호 앞의 불필요한 공백 제거, 반복 문장부호 정리
  rest = rest.replace(/\s+([,.!?;:])/g, '$1');
  rest = rest.replace(/([,.!?])\1{2,}/g, '$1');
  rest = smartQuotes(rest);

  return lead + rest;
}

function collapseStanzas(lines) {
  const out = [];
  let blanks = 0;
  for (const line of lines) {
    if (line.trim() === '') {
      blanks += 1;
      if (blanks === 1) out.push('');
    } else {
      blanks = 0;
      out.push(line);
    }
  }
  while (out.length && out[0].trim() === '') out.shift();
  while (out.length && out[out.length - 1].trim() === '') out.pop();
  return out;
}

function isTitle(lines, index) {
  const line = lines[index];
  if (!line || line.trim() === '' || line.trim().length > 40) return false;
  const next = lines[index + 1];
  return lines.length === 1 || (next !== undefined && next.trim() === '');
}

export function formatPoem(raw = '') {
  const text = normalizeText(raw).trim();
  const empty = {
    title: '제목 없는 시', body: [], text: '', originalText: '',
    lines: 0, chars: 0, stanzas: 0, changed: [],
  };
  if (!text) return empty;

  const rawLines = text.split('\n');
  const cleaned = rawLines.map(formatLine);

  let title = '제목 없는 시';
  let start = 0;
  if (isTitle(cleaned, 0)) {
    title = cleaned[0].trim();
    start = 1;
  }

  const body = collapseStanzas(cleaned.slice(start));
  const rawBody = collapseStanzas(rawLines.slice(start).map((l) => l.replace(/\s+$/, '')));
  const changed = body.map((line, i) => line !== rawBody[i]);

  const nonEmpty = body.filter((l) => l.trim() !== '');
  const chars = nonEmpty.join('').replace(/\s/g, '').length;
  const stanzas = body.join('\n').split(/\n\s*\n/).filter((block) => block.trim()).length || (nonEmpty.length ? 1 : 0);

  return {
    title,
    body,
    text: [title, ...body].join('\n'),
    originalText: normalizeText(raw).trim(),
    lines: nonEmpty.length,
    chars,
    stanzas,
    changed,
  };
}

export function hashKey(text = '') {
  let hash = 0x811c9dc5;
  const value = normalizeText(text).trim();
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export async function readPoemFile(file) {
  if (!file) throw new Error('파일을 선택해 주세요.');
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const allowed = ['txt', 'md', 'markdown', 'text'];
  if (!allowed.includes(ext) && !/^text\//i.test(file.type || '')) {
    throw new Error('.txt 또는 .md 파일만 지원합니다.');
  }
  if (file.size > 1024 * 1024) throw new Error('1MB 이하의 파일을 선택해 주세요.');

  const content = typeof file.text === 'function'
    ? await file.text()
    : await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('파일을 읽을 수 없습니다.'));
      reader.readAsText(file);
    });

  return normalizeText(content);
}

export function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const SAMPLE_POEM = `저녁이 접힐 때

창가에 놓인 종이 한 장이
바람을 기다린다

내가 쓴 글자들은
아직 떨리고 있어서
쉼표 하나가
여백을 넘지 못한다

멀리서 누군가
등불을 켜면
시가 천천히 숨을 쉰다`;
