// GENERATED from queryParams.ts by scripts/transpile.ts - do not edit, edit the .ts file
import { mergeURLSearchParams } from "./toolsURLSearchParams.js";
function extractSearchParams(input) {
  if (typeof input !== "string") {
    return new URLSearchParams(input);
  }
  const withoutHash = input.split("#")[0];
  const questionMark = withoutHash.indexOf("?");
  if (questionMark !== -1) {
    return new URLSearchParams(withoutHash.slice(questionMark + 1));
  }
  if (withoutHash.startsWith("/") || /^[a-z][a-z0-9+.-]*:\/\//i.test(withoutHash)) {
    return new URLSearchParams();
  }
  return new URLSearchParams(withoutHash);
}
function createQueryParams(config, keyFn) {
  const names = Object.keys(config);
  function isDefault(name, value) {
    return JSON.stringify(value) === JSON.stringify(config[name].default);
  }
  function urlKey(name, ctx) {
    const base = config[name].getParam ?? name;
    return keyFn ? keyFn(base, ctx) : base;
  }
  function urlKeys(ctx) {
    return names.map((name) => urlKey(name, ctx));
  }
  function separate(search, ctx) {
    return mergeURLSearchParams(new URLSearchParams(), urlKeys(ctx), extractSearchParams(search));
  }
  function decode(search, ctx) {
    const params = extractSearchParams(search);
    const result = {};
    for (const name of names) {
      const raw = params.get(urlKey(name, ctx));
      result[name] = raw !== null ? config[name].decode(raw) : config[name].default;
    }
    return result;
  }
  function diff(search, ctx) {
    const all = decode(search, ctx);
    const result = {};
    for (const name of names) {
      if (!isDefault(name, all[name])) {
        result[name] = all[name];
      }
    }
    return result;
  }
  function apply(search, updates, ctx) {
    const next = extractSearchParams(search);
    for (const name of names) {
      const value = updates[name];
      if (value === void 0) {
        continue;
      }
      const key = urlKey(name, ctx);
      if (value === null || isDefault(name, value)) {
        next.delete(key);
      } else {
        next.set(key, config[name].encode(value));
      }
    }
    return next;
  }
  return { urlKey, urlKeys, separate, decode, diff, apply };
}
export {
  createQueryParams as default,
  extractSearchParams
};
