/** Calls api.php?action=<name>. Sends JSON when `body` is given (POST), otherwise GET. */
export async function api(action, body) {
  const res = await fetch(`api.php?action=${action}`, body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Request failed'), { status: res.status });
  return data;
}
