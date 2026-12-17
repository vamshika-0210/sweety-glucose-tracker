export async function request(path, body, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch('/api' + path, body === undefined ? { method } : {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (response.status === 204) return;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(data?.error || 'Cannot reach Sweety. Please try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}
