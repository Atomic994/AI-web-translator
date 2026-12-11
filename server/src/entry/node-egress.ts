import { lookup } from "node:dns/promises";
import { Agent, fetch as pinnedFetch } from "undici";
import ipaddr from "ipaddr.js";
import { Fault } from "../common.ts";

export function nodeEgress(origins = "") {
  const allowed = new Set(origins.split(",").map(value => value.trim()).filter(Boolean));
  const hostname = (url: URL) => url.hostname.replace(/^\[|\]$/g, "");
  const validateUpstream = (url: URL) => {
    if (allowed.has(url.origin)) return;
    const host = hostname(url);
    if (url.protocol !== "https:" || url.port || !host.includes(".") || ipaddr.isValid(host)
      || /(?:^|\.)(localhost|local|internal|lan|home|invalid|arpa)$/.test(host)) throw new Fault(400, "upstream_origin_denied");
  };
  const upstream: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    validateUpstream(url);
    const host = hostname(url);
    const addresses = await lookup(host, { all: true });
    init?.signal?.throwIfAborted();
    if (!addresses.length || (!allowed.has(url.origin) && addresses.some(({ address }) => ipaddr.process(address).range() !== "unicast"))) {
      throw new Fault(400, "upstream_address_denied");
    }
    const dispatcher = new Agent({ connect: { lookup: (_host, options, callback) => {
      if (options.all) callback(null, addresses);
      else callback(null, addresses[0].address, addresses[0].family);
    } } });
    try {
      const response = await pinnedFetch(url, { ...init, redirect: "manual", dispatcher } as Parameters<typeof pinnedFetch>[1]);
      // close() lets the active response finish before closing its connection.
      void dispatcher.close().catch(() => {});
      return response as unknown as Response;
    } catch (error) {
      void dispatcher.destroy();
      throw error;
    }
  };
  return { upstream, validateUpstream };
}
