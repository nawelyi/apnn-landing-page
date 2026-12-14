// Run with Node 24 and the private apnn-wcm checkout beside the landing page.
// This static site reads the same public pilot credentials as the checkout.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from '../../apnn-wcm/node_modules/vite/dist/node/index.js'
import { reader, squareSandbox } from '../business/config.js'
import { pilotEnabled } from '../business/square.js'

const site = fileURLToPath(new URL('../', import.meta.url))
const root = resolve(site, '../apnn-wcm')
const work = resolve(site, '../../work/pilot-web')
const production=process.argv.includes('--editorial')
const base=production?'/wcm/':'/pilot/wcm/'
const project=production?reader:squareSandbox
const ref = 'xjytnzhlqnrfswhaamvg'
assert.equal(squareSandbox.api, 'https://' + ref + '.supabase.co')
assert.equal(squareSandbox.origin, 'https://' + readFileSync(join(site, 'CNAME'), 'utf8').trim())
assert.notEqual(squareSandbox.api, reader.api)
assert.notEqual(squareSandbox.key, reader.key)
assert.ok(pilotEnabled(squareSandbox.origin + '/business/?pilot=sandbox', squareSandbox))

mkdirSync(work, { recursive: true })
const stage = mkdtempSync(join(work, 'build-'))
const outDir = join(stage, 'wcm')
await build({
  root, base, envDir: false, envPrefix: 'APNN_NO_ENV_', configLoader: 'runner',
  cacheDir: join(stage, 'cache'),
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(project.api),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(project.key),
  },
  plugins: [{
    name: 'pilot-head',
    transformIndexHtml(html) {
      return html.replace('</title>',production?' · Editorial</title>':' · TEST</title>').replace('<head>', `<head>
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; base-uri 'none'; form-action 'self'; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src ${project.api} ${project.api.replace('https:', 'wss:')}; img-src https: 'self' data: blob:; media-src https: 'self' blob:">
<style>.bar .edition-name::after{content:" · ${production?'Editorial':'TEST'}" } .bar .edition-name{white-space:nowrap}</style>`)
    }
  }],
  build: { outDir, sourcemap: false, emptyOutDir: false }
})

// Only reviewed static asset types can go to Pages. Keep the old build outside
// of the public tree to avoid exposing obsolete pages or dangling chunks.
for (const file of readdirSync(outDir, {recursive:true,withFileTypes:true})) {
  if(file.isDirectory())continue
  assert.ok(file.isFile() && /^(?:[\w.-]+\.(?:html|js|css|jpg|png|svg)|LICENSE)$/.test(file.name))
}
const js = readdirSync(join(outDir, 'assets')).filter(x=>x.endsWith('.js'))
  .map(x=>readFileSync(join(outDir, 'assets',x), 'utf8')).join('')
assert.ok(js.includes(project.key) && js.includes(project.api))
// supabase-js itself checks the bare 'sb_secret_' prefix.
assert.ok(!js.includes((production?squareSandbox:reader).api) && !js.includes((production?squareSandbox:reader).key) && !/sb_secret_[\w-]+|-----BEGIN .*PRIVATE KEY/.test(js))
const html = readFileSync(join(outDir, 'index.html'), 'utf8')
assert.ok(html.includes(base+'assets/') && html.includes(base+'sections/brand.png'))
const dest = join(site,base)
mkdirSync(join(site, 'pilot'), {recursive:true})
const prior = join(stage,'previous')
if(existsSync(dest)){
  assert.ok(readFileSync(join(dest,'index.html'),'utf8').includes(production?' · Editorial</title>':' · TEST</title>'))
  renameSync(dest,prior)
}
try{renameSync(outDir,dest)}
catch(error){if(existsSync(prior))renameSync(prior,dest);throw error}
console.log('WCM generated at ' + dest)
