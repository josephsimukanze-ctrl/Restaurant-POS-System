const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  printSilent: (html) => ipcRenderer.invoke('print-silent', html),
  isElectron: true,
});

// Clears auth on every app open so login is always required
window.addEventListener('DOMContentLoaded', () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
});
