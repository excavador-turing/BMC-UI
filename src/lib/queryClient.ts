import { QueryClient } from "@tanstack/react-query";

import { mutationErrorCache } from "@/lib/mutationErrorToast";

/**
 * One query client.
 *
 * `retry` is a choice, written at the call. The board application retries a
 * failed read. A fleet board does not: a board that is down would otherwise
 * be asked three more times on every card. Changes are sent even while the
 * browser reports itself offline, so none is held and sent later.
 */
export function makeQueryClient(choice: {
  retry: boolean;
  boardName?: string;
}) {
  return new QueryClient({
    defaultOptions: {
      ...(choice.retry ? {} : { queries: { retry: false } }),
      mutations: { networkMode: "always" },
    },
    mutationCache: mutationErrorCache(choice.boardName),
  });
}
