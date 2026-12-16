// Bind only to this Mac and serve only the standalone preview.
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const file = path.resolve(process.argv[2] || path.join(__dirname, '../../.cache/astra-gui/ClickTooling Astra.html'))
const page = require('node:zlib').gzipSync(fs.readFileSync(file))
const server = http.createServer((req,res) => {
  if(req.headers.host!=='127.0.0.1:'+server.address().port || req.url!=='/' || req.method!=='GET'){
    res.writeHead(404)
    res.end()
    return
  }
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Encoding':'gzip','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
  res.end(page)
})
server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port+'/'))
