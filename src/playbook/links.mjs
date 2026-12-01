export const PLAYBOOK_MARKETS = ['thai', 'dr', 'us'];
export const PLAYBOOK_ROUNDS = {
  morning_0930: 'รอบเช้า 09:30',
  afternoon_1330: 'รอบบ่าย 13:30',
  evening_1730: 'รอบเย็น 17:30',
};

export function playbookHref(market, post) {
  const params = new URLSearchParams({ market });
  if (post) params.set('post', post);
  return '/playbook?' + params;
}

export function playbookQuery(market, post) {
  if (!PLAYBOOK_MARKETS.includes(market) || (post != null &&
      (typeof post !== 'string' || !/^playbook:(?:thai|dr|us):(?:morning_0930|afternoon_1330|evening_1730):\d{4}-\d\d-\d\d(?::[a-f0-9]{8})?$/.test(post)))) return null;
  return { market, post: post ?? null };
}
