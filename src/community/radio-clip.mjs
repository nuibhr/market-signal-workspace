import {RequestError} from '../security/request-guard.mjs';
export function validateRadioClip(clip){
  const {mime,data}=clip||{};
  if(typeof data!=='string'||data.length>350000||!data.length||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))throw new RequestError('INVALID_AUDIO',400);
  const bytes=Buffer.from(data,'base64');
  const signatures={'audio/webm':bytes.subarray(0,4).toString('hex')==='1a45dfa3','audio/mp4':bytes.toString('ascii',4,8)==='ftyp','audio/ogg':bytes.toString('ascii',0,4)==='OggS'};
  if(bytes.length<16||bytes.length>262144||!Object.hasOwn(signatures,mime)||!signatures[mime])throw new RequestError('INVALID_AUDIO',400);
  return {mime,data};
}
