import http from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';

const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.webp':'image/webp', '.glb':'model/gltf-binary', '.mind':'application/octet-stream', '.pdf':'application/pdf', '.mp3':'audio/mpeg', '.vtt':'text/vtt; charset=utf-8', '.txt':'text/plain; charset=utf-8' };

export function startStaticServer(root, port = 0) {
  const directory = resolve(root);
  const server = http.createServer((request, response) => {
    try {
      let pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (pathname.endsWith('/')) pathname += 'index.html';
      const file = resolve(directory, `.${pathname}`);
      if (!file.startsWith(directory + sep) || !statSync(file).isFile()) {
        response.writeHead(404); response.end('Not found'); return;
      }
      response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store', 'Content-Length':statSync(file).size });
      createReadStream(file).pipe(response);
    } catch { response.writeHead(404); response.end('Not found'); }
  });
  return new Promise((resolveServer) => server.listen(port, '127.0.0.1', () => resolveServer({ server, origin:`http://127.0.0.1:${server.address().port}` })));
}
