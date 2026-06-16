import {
  defineConfig
} from "./chunk-HIKB5TGB.mjs";
import "./chunk-KFWUORR2.mjs";
import "./chunk-SFS4VZXY.mjs";
import "./chunk-GVOEL42O.mjs";
import "./chunk-63VEDX44.mjs";
import {
  init_esm
} from "./chunk-IQEFHCNE.mjs";

// trigger.config.ts
init_esm();
var trigger_config_default = defineConfig({
  project: process.env.TRIGGER_PROJECT_REF ?? "proj_replace_me",
  runtime: "node-22",
  maxDuration: 3600,
  dirs: ["./trigger"],
  build: {}
});
var resolveEnvVars = void 0;
export {
  trigger_config_default as default,
  resolveEnvVars
};
//# sourceMappingURL=trigger.config.mjs.map
