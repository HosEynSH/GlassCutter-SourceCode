const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    readViewFile: (tabName) => ipcRenderer.invoke('read-view-file', tabName)
});