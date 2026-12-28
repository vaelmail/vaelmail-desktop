import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const harden = readFileSync(resolve(process.cwd(), "public/harden.js"), "utf8");
function run(setup: string, code: string) {
  const context: Record<string, unknown> = {};
  runInNewContext(setup + '\n(function(){"use strict";' + code + "\n})();", context);
  return context;
}
const plainFreeze = "Object.freeze(Object.prototype);";

const library = `
  function Signal(value) { this.v = value; }
  Signal.prototype.valueOf = function () { return this.v; };
  Signal.prototype.toString = function () { return this.v + ""; };
  var signal = new Signal(41);
  signal.v++;
  globalThis.out = [signal.valueOf(), String(signal)];
`;

describe("Object.prototype hardening", () => {
  it("reproduces the desktop crash with Tauri's plain freeze", () => {
    expect(() => run(plainFreeze, library)).toThrow(
      /Cannot assign to read only property 'valueOf'/,
    );
    expect(() =>
      run(plainFreeze, "function A(){};A.prototype={size:1};A.prototype.constructor=A;"),
    ).toThrow(/read only property 'constructor'/);
  });
  it("lets libraries override built-ins on their own objects", () => {
    expect(run(harden, library).out).toEqual([42, "42"]);
    const ctx = run(
      harden,
      `function A(){};A.prototype={size:1};A.prototype.constructor=A;A.prototype.toString=function(){return "a"};
       var o={};o.hasOwnProperty=function(){return "own"};
       globalThis.r=[String(new A()),o.hasOwnProperty(),Object.keys(o).join(),({}).toString(),Object.isFrozen(Object.prototype)];`,
    );
    expect(ctx.r).toEqual(["a", "own", "hasOwnProperty", "[object Object]", true]);
  });
  it("still blocks prototype pollution", () => {
    expect(() => run(harden, "Object.prototype.polluted=1;")).toThrow();
    expect(() => run(harden, "Object.prototype.toString=function(){};")).toThrow(
      /read only property 'toString'/,
    );
    expect(() =>
      run(harden, 'Object.defineProperty(Object.prototype,"valueOf",{value:1});'),
    ).toThrow();
    const ctx = run(
      harden,
      'var o=JSON.parse(\'{"__proto__":{"admin":true}}\');globalThis.r=({}).admin;',
    );
    expect(ctx.r).toBeUndefined();
  });
});
