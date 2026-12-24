import type { AxiosError } from "axios";

/**
 * The sentence in a refusal, from whichever shape the daemon used.
 *
 * `detail` is problem+json. `response[0].result` is the legacy envelope.
 * A string body is what an older path returns as plain text. The first of
 * those that is a non-empty string wins.
 */
export function daemonReason(data: unknown): string | null {
  if (data && typeof data === "object" && "detail" in data) {
    const detail = (data as { detail?: unknown }).detail;
    if (typeof detail === "string" && detail.trim() !== "")
      return detail.trim();
  }
  if (data && typeof data === "object") {
    const result = (data as { response?: { result?: unknown }[] }).response?.[0]
      ?.result;
    if (typeof result === "string" && result.trim() !== "")
      return result.trim();
  }
  if (typeof data === "string" && data.trim() !== "") return data.trim();
  return null;
}

/**
 * What bmcd said, in words. `daemonReason` reads the body. When that body
 * has no sentence, the status text, then axios's own message.
 */
export function bmcdMessage(error: Error): string {
  const response = (error as AxiosError).response;
  const reason = daemonReason(response?.data);
  if (reason !== null) return reason;
  const text = response?.statusText;
  return text !== undefined && text !== "" ? text : error.message;
}
