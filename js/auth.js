/* 스튜디오 잠금 — 1단계에서는 개발용 로컬 비밀번호만 사용합니다.
   3단계에서 클라우드 인증이 준비되면 configureCloud() 자리를 교체하세요. */

const DEV_PASSCODE = 'yeobaek-admin';
const SESSION_KEY = 'yeobaek.studio.unlocked';

export function isUnlocked() {
  try { return sessionStorage.getItem(SESSION_KEY) === '1'; } catch { return false; }
}

export function tryUnlock(value) {
  if (String(value || '').trim() !== DEV_PASSCODE) return false;
  try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* 세션 저장 불가 시 이번 탭에서만 유지 */ }
  return true;
}

export function lock() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch { /* noop */ }
}

/* 키가 준비되면 이 함수를 실제 인증 어댑터로 바꿉니다. */
export function configureCloud(_config) {
  return { ready: false, reason: '클라우드 인증은 3단계에서 연결됩니다.' };
}
