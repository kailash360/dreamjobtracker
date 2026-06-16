import "./chunk-DSFPCVG2.mjs";
import {
  __name,
  init_esm
} from "./chunk-IQEFHCNE.mjs";

// node_modules/@huggingface/hub/dist/sha256-node-ZPWO3OWR.mjs
init_esm();
import { Readable } from "stream";
import { createHash } from "crypto";
async function* sha256Node(buffer, opts) {
  const sha256Stream = createHash("sha256");
  const size = buffer instanceof Blob ? buffer.size : buffer.byteLength;
  let done = 0;
  const readable = buffer instanceof Blob ? Readable.fromWeb(buffer.stream()) : Readable.from(Buffer.from(buffer));
  for await (const buffer2 of readable) {
    sha256Stream.update(buffer2);
    done += buffer2.length;
    yield done / size;
    opts?.abortSignal?.throwIfAborted();
  }
  return sha256Stream.digest("hex");
}
__name(sha256Node, "sha256Node");
export {
  sha256Node
};
//# sourceMappingURL=sha256-node-ZPWO3OWR-PXWHBXXP.mjs.map
