export function staleRequestError() {
  return new DOMException("A newer reader request replaced this one", "AbortError");
}

export function isAbortLikeError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}
