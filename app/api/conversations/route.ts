import { NextResponse } from 'next/server'; import { ensureConversation } from '@/lib/db'; export async function POST(){return NextResponse.json({conversationId:ensureConversation()},{status:201})}
