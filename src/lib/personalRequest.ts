import { localEdition } from "@/deployment";
import { api, ApiError, type ApiOptions } from "./api";

export async function personalRequest<T>(path: string, options: ApiOptions = {}) {
  if (!localEdition) return api<T>(path, options);
  const { localRequest } = await import("./localRequest");
  try {
    options.signal?.throwIfAborted();
    const result = await localRequest(path, options);
    options.signal?.throwIfAborted();
    return result as T;
  } catch (error) {
    if (options.signal?.aborted || error instanceof ApiError) throw error;
    throw new ApiError(503, "local_storage_failed");
  }
}
