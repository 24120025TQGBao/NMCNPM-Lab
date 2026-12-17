
import { createServer } from 'node:http';

const HOST = '127.0.0.1';
const PORT = 8091;

const server = createServer((req, res) => {
  const pathname = new URL(
    req.url,
    `http://${HOST}:${PORT}`
  ).pathname;

  if (pathname === '/robots.txt') {
    res.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8'
    });

    return res.end(
      'User-agent: *\n' +
      'Allow: /recipe-html\n' +
      'Allow: /recipe-json\n' +
      'Disallow: /private\n'
    );
  }

  if (pathname === '/terms') {
    res.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8'
    });

    return res.end(
      'Local mock website for crawler testing only.'
    );
  }

  if (pathname === '/recipe-html') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8'
    });

    return res.end(
      '<html>\n' +
      '<body>\n' +
      '  <h1>Phở bò</h1>\n' +
      '  <p>Nguyên liệu: thịt bò, bánh phở</p>\n' +
      '</body>\n' +
      '</html>\n'
    );
  }

  if (pathname === '/recipe-json') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8'
    });

    return res.end(
      '{ "dish": "Phở bò", "servings": 2 }\n'
    );
  }

  if (pathname === '/private') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8'
    });

    return res.end(
      'Crawler must not access this page.'
    );
  }

  if (pathname === '/forbidden') {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  if (pathname === '/rate-limited') {
    res.writeHead(429, {
      'Retry-After': '60'
    });

    return res.end('Too Many Requests');
  }

  res.writeHead(404, {
    'Content-Type': 'text/plain'
  });

  res.end('Not Found');
});

server.listen(PORT, HOST, () => {
  console.log(
    `Mock website running at http://${HOST}:${PORT}`
  );
});
