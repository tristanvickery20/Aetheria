// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 JGengine authors
// Source: https://github.com/Noisemaker111/jgengine/blob/9fac6f418af35cafea82685d5e8a794d53c2332f/packages/core/src/devtools/saveEndpoint.ts
// Modified for Tales of Drak: extracted environment helpers only; no save endpoint or page globals.
// See docs/third-party/jgengine/LICENSE and NOTICE.
/** The bundler-provided build flags the engine reads. @internal */
export interface BuildEnv {
  DEV?: boolean;
  PROD?: boolean;
  NODE_ENV?: string | undefined;
  VITE_JGENGINE_DEV_PROXY?: string | undefined;
}

/**
 * Read the bundler's build flags. Each member is named literally: Vite replaces exactly
 * `import.meta.env.<NAME>`, and its server-side module runner throws on any other use of
 * `import.meta.env` (a whole-object read breaks server rendering). Off Vite, `import.meta.env`
 * may be missing, so the read is guarded. @internal
 */
export function readBuildEnv(): BuildEnv {
  try {
    return {
      // @ts-ignore -- `vite/client` types are not part of this package's own tsconfig
      DEV: import.meta.env.DEV,
      // @ts-ignore -- `vite/client` types are not part of this package's own tsconfig
      PROD: import.meta.env.PROD,
      // @ts-ignore -- `vite/client` types are not part of this package's own tsconfig
      NODE_ENV: import.meta.env.NODE_ENV,
      // @ts-ignore -- `vite/client` types are not part of this package's own tsconfig
      VITE_JGENGINE_DEV_PROXY: import.meta.env.VITE_JGENGINE_DEV_PROXY,
    };
  } catch {
    return {};
  }
}

function readProcessNodeEnv(): string | undefined {
  const proc = (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process;
  return proc?.env?.NODE_ENV;
}

/** True once a bundler or Node marks the build as production — the signal
 * `installSaveEndpoint` refuses to run under, even if a caller forgot its own
 * `import.meta.env.DEV` guard.
 * @internal
 */
export function isProductionEnvironment(): boolean {
  const env = readBuildEnv();
  if (env.PROD === true) return true;
  if (env.DEV === true) return false;
  return (env.NODE_ENV ?? readProcessNodeEnv()) === "production";
}

