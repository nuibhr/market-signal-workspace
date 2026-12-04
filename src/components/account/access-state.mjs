export function apiIssueCode(payload, status) {
  if (typeof payload?.code === 'string') return payload.code;
  if (typeof payload?.error?.code === 'string') return payload.error.code;
  if (typeof payload?.error === 'string' && /^[A-Z][A-Z0-9_]+$/.test(payload.error)) return payload.error;
  return status === 401 ? 'AUTHENTICATION_REQUIRED' : 'SOURCE_UNAVAILABLE';
}

export function requiredAccess(code, authenticated) {
  if (code === 'PRO_REQUIRED') return 'vip';
  if (['AUTHENTICATION_REQUIRED', 'LOGIN_REQUIRED', 'SIGN_IN_REQUIRED'].includes(code)) return 'line';
  if (code === 'MEMBERSHIP_REQUIRED') return authenticated ? 'member' : 'line';
  return null;
}
