import {createPreviewApi} from '../../backend/src/preview/preview-api.js'
import {randomBytes} from 'node:crypto'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { createAyuApi } from '../../backend/src/routes/account-and-chat-api.js'
import { createAuth } from '../../backend/src/accounts/verify-identity.js'
import { ApiError } from '../../backend/src/routes/api-error.js'
import { createStore } from '../../backend/src/accounts/account-store.js'
import { createSpeechApi } from '../../backend/src/speech/speech-test-api.js'

const backendRequire = createRequire(new URL('../../backend/package.json', import.meta.url))
const { PGlite } = backendRequire('@electric-sql/pglite')
const { generateKeyPair, SignJWT } = await import(pathToFileURL(backendRequire.resolve('jose')))
const db = new PGlite()
await db.exec(await readFile(new URL('../../backend/migrations/001_ayu.sql', import.meta.url), 'utf8'))
const keys = await generateKeyPair('EdDSA')
const issuer = 'https://auth.example.test'
const ayu = createAyuApi({
  store: createStore(async (sql, args) => (await db.query(sql, args)).rows),
  authenticate: createAuth({ baseUrl: issuer, jwksUrl: issuer + '/jwks' }, async () => keys.publicKey),
  generate: async () => { throw new ApiError(503, 'generation_disabled', 'Live generation is unavailable.') },
})
const speech = createSpeechApi({ enabled: true, env: {
  SPEECH_TEST_MODE: 'true', SPEECH_TEST_TOKEN: 'synthetic_fixture_token_1234567890',
} })

// Synthetic public preview fixture never calls an external AI or a production database.
const preview=createPreviewApi({env:{AYU_PREVIEW_DEMO:'true',AYU_PREVIEW_SESSION_SECRET:randomBytes(32).toString('hex'),AYU_ALLOW_HOSTED_USER_INPUT:'true',AYU_DEV_GOOGLE_SYNTHETIC:'true',GEMINI_FREE_TIER_CONFIRMED:'true',GEMINI_API_KEY_TANN:'synthetic-fixture',GEMINI_API_KEY_MANN:'synthetic-fixture'},
 model:{generate:async({messages})=>({text:messages.some(m=>m.role==='assistant')?'Synthetic preview follow-up.':'Synthetic preview first turn.',status:'complete',provider:'gemini',model:'synthetic-fixture'})}})
const server = createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json')
  if(req.url?.startsWith('/api/preview/ayu/')||req.url?.startsWith('/api/medicines/search')){
    // Every test calls from this one machine, so together they would trip the per-visitor limit.
    Object.defineProperty(req.socket,'remoteAddress',{value:randomUUID(),configurable:true})
    return preview.handle(req,res)
  }
  if (req.url?.startsWith('/api/dev/speech/')) return speech(req, res)
  if (req.url?.startsWith('/api/v1/')) return ayu.handle(req, res)
  if (req.url === '/health') return res.end(JSON.stringify({ status: 'ok' }))
  // This fixture is started only by Playwright. It issues no production credentials.
  if (req.url === '/test-identity') {
    const id = randomUUID()
    const token = await new SignJWT({}).setProtectedHeader({ alg: 'EdDSA' }).setIssuer(issuer)
      .setAudience(issuer).setSubject(id).setIssuedAt().setExpirationTime('10m').sign(keys.privateKey)
    return res.end(JSON.stringify({ id, token }))
  }
  res.writeHead(404).end()
})
server.listen(3191, '127.0.0.1')
