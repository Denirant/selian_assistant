import { NextResponse } from 'next/server';
import { all } from '@/lib/db';

export async function GET(request: Request) {
  const category = new URL(request.url).searchParams.get('category');
  const slots = category ? all('SELECT * FROM slots WHERE booked=0 AND service=? ORDER BY date,time LIMIT 8', category) : all('SELECT * FROM slots WHERE booked=0 ORDER BY date,time LIMIT 12');
  return NextResponse.json({ slots });
}
