// getRandomValues remains available to browsers on a private HTTP playtest.
export function browserId(source=globalThis.crypto) {
  if(typeof source.randomUUID==='function') return source.randomUUID();
  const value=source.getRandomValues(new Uint8Array(16));
  value[6]=(value[6]&15)|64;
  value[8]=(value[8]&63)|128;
  const bytes=Array.from(value,byte=>byte.toString(16).padStart(2,'0')).join('');
  return [bytes.slice(0,8),bytes.slice(8,12),bytes.slice(12,16),bytes.slice(16,20),bytes.slice(20)].join('-');
}
