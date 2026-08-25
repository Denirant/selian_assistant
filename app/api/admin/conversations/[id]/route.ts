import { NextResponse } from 'next/server';
import { z } from 'zod';
import { addMessage, one, run } from '@/lib/db';
import { admin } from '@/lib/security';

const Schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('take'), operator: z.string().min(2).max(80).optional() }),
  z.object({ action: z.literal('reply'), content: z.string().min(1).max(1800), operator: z.string().min(2).max(80).optional() }),
  z.object({ action: z.literal('return-ai') }),
  z.object({ action: z.literal('close') }),
]);

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await admin()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!one('SELECT id FROM conversations WHERE id=?', id)) return NextResponse.json({ error: 'Диалог не найден' }, { status: 404 });
  const parsed = Schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Некорректное действие' }, { status: 400 });
  const data = parsed.data;
  if (data.action === 'take') {
    const operator = data.operator || 'Анна Смирнова';
    run("UPDATE conversations SET mode='human',assigned_to=?,unread_admin=0 WHERE id=?", operator, id);
    // addMessage(id, 'system', `Администратор ${operator} подключился к диалогу.`, 'handoff');
    addMessage(id, 'system', `Администратор подключился к диалогу.`, 'handoff');
  }
  if (data.action === 'reply') {
    const operator = data.operator || 'Анна Смирнова';
    run("UPDATE conversations SET mode='human',assigned_to=?,unread_admin=0,unread_client=unread_client+1 WHERE id=?", operator, id);
    addMessage(id, 'operator', data.content, 'human-chat');
  }
  if (data.action === 'return-ai') {
    run("UPDATE conversations SET mode='ai',assigned_to='',unread_admin=0 WHERE id=?", id);
    addMessage(id, 'system', 'Администратор завершил консультацию. Дальше снова отвечает AI-ассистент.', 'handoff');
  }
  if (data.action === 'close') run("UPDATE conversations SET mode='closed',unread_admin=0 WHERE id=?", id);
  return NextResponse.json({ ok: true });
}
