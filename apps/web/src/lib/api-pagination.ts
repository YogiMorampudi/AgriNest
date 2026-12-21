export interface ApiPage<T> {
  count: number;
  next: string | null;
  results: T[];
}

export function apiPagePath(endpoint: string, nextUrl: string | null) {
  if (!nextUrl) return endpoint;
  const search = new URL(nextUrl, "http://agrinest.local").search;
  return `${endpoint}${search}`;
}
