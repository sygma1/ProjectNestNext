const API_PREFIX = '/api/backend';

async function proxy(request: Request): Promise<Response> {
  const incomingUrl = new URL(request.url);
  const backendUrl = new URL(
    process.env.BACKEND_INTERNAL_URL ?? 'http://127.0.0.1:3000',
  );
  backendUrl.pathname = `${backendUrl.pathname.replace(/\/$/, '')}${incomingUrl.pathname.slice(API_PREFIX.length)}`;
  backendUrl.search = incomingUrl.search;

  const headers = new Headers(request.headers);
  headers.delete('connection');
  headers.delete('content-length');
  headers.delete('host');

  let response: Response;
  try {
    response = await fetch(backendUrl, {
      method: request.method,
      headers,
      body:
        request.method === 'GET' || request.method === 'HEAD'
          ? undefined
          : await request.arrayBuffer(),
      cache: 'no-store',
      redirect: 'manual',
    });
  } catch {
    return Response.json(
      { message: 'Backend API is unavailable' },
      { status: 502 },
    );
  }

  const responseHeaders = new Headers(response.headers);
  responseHeaders.delete('connection');
  responseHeaders.delete('content-length');
  responseHeaders.delete('transfer-encoding');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders,
  });
}

export {
  proxy as DELETE,
  proxy as GET,
  proxy as PATCH,
  proxy as POST,
  proxy as PUT,
};
