// Vercel serverless function: POST /api/ai, GET /api/ai (status).
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { aiConfigured, handleAi } from '../server/ai.js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'GET') return res.status(200).json({ live: aiConfigured() })
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })
  const { status, body } = await handleAi(req.body)
  return res.status(status).json(body)
}
