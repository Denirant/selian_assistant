import crypto from 'crypto'; import { cookies } from 'next/headers'; import { one,run,time } from './db';
const secret=()=>process.env.SESSION_SECRET||'local-demo-secret-change-me'; export const sign=(v:string)=>crypto.createHmac('sha256',secret()).update(v).digest('hex');
export async function admin(){const c=await cookies();const raw=c.get('admin_session')?.value;if(!raw)return false;const [token,mac]=raw.split('.');return !!token&&mac===sign(token)&&!!one('SELECT token FROM admin_sessions WHERE token=?',token)}
export function newSession(){const token=crypto.randomBytes(24).toString('hex');run('INSERT INTO admin_sessions VALUES(?,?)',token,time());return `${token}.${sign(token)}`}
