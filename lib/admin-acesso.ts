import { timingSafeEqual } from "node:crypto";

/** Token do admin (?token=… na URL ou campo do formulário). */
export function adminAutorizado(token: string | undefined | null): boolean {
  const expected = process.env.ADMIN_TOKEN;
  if (!expected || !token) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
