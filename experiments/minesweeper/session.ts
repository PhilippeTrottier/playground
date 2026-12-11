export function sessionSeed(search: string, generate: () => number): number {
  const value = new URLSearchParams(search).get('seed');
  return value !== null && /^\d+$/.test(value) && Number(value) <= 4_294_967_295
    ? Number(value)
    : generate();
}
