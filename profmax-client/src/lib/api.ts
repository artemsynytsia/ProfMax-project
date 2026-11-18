// localhost працює лише коли фронтенд і бекенд на одному пристрої — з
// телефона в тій же мережі "localhost" означає сам телефон. Тому за
// замовчуванням беремо той самий хост, з якого відкрито сторінку
// (комп'ютер чи телефон однаково потраплять на бекенд на порту 5000).
const inferredBase =
  typeof window !== "undefined"
    ? `${window.location.protocol}//${window.location.hostname}:5000`
    : "http://localhost:5000";

export const API_BASE = import.meta.env.VITE_API_URL || inferredBase;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  // Для FormData не задаємо Content-Type самі — браузер має проставити його
  // разом з правильним multipart boundary, інакше бекенд не розпарсить файл.
  const isFormData = options.body instanceof FormData;

  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...options.headers,
    },
    ...options,
  });

  const isJson = res.headers.get("content-type")?.includes("application/json");
  const body = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    throw new ApiError(body?.error || `Помилка запиту (${res.status})`, res.status);
  }

  return body as T;
}
