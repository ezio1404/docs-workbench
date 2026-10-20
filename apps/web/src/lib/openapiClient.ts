import { getDesktopBridge } from "@/lib/desktop";
import type { paths } from "@/lib/generated/api-types";

// In the Electron shell the preload injects an absolute base URL (random API
// port); the browser build falls back to the build-time env (empty → relative,
// proxied by Vite in dev). Resolved per call so the shell's runtime value is
// always honored regardless of module-eval order.
function apiBase(): string {
  return getDesktopBridge()?.apiBaseUrl ?? (import.meta.env.VITE_API_BASE_URL || "");
}

type OpenApiMethod = "get" | "put" | "post" | "delete" | "patch";
type Operation<P extends keyof paths, M extends OpenApiMethod> = NonNullable<paths[P][M]>;
type QueryParams<Op> = Op extends { parameters: { query: infer Query } } ? Query : never;
type PathParams<Op> = Op extends { parameters: { path: infer Params } } ? Params : never;
type JsonRequestBody<Op> = Op extends { requestBody: { content: { "application/json": infer Body } } } ? Body : never;
type JsonResponse<Op> = Op extends { responses: { 200: { content: { "application/json": infer Response } } } }
  ? Response
  : unknown;

type QueryOption<Op> = [QueryParams<Op>] extends [never] ? { query?: never } : { query: QueryParams<Op> };
type PathOption<Op> = [PathParams<Op>] extends [never] ? { pathParams?: never } : { pathParams: PathParams<Op> };
type BodyOption<Op> = [JsonRequestBody<Op>] extends [never] ? { body?: never } : { body: JsonRequestBody<Op> };

type OpenApiRequestOptions<P extends keyof paths, M extends OpenApiMethod> = QueryOption<Operation<P, M>> &
  PathOption<Operation<P, M>> &
  BodyOption<Operation<P, M>> & {
    etag?: string | null;
    headers?: HeadersInit;
    signal?: AbortSignal;
  };
type OpenApiUrlOptions<P extends keyof paths, M extends OpenApiMethod> = {
  pathParams?: PathParams<Operation<P, M>>;
  query?: QueryParams<Operation<P, M>>;
};

export type OpenApiJsonResponse<P extends keyof paths, M extends OpenApiMethod> = JsonResponse<Operation<P, M>>;

export type OpenApiConditionalResult<T> =
  | { status: "fresh"; data: T; etag: string | null }
  | { status: "not_modified"; etag: string | null };

function queryValueEntries(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) return value.flatMap(queryValueEntries);
  return [String(value)];
}

export function openApiUrl<P extends keyof paths, M extends OpenApiMethod>(
  path: P,
  options?: OpenApiUrlOptions<P, M>,
) {
  let resolvedPath = String(path);
  const pathParams = (options?.pathParams || {}) as Record<string, string | number | boolean>;
  Object.entries(pathParams).forEach(([key, value]) => {
    resolvedPath = resolvedPath.replace(`{${key}}`, encodeURIComponent(String(value)));
  });

  const params = new URLSearchParams();
  const query = (options?.query || {}) as Record<string, unknown>;
  Object.entries(query).forEach(([key, value]) => {
    queryValueEntries(value).forEach((entry) => params.append(key, entry));
  });
  const queryString = params.toString();
  return `${apiBase()}${resolvedPath}${queryString ? `?${queryString}` : ""}`;
}

async function parseResponseJson(response: Response) {
  const contentType = response.headers.get("Content-Type") || "";
  if (contentType.includes("application/json")) return response.json();
  const text = await response.text();
  return text ? { detail: text } : null;
}

// Carries the HTTP status so callers can branch on it (e.g. 409 = conflict).
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// Takes the already-parsed body: reading the response a second time throws
// (body used), which used to drop the API's `detail` for a bare statusText.
function responseError(response: Response, data: unknown) {
  const message =
    data && typeof data === "object" && ("detail" in data || "error" in data)
      ? String((data as { detail?: unknown; error?: unknown }).detail || (data as { error?: unknown }).error)
      : response.statusText;
  return new ApiError(message, response.status);
}

export async function openApiJson<P extends keyof paths, M extends OpenApiMethod>(
  method: M,
  path: P,
  options: OpenApiRequestOptions<P, M>,
): Promise<OpenApiJsonResponse<P, M>> {
  const response = await fetch(openApiUrl<P, M>(path, options), {
    method: method.toUpperCase(),
    signal: options.signal,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const data = await parseResponseJson(response);
  if (!response.ok) {
    throw responseError(response, data);
  }
  return data as OpenApiJsonResponse<P, M>;
}

export async function openApiJsonConditional<P extends keyof paths, M extends OpenApiMethod>(
  method: M,
  path: P,
  options: OpenApiRequestOptions<P, M>,
): Promise<OpenApiConditionalResult<OpenApiJsonResponse<P, M>>> {
  const response = await fetch(openApiUrl<P, M>(path, options), {
    method: method.toUpperCase(),
    signal: options.signal,
    headers: {
      "Content-Type": "application/json",
      ...(options.etag ? { "If-None-Match": options.etag } : {}),
      ...(options.headers || {}),
    },
  });
  const etag = response.headers.get("ETag");
  if (response.status === 304) {
    return { status: "not_modified", etag };
  }
  const data = await parseResponseJson(response);
  if (!response.ok) {
    throw responseError(response, data);
  }
  return { status: "fresh", data: data as OpenApiJsonResponse<P, M>, etag };
}
