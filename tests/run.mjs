import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout } from 'node:timers/promises'

const socket = createServer()
socket.listen(0,'127.0.0.1')
await once(socket,'listening')
const {port} = socket.address()
await new Promise((resolve,reject)=>socket.close(error=>error ? reject(error) : resolve()))
const baseURL = 'http://127.0.0.1:'+port
const server = spawn(process.execPath,['server/index.mjs'],{
  stdio:'inherit',
  env:{...process.env,DEMO_MODE:'1',DATA_DIR:mkdtempSync(join(tmpdir(),'motorhouse-test-')),HOST:'127.0.0.1',PORT:String(port),NODE_ENV:'test',COOKIE_SECURE:'0'},
})
const stop = () => { if (server.exitCode === null) server.kill() }
process.once('SIGINT',stop)
process.once('SIGTERM',stop)
try {
  let ready = false
  for (let attempt=0;attempt<60 && server.exitCode===null;attempt++) {
    try { ready = (await fetch(baseURL+'/api/health',{signal:AbortSignal.timeout(500)})).ok } catch { /* Try again while the server starts. */ }
    if (ready) break
    await setTimeout(250)
  }
  if (!ready) throw new Error('The dealership test server failed to start')
  const playwright = spawn(process.execPath,['node_modules/@playwright/test/cli.js','test',...process.argv.slice(2)],{
    stdio:'inherit',env:{...process.env,MOTORHOUSE_TEST_BASE:baseURL},
  })
  const [code] = await once(playwright,'exit')
  process.exitCode = code ?? 1
} finally {
  stop()
}
