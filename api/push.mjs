import { createSign, timingSafeEqual } from 'node:crypto';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { PUSH_ADMIN_SECRET, FIREBASE_SERVICE_ACCOUNT } = process.env;
  if (!PUSH_ADMIN_SECRET || !FIREBASE_SERVICE_ACCOUNT) return res.status(503).json({error:'Push not configured'});
  const provided = Buffer.from(req.headers.authorization || '');
  const expected = Buffer.from('Bearer ' + PUSH_ADMIN_SECRET);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return res.status(401).end();
  const n = req.body;
  if (!n || !['id','title','body'].every(k => typeof n[k] === 'string' && n[k].trim()) || n.title.length > 200 || n.body.length > 2000) return res.status(400).end();
  try {
    const sa = JSON.parse(FIREBASE_SERVICE_ACCOUNT);
    const now = Math.floor(Date.now()/1000);
    const enc = x => Buffer.from(JSON.stringify(x)).toString('base64url');
    const jwt = enc({alg:'RS256',typ:'JWT'})+'.'+enc({iss:sa.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
    const assertion = jwt+'.'+createSign('RSA-SHA256').update(jwt).sign(sa.private_key,'base64url');
    const token = await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),signal:AbortSignal.timeout(10000)});
    if (!token.ok) throw Error('OAuth failed');
    const {access_token} = await token.json();
    const result = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`,{method:'POST',headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},body:JSON.stringify({message:{topic:'all',data:{id:n.id,title:n.title,body:n.body,link:typeof n.link==='string'?n.link:''},android:{priority:'HIGH',ttl:'86400s'}}}),signal:AbortSignal.timeout(10000)});
    if (!result.ok) throw Error('FCM HTTP '+result.status);
    return res.status(200).json({accepted:true});
  } catch(e) { console.error('Push failed',e.message); return res.status(502).json({error:'FCM send failed'}); }
}
