/**
 * The legacy `opt=` / `type=` envelope, and the check that an older daemon's
 * HTML page is not a document. One of each, so a new call does not grow a
 * third copy of `response[0].result` or of "this daemon has no …".
 */
import type { AxiosRequestConfig, AxiosResponse } from "axios";

import {
  type Requester,
  sendStateChange,
  type StateChangeConfig,
} from "./stateChange.ts";

export interface APIResponse<T> {
  response: {
    result: T;
  }[];
}

/** The payload inside the envelope. */
export function legacyResult<T>(data: APIResponse<T>): T {
  return data.response[0].result;
}

interface Getter {
  get<T>(url: string, config?: AxiosRequestConfig): Promise<AxiosResponse<T>>;
}

/** `GET /bmc?opt=get&type=…`, unwrapped. Extra params and a timeout stay the caller's. */
export async function legacyGet<T>(
  api: Getter,
  type: string,
  params?: Record<string, unknown>,
  config?: AxiosRequestConfig
): Promise<T> {
  const response = await api.get<APIResponse<T>>("/bmc", {
    ...config,
    params: { opt: "get", type, ...params },
  });
  return legacyResult(response.data);
}

/** `POST /bmc?opt=set&type=…` through the state-change helper, unwrapped. */
export async function legacySet<T>(
  api: Requester,
  type: string,
  params?: Record<string, unknown>,
  config?: StateChangeConfig
): Promise<T> {
  const response = await sendStateChange<APIResponse<T>>(api, "/bmc", {
    ...config,
    params: { opt: "set", type, ...params },
  });
  return legacyResult(response.data);
}

/**
 * An older daemon answers an unknown path with the web interface, status 200.
 * That page is not the document, and the message says which endpoint is missing.
 */
export function requireDaemon<T>(
  data: unknown,
  isShape: (value: unknown) => value is T,
  missing: string
): T {
  if (!isShape(data)) throw new Error(missing);
  return data;
}

/** A GET that must come back as `isShape`, or `missing`. */
export async function guardedGet<T>(
  api: Getter,
  url: string,
  isShape: (value: unknown) => value is T,
  missing: string,
  config?: AxiosRequestConfig
): Promise<T> {
  const { data } = await api.get<unknown>(url, config);
  return requireDaemon(data, isShape, missing);
}
