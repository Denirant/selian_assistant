import { NextResponse } from 'next/server';
import { z } from 'zod';
import { addMessage, all, one, run } from '@/lib/db';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const conversation = one('SELECT * FROM conversations WHERE id=?', id);
  if (!conversation) return NextResponse.json({ missing: true, conversation: null, messages: [] });
  run('UPDATE conversations SET unread_client=0 WHERE id=?', id);
  return NextResponse.json({ conversation, messages: all('SELECT * FROM messages WHERE conversation_id=? ORDER BY id', id) });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = z.object({ content: z.string().min(1).max(1800) }).safeParse(await request.json());
  const conversation = one('SELECT * FROM conversations WHERE id=?', id);
  if (!conversation) return NextResponse.json({ error: 'Диалог не найден' }, { status: 404 });
  if (!parsed.success) return NextResponse.json({ error: 'Сообщение пустое или слишком длинное' }, { status: 400 });
  if (!['waiting', 'human'].includes(String(conversation.mode))) return NextResponse.json({ error: 'Диалог сейчас ведёт AI' }, { status: 409 });
  addMessage(id, 'user', parsed.data.content, 'human-chat');
  run('UPDATE conversations SET unread_admin=unread_admin+1 WHERE id=?', id);
  return NextResponse.json({ ok: true });
}
