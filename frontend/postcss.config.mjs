import fs from "node:fs";

const hasWindowsHashPath = process.platform === "win32" && process.cwd().includes("#");

const sanitize = (target) =>
  typeof target === "string" ? target.replaceAll("\0#", "#") : target;

// Upstream @tailwindcss/node (enhanced-resolve) escapes `#` as `\0#` on Windows paths
// like `D:\Learning\C#\...`, which Node's fs and Turbopack dependency tracker reject.
if (hasWindowsHashPath) {
  const origReadFilePromise = fs.promises.readFile.bind(fs.promises);
  fs.promises.readFile = (target, options) =>
    origReadFilePromise(sanitize(target), options);

  const origStatPromise = fs.promises.stat.bind(fs.promises);
  fs.promises.stat = (target, options) =>
    origStatPromise(sanitize(target), options);

  const origReadFileSync = fs.readFileSync.bind(fs);
  fs.readFileSync = (target, options) =>
    origReadFileSync(sanitize(target), options);

  const origStatSync = fs.statSync.bind(fs);
  fs.statSync = (target, options) =>
    origStatSync(sanitize(target), options);

  const origLstatSync = fs.lstatSync.bind(fs);
  fs.lstatSync = (target, options) =>
    origLstatSync(sanitize(target), options);

  const origRealpathSync = fs.realpathSync.bind(fs);
  fs.realpathSync = (target, options) =>
    origRealpathSync(sanitize(target), options);
}

const sanitizeMessagesPlugin = {
  postcssPlugin: "sanitize-windows-hash-deps",
  OnceExit(_root, { result }) {
    for (const msg of result.messages) {
      if (typeof msg.file === "string") msg.file = sanitize(msg.file);
      if (typeof msg.dir === "string") msg.dir = sanitize(msg.dir);
      if (typeof msg.parent === "string") msg.parent = sanitize(msg.parent);
    }
  },
};

const config = {
  plugins: hasWindowsHashPath
    ? ["@tailwindcss/postcss", sanitizeMessagesPlugin]
    : { "@tailwindcss/postcss": {} },
};

export default config;
