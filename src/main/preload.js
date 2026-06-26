const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    readViewFile: (tabName) => ipcRenderer.invoke('read-view-file', tabName),
    selectFile: (options) => ipcRenderer.invoke('dialog:openFile', options),
    saveFile: (options) => ipcRenderer.invoke('dialog:saveFile', options),
    executeFFmpeg: (args) => ipcRenderer.invoke('ffmpeg:execute', args),
    cancelFFmpeg: () => ipcRenderer.invoke('ffmpeg:cancel'),
    checkFileExists: (filePath) => ipcRenderer.invoke('check-file-exists', filePath),
    executeFFprobe: (filePath) => ipcRenderer.invoke('ffprobe:execute', filePath),
    executeSharp: (action, options) => ipcRenderer.invoke('sharp:execute', { action, options }),
    cancelSharp: () => ipcRenderer.invoke('sharp:cancel'),
    getFileSize: (filePath) => ipcRenderer.invoke('get-file-size', filePath),
    onFFmpegProgress: (callback) => {
        ipcRenderer.removeAllListeners('ffmpeg:progress');
        ipcRenderer.on('ffmpeg:progress', (_event, data) => callback(data));
    }
});