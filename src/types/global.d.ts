declare module "*.html" {
  const value: string;
  export default value;
}

/** Plugin version, injected at build time from the release tag. */
declare const __PLUGIN_VERSION__: string;
