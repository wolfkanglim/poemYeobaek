/* 무료 Gemini API 어댑터. 키는 브라우저에만 보관됩니다. */

const KEY_STORAGE = 'yeobaek.geminiKey';
const MODEL_STORAGE = 'yeobaek.geminiModel';
export const DEFAULT_MODEL = 'gemini-2.0-flash';

export function getSettings() {
  try {
    return {
      key: localStorage.getItem(KEY_STORAGE) || '',
      model: localStorage.getItem(MODEL_STORAGE) || DEFAULT_MODEL,
    };
  } catch {
    return { key: '', model: DEFAULT_MODEL };
  }
}

export function saveSettings(key, model) {
  try {
    const trimmed = (key || '').trim();
    if (trimmed) localStorage.setItem(KEY_STORAGE, trimmed);
    else localStorage.removeItem(KEY_STORAGE);
    if (model) localStorage.setItem(MODEL_STORAGE, model);
  } catch {
    /* 저장 공간을 사용할 수 없으면 무시 */
  }
}

export function clearKey() {
  try { localStorage.removeItem(KEY_STORAGE); } catch { /* noop */ }
}

export function hasKey() {
  return Boolean(getSettings().key);
}

function makeError(message, code) {
  const error = new Error(message);
  error.code = code;
  return error;
}

const PROMPTS = {
  polish: `당신은 한국어 시를 다듬는 편집자입니다.
아래 시의 이미지와 여백, 말의 리듬을 최대한 살리면서 어색한 표현만 자연스럽게 정리한 버전을 만들어 주세요.
설명이나 제목 없이 다듬은 시 본문만 출력하세요. 원문의 줄 구분을 가능한 한 유지하세요.`,
  critique: `당신은 섬세한 시평가입니다.
아래 시를 읽고 이미지, 리듬, 여백을 중심으로 짧고 구체적인 시평을 한국어로 써 주세요.
잘된 점과 함께 한 가지 제안을 포함해 주세요. 제목이나 목록, 마크다운 없이 산문 3~5문장으로만 출력하세요.`,
};

export async function requestAi({ poem, mode = 'critique' }) {
  const { key, model } = getSettings();
  if (!key) throw makeError('API 키가 없습니다.', 'NO_KEY');

  const instruction = PROMPTS[mode] || PROMPTS.critique;
  const prompt = `${instruction}\n\n--- 시 ---\n${poem}\n--- 시 끝 ---`;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);

  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.85, maxOutputTokens: 900 },
      }),
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timer);
    if (error.name === 'AbortError') throw makeError('응답이 늦어지고 있습니다. 잠시 후 다시 시도해 주세요.', 'TIMEOUT');
    throw makeError('네트워크 연결을 확인해 주세요.', 'NETWORK');
  }
  clearTimeout(timer);

  if (!response.ok) {
    let detail = '';
    try {
      const body = await response.json();
      detail = body?.error?.message || '';
    } catch { /* 응답 본문 없음 */ }
    const friendly = response.status === 400
      ? '요청이 거부되었습니다. API 키와 모델 이름을 확인해 주세요.'
      : response.status === 403
        ? 'API 키가 유효하지 않거나 무료 할당량을 초과했습니다.'
        : response.status === 429
          ? '무료 할당량을 초과했습니다. 잠시 후 다시 시도해 주세요.'
          : `AI 요청 실패 (${response.status})`;
    throw makeError(detail ? `${friendly}\n${detail}` : friendly, `HTTP_${response.status}`);
  }

  let data;
  try { data = await response.json(); } catch { throw makeError('AI 응답을 읽을 수 없습니다.', 'BAD_RESPONSE'); }
  const text = (data.candidates || [])
    .flatMap((candidate) => candidate?.content?.parts || [])
    .map((part) => part?.text || '')
    .join('')
    .trim();

  if (!text) throw makeError('AI가 응답을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.', 'EMPTY');
  return text;
}
