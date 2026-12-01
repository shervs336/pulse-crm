import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { IncomingMessage } from 'node:http'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { aiConfigured, handleAi } from './server/ai'

/** Serves /api/ai from the dev server so local development matches the Vercel function. */
function aiApi(): Plugin {
  const readBody = (req: IncomingMessage) =>
    new Promise<string>((resolve, reject) => {
      let data = ''
      req.on('data', (c) => (data += c))
      req.on('end', () => resolve(data))
      req.on('error', reject)
    })
  return {
    name: 'ai-api',
    configureServer(server) {
      server.middlewares.use('/api/ai', async (req, res) => {
        res.setHeader('Content-Type', 'application/json')
        if (req.method === 'GET') return res.end(JSON.stringify({ live: aiConfigured() }))
        let body: unknown
        try {
          body = JSON.parse(await readBody(req))
        } catch {
          res.statusCode = 400
          return res.end(JSON.stringify({ ok: false, reason: 'failed', error: 'Invalid JSON' }))
        }
        const out = await handleAi(body as Parameters<typeof handleAi>[0])
        res.statusCode = out.status
        res.end(JSON.stringify(out.body))
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // Make GEMINI_API_KEY from .env.local available to the server-side handler.
  const env = loadEnv(mode, process.cwd(), ['GEMINI_', 'GOOGLE_'])
  for (const [k, v] of Object.entries(env)) process.env[k] ??= v
  return { plugins: [react(), tailwindcss(), aiApi()] }
})
