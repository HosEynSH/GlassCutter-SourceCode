const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const sharp = require('sharp');

function getBinPath(filename) {
    const isDev = !app.isPackaged;
    const basePath = isDev 
        ? path.join(__dirname, '..', '..', 'bin', 'win32')
        : path.join(process.resourcesPath, 'bin', 'win32');
    return path.join(basePath, filename);
}

const ffmpegPath = getBinPath('ffmpeg.exe');
const ffprobePath = getBinPath('ffprobe.exe');

let activeFFmpegProcess = null;
let activeFFmpegReject = null;
let isSharpCancelled = false;

function createWindow() {
  const win = new BrowserWindow({
    width: 1000,
    height: 700,
    icon: path.join(__dirname, '../renderer/assets/images/icon.ico'),
    webPreferences: {
    preload: path.join(__dirname, 'preload.js'),
    nodeIntegration: false,
    contextIsolation: true
    }
  });
  win.loadFile(path.join(__dirname, '../renderer/index.html'));
   Menu.setApplicationMenu(null);
}

ipcMain.handle('read-view-file', async (event, tabName) => {
  try {
    const filePath = path.join(__dirname, '..', 'renderer', 'views', `${tabName}.html`);
    return fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    throw error;
  }
});

ipcMain.handle('dialog:openFile', async (event, options) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
        title: 'Select Input File',
        properties: ['openFile'],
        ...options
    });
    if (!canceled) return filePaths[0];
    return null;
});

ipcMain.handle('dialog:saveFile', async (event, options) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePath } = await dialog.showSaveDialog(window, {
        title: 'Save Destination',
        ...options
    });
    if (!canceled) return filePath;
    return null;
});

ipcMain.handle('ffmpeg:execute', (event, args) => {
    return new Promise((resolve, reject) => {
        if (activeFFmpegProcess) {
            activeFFmpegProcess.kill();
            activeFFmpegProcess = null;
            if (activeFFmpegReject) activeFFmpegReject({ cancelled: true });
        }
        const process = spawn(ffmpegPath, args);
        activeFFmpegProcess = process;
        activeFFmpegReject = reject;
        let duration = 0;
        let startTime = 0;
        let errorLog = '';

        process.stderr.on('data', (data) => {
            const output = data.toString();
            errorLog += output;

            const durationMatch = output.match(/Duration: (\d{2}):(\d{2}):(\d{2}\.\d+)/);
            if (durationMatch && !duration) {
                duration = parseInt(durationMatch[1]) * 3600 + parseInt(durationMatch[2]) * 60 + parseFloat(durationMatch[3]);
                startTime = Date.now();
            }

            const timeMatch = output.match(/time=(\d{2}):(\d{2}):(\d{2}\.\d+)/);
            if (timeMatch && duration > 0) {
                const currentTime = parseInt(timeMatch[1]) * 3600 + parseInt(timeMatch[2]) * 60 + parseFloat(timeMatch[3]);
                let percent = (currentTime / duration) * 100;
                if(percent > 100) percent = 100;

                const elapsedSec = (Date.now() - startTime) / 1000;
                if (elapsedSec > 0 && currentTime > 0) {
                    const currentSpeed = currentTime / elapsedSec;
                    const remainingSec = (duration - currentTime) / currentSpeed;
                    const etaMins = Math.floor(remainingSec / 60).toString().padStart(2, '0');
                    const etaSecs = Math.floor(remainingSec % 60).toString().padStart(2, '0');
                    event.sender.send('ffmpeg:progress', {
                        percent: percent.toFixed(1),
                        eta: `${etaMins}:${etaSecs}`
                    });
                }
            }
        });

        process.on('close', (code) => {
            activeFFmpegProcess = null;
            activeFFmpegReject = null;
            if (code === 0) {
                resolve({ success: true });
            } else {
                reject({ success: false, error: errorLog });
            }
        });
    });
});

ipcMain.handle('ffmpeg:cancel', (event) => {
    if (activeFFmpegProcess) {
        activeFFmpegProcess.kill();
        activeFFmpegProcess = null;
        if (activeFFmpegReject) {
            activeFFmpegReject({ cancelled: true });
            activeFFmpegReject = null;
        }
        return { cancelled: true };
    }
    return { cancelled: false };
});

ipcMain.handle('check-file-exists', async (event, filePath) => {
  try {
    return fs.existsSync(filePath);
  } catch (error) {
    return false;
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

ipcMain.handle('ffprobe:execute', (event, filePath) => {
    return new Promise((resolve, reject) => {
        const args = [
            '-v', 'quiet',
            '-print_format', 'json',
            '-show_format',
            '-show_streams',
            filePath
        ];
        const process = spawn(ffprobePath, args);
        let output = '';
        let errorOutput = '';

        process.stdout.on('data', (data) => {
            output += data.toString();
        });
        process.stderr.on('data', (data) => {
            errorOutput += data.toString();
        });
        process.on('close', (code) => {
            if (code === 0) {
                resolve({ success: true, data: output });
            } else {
                reject({ success: false, error: errorOutput });
            }
        });
    });
});

ipcMain.handle('sharp:execute', async (event, { action, options }) => {
    isSharpCancelled = false;
    try {
        if (isSharpCancelled) return { cancelled: true };
        let pipeline = sharp(options.input);
        switch (action) {
            case 'image-convert':
                pipeline = pipeline.toFormat(options.format, { quality: options.quality });
                break;

            case 'image-resize':
                pipeline = pipeline.resize({
                    width: options.width,
                    height: options.height,
                    fit: options.fit
                });
                break;

            case 'image-compress':
                if (options.input.toLowerCase().endsWith('.png')) {
                    pipeline = pipeline.png({ quality: options.quality });
                } else if (options.input.toLowerCase().endsWith('.webp')) {
                    pipeline = pipeline.webp({ quality: options.quality });
                } else {
                    pipeline = pipeline.jpeg({ quality: options.quality });
                }
                break;

            case 'image-rotate':
                pipeline = pipeline.rotate(options.angle);
                break;

            case 'image-flip':
                if (options.direction === 'horizontal' || options.direction === 'both') {
                    pipeline = pipeline.flop();
                }
                if (options.direction === 'vertical' || options.direction === 'both') {
                    pipeline = pipeline.flip();
                }
                break;

            case 'image-filters':
                pipeline = pipeline.modulate({
                    brightness: options.brightness,
                    saturation: options.saturation
                });
                if (options.contrast !== undefined && options.contrast !== 1) {
                    pipeline = pipeline.linear(options.contrast, -(0.5 * options.contrast) + 0.5);
                }
                break;

            case 'image-merge':
                if (options.blendImage) {
                    pipeline = pipeline.composite([{
                        input: options.blendImage,
                        gravity: 'centre'
                    }]);
                }
                break;
        }

        if (isSharpCancelled) return { cancelled: true };

        await pipeline.toFile(options.output);
        
        if (isSharpCancelled) {
            if (fs.existsSync(options.output)) {
                fs.unlinkSync(options.output);
            }
            return { cancelled: true };
        }

        return { success: true };

    } catch (error) {
        return { success: false, error: error.message };
    }
});

ipcMain.handle('sharp:cancel', async () => {
    isSharpCancelled = true;
    return { cancelled: true };
});

ipcMain.handle('get-file-size', async (event, filePath) => {
    try {
        const stats = fs.statSync(filePath);
        return stats.size;
    } catch (error) {
        return null;
    }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});