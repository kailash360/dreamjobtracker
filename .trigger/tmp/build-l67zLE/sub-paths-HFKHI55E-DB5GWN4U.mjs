import "./chunk-DSFPCVG2.mjs";
import {
  __name,
  init_esm
} from "./chunk-IQEFHCNE.mjs";

// node_modules/@huggingface/hub/dist/sub-paths-HFKHI55E.mjs
init_esm();
import { readdir, stat } from "fs/promises";
import { fileURLToPath, pathToFileURL } from "url";
async function subPaths(path, maxDepth = 10) {
  const state = await stat(path);
  if (!state.isDirectory()) {
    return [{ path, relativePath: "." }];
  }
  const files = await readdir(path, { withFileTypes: true });
  const ret = [];
  for (const file of files) {
    const filePath = pathToFileURL(fileURLToPath(path) + "/" + file.name);
    if (file.isDirectory()) {
      ret.push(
        ...(await subPaths(filePath, maxDepth - 1)).map((subPath) => ({
          ...subPath,
          relativePath: `${file.name}/${subPath.relativePath}`
        }))
      );
    } else {
      ret.push({ path: filePath, relativePath: file.name });
    }
  }
  return ret;
}
__name(subPaths, "subPaths");
export {
  subPaths
};
//# sourceMappingURL=sub-paths-HFKHI55E-DB5GWN4U.mjs.map
