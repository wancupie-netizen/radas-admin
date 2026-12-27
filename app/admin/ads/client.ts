export async function request<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch('/admin/api/' + path, {
    cache: 'no-store',
    signal: AbortSignal.timeout(path === 'ads/image' ? 125000 : 65000),
    ...(body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  }).catch(() => null);
  const data = (await res?.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res?.ok || !data)
    throw new Error(
      data?.error ||
        'Sambungan terputus. Semak sesi log masuk dan penggunaan API sebelum mencuba semula.',
    );
  return data;
}
