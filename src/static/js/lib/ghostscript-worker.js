self.onmessage = async ({ data: { bytes, args } }) => {
  const log = [];
  try {
    const { default: load } = await import("/models/ghostpdl-wasm/1.1.0/gs.js");
    const gs = await load({ print: (line) => log.push(line), printErr: (line) => log.push(line) });
    gs.FS.writeFile("/in.pdf", bytes);
    const code = gs.callMain([...args, "-sOutputFile=/out.pdf", "/in.pdf"]);
    let output = null;
    try {
      output = gs.FS.readFile("/out.pdf");
    } catch {}
    if (code !== 0 || !output?.length) throw new Error(log.filter(Boolean).slice(-3).join(" ") || `ghostscript exit ${code}`);
    self.postMessage({ output }, [output.buffer]);
  } catch (error) {
    self.postMessage({ error: String(error?.message ?? error), log: log.slice(-5) });
  }
};
