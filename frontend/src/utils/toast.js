const listeners = new Set();

function addListener(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify(type, message) {
  listeners.forEach(fn => fn({ id: Date.now() + Math.random(), type, message }));
}

const toast = {
  success: (msg) => notify('success', msg),
  error:   (msg) => notify('error',   msg),
  warning: (msg) => notify('warning', msg),
  info:    (msg) => notify('info',    msg),
};

export { addListener };
export default toast;
