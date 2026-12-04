import { createHash, randomBytes } from 'node:crypto';
import { isDemoIdentity } from '../../membership/demo-policy.mjs';
const digest=value=>createHash('sha256').update(value).digest('hex');
export const visitorCookie='nugaom_quay_visitor';
export function quayIdentity(member, cookie, create=false) {
  if(member && !member.demo && !isDemoIdentity(member)) return {id:'m:'+member.id, member, room:'exchange', guest:false};
  const issued=!/^[A-Za-z0-9_-]{32}$/.test(cookie || '');
  if(issued && !create) return null;
  const token=issued ? randomBytes(24).toString('base64url') : cookie;
  const id='g:'+digest(token).slice(0,40);
  return {id,room:id,member:null,guest:true,issued:create ? token : null};
}
export const opaqueId=(...parts)=>digest(JSON.stringify(parts)).slice(0,28);
