// Seamless standalone API layer backed by demoEngine (demoSnapshot.json + localStorage).
// Works identically offline and on static Vercel deployments with zero backend/auth errors.
import { handleDemoRequest } from './demoEngine';

export function setCsrfToken(_token: string) {
  // No-op in standalone demo mode
}

export class ApiError extends Error {
  status: number;
  code: string;
  fieldErrors?: Record<string, string>;

  constructor(status: number, code: string, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export async function api<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  try {
    return (await handleDemoRequest(path, init)) as T;
  } catch (err: any) {
    throw new ApiError(400, 'DEMO_ERROR', err?.message ?? 'Operation failed');
  }
}

export function formatTimeIst(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

export function formatDateIst(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}
