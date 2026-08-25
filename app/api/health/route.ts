import { NextResponse } from 'next/server'; import { one } from '@/lib/db';
export const dynamic='force-dynamic'; export function GET(){try{one('SELECT 1');return NextResponse.json({ok:true,service:'estetika-dental-ai',demo:process.env.DEMO_MODE==='true',time:new Date().toISOString()})}catch{return NextResponse.json({ok:false},{status:503})}}
