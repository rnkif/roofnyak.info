const LOCKED = ['micropip', 'pycryptodome', 'brotli', 'certifi'];
const WHEELS = ['mutagen-1.48.1-py3-none-any.whl', 'websockets-17.4-py3-none-any.whl', 'yt_dlp_ejs-0.9.0-py3-none-any.whl'];

export async function installDependencies(py, { locked = [], pypi = [] } = {}) {
  await py.loadPackage([...LOCKED, ...locked], { messageCallback: () => {} });
  const micropip = py.pyimport('micropip');
  return micropip.install([...WHEELS.map((name) => new URL(`/models/pyodide/pypi/${name}`, self.location.href).href), ...pypi]);
}
