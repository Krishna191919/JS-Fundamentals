import { createRequire } from "node:module";
import { sleep } from "./async-utils.js";

const require = createRequire(import.meta.url);
const { add } = require("./legacy.cjs");

console.log("start");
console.log(`add(2, 3) from CJS = ${add(2, 3)}`);
await sleep(100); // top-level await works in ESM
console.log("done after 100ms");
