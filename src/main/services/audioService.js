class AudioService {
    constructor() {
        this.isProcessing = false;
        this.setupToastContainer();
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.init());
        } else {
            this.init();
        }
    }

    isProcessingNow() {
        return this.isProcessing;
    }

    cancelProcess() {
        if (this.isProcessing) {
            window.electronAPI.cancelFFmpeg();
            this.showToast('Process cancelled by user.', 'info');
            this.isProcessing = false;
        }
    }

    init() {
        this.bindFilePickers();
        this.bindExecuteButtons();
        window.audioServiceInstance = this;
    }

    bindFilePickers() {
        document.querySelectorAll('.browse-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                const inputWrapper = e.target.closest('.glass-input-wrapper');
                const inputField = inputWrapper.querySelector('.glass-input');
                const filePath = await window.electronAPI.selectFile({
                    filters: [{ name: 'Audio Files', extensions: ['mp3', 'wav', 'aac', 'flac', 'ogg', 'm4a', 'wma', 'm4r'] }]
                });
                
                if (filePath) {
                    inputField.value = filePath;
                    const currentForm = btn.closest('.tool-action-form') || btn.closest('.card.tool-card');
                    if (currentForm) {
                        const saveBtn = currentForm.querySelector('.save-as-btn');
                        const outputField = currentForm.querySelector('[id*="-output"]') || currentForm.querySelectorAll('.glass-input')[1];
                        if (outputField && !outputField.value) {
                            const suffix = saveBtn?.getAttribute('data-suffix') || '_processed';
                            const ext = saveBtn?.getAttribute('data-ext') || 'mp3';
                            const lastDot = filePath.lastIndexOf('.');
                            let baseName = filePath;
                            if (lastDot !== -1) {
                                baseName = filePath.substring(0, lastDot);
                            }
                            outputField.value = `${baseName}${suffix}.${ext}`;
                        }
                    }
                }
            });
        });

        document.querySelectorAll('.save-as-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                const currentForm = btn.closest('.tool-action-form');
                if (!currentForm) return;

                const inputField = currentForm.querySelector('.glass-input');
                const outputField = currentForm.querySelector('[id*="-output"]') || currentForm.querySelectorAll('.glass-input')[1];
                if (!inputField || !outputField) return;

                const suffix = btn.getAttribute('data-suffix') || '_processed';
                const ext = btn.getAttribute('data-ext') || 'mp3';

                let defaultPath = '';
                if (inputField.value) {
                    const lastDot = inputField.value.lastIndexOf('.');
                    const baseName = lastDot !== -1 ? inputField.value.substring(0, lastDot) : inputField.value;
                    defaultPath = `${baseName}${suffix}.${ext}`;
                }

                const filePath = await window.electronAPI.saveFile({
                    defaultPath: defaultPath,
                    filters: [{ name: 'Audio Files', extensions: [ext] }]
                });

                if (filePath) {
                    outputField.value = filePath;
                }
            });
        });
    }

    bindExecuteButtons() {
        document.querySelectorAll('button[data-execute]').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                if (this.isProcessing) {
                    this.showToast('Another process is running. Please wait.', 'error');
                    return;
                }

                const action = btn.getAttribute('data-execute');
                const form = document.getElementById(`form-${action}`);
                if (!form) {
                    this.showToast('Form not found.', 'error');
                    return;
                }

                const inputField = form.querySelector('[id*="-input"], [id$="-path"]') || form.querySelector('input[type="text"]');
                if (!inputField || !inputField.value || inputField.value.trim() === "") {
                    this.showToast('Input cannot be empty. Please select the input file first.', 'error');
                    return;
                }

                const commandArgs = this.buildCommandArgs(action, form);
                if (!commandArgs) return;

                const inputs = form.querySelectorAll('input[required]');
                for (let input of inputs) {
                    if (!input.value) {
                        this.showToast('Please select all required files.', 'error');
                        return;
                    }
                }

                const outputPathField = form.querySelector('[id*="-output"]') || form.querySelectorAll('input[type="text"]')[1];
                if (outputPathField && outputPathField.value) {
                    const fileExists = await window.electronAPI.checkFileExists(outputPathField.value.trim());
                    if (fileExists) {
                        this.showToast('output file already exists. Choose a different path.', 'error');
                        return;
                    }
                }

                await this.executeCommand(commandArgs, form, action);
            });
        });
    }

    buildCommandArgs(action, form) {
        const input = form.querySelector('[id*="-input"], [id$="-path"]')?.value || form.querySelector('input[type="text"]')?.value;
        let output = form.querySelector('[id*="-output"]')?.value;

        if (!input || input.trim() === "") {
            this.showToast('Input cannot be empty. Please select the input file first.', 'error');
            return null;
        }

        const lastSlash = input.lastIndexOf('\\') !== -1 ? input.lastIndexOf('\\') : input.lastIndexOf('/');
        const inputFolder = input.substring(0, lastSlash + 1);
        const baseFileNameWithExt = input.substring(lastSlash + 1);
        const dotIdxInput = baseFileNameWithExt.lastIndexOf('.');
        const inputPureName = dotIdxInput !== -1 ? baseFileNameWithExt.substring(0, dotIdxInput) : baseFileNameWithExt;
        const inputExt = dotIdxInput !== -1 ? baseFileNameWithExt.substring(dotIdxInput + 1) : 'mp3';

        let targetExt = inputExt;
        const saveBtn = form.querySelector('.save-as-btn');
        const suffix = saveBtn?.getAttribute('data-suffix') || `_${action}`;

        if (action === 'audio-convert') {
            targetExt = form.querySelector('#audio-convert-format')?.value || 'mp3';
        } else if (action === 'audio-ringtone') {
            targetExt = form.querySelector('#audio-ringtone-format')?.value || 'mp3';
        }

        if (action !== 'analyze') {
            output = `${inputFolder}${inputPureName}${suffix}.${targetExt}`;
            const outputPathField = form.querySelector('[id*="-output"]') || form.querySelectorAll('input[type="text"]')[1];
            if (outputPathField) {
                outputPathField.value = output;
            }
        }

        const getVal = (selector, fallback) => {
            const el = form.querySelector(selector);
            return el ? el.value : fallback;
        };

        let args = ['-i', input];

        switch (action) {
            case 'audio-convert': {
                const targetFormat = getVal('#audio-convert-format', 'mp3');
                const bitrate = getVal('#audio-convert-bitrate', '192k');
                args.push('-vn');
                const codecMap = {
                    'mp3': 'libmp3lame',
                    'wav': 'pcm_s16le',
                    'aac': 'aac',
                    'flac': 'flac',
                    'ogg': 'libvorbis',
                    'm4a': 'aac'
                };
                if (codecMap[targetFormat]) {
                    args.push('-acodec', codecMap[targetFormat]);
                }
                args.push('-b:a', bitrate);
                break;
            }
            case 'audio-cut': {
                const start = getVal('#audio-cut-start', '00:00:00');
                const end = getVal('#audio-cut-end', '');
                args.push('-ss', start);
                if (end) {
                    args.push('-to', end);
                }
                args.push('-acodec', 'copy');
                break;
            }
            case 'audio-bitrate': {
                const bitrate = getVal('#audio-bitrate-value', '192k');
                args.push('-b:a', bitrate);
                break;
            }
            case 'audio-samplerate': {
                const sampleRate = getVal('#audio-samplerate-value', '44100');
                args.push('-ar', sampleRate);
                break;
            }
            case 'audio-channels': {
                const layout = getVal('#audio-channels-layout', 'stereo');
                let ch = '2';
                if (layout === 'mono') ch = '1';
                else if (layout === '5.1') ch = '6';
                args.push('-ac', ch);
                break;
            }
            case 'audio-volume': {
                const multiplier = parseFloat(getVal('#audio-volume-level', '1.0'));
                const db = 20 * Math.log10(multiplier);
                args.push('-af', `volume=${db.toFixed(2)}dB`);
                break;
            }
            case 'audio-merge': {
                const overlayInput = getVal('#audio-merge-overlay-input', '');
                if (!overlayInput) {
                    this.showToast('Please select an overlay audio file.', 'error');
                    return null;
                }
                args = ['-i', input, '-i', overlayInput, '-filter_complex', 'amix=inputs=2:duration=longest'];
                break;
            }
            case 'audio-mute-channel': {
                const side = getVal('#audio-mutechannel-side', 'left');
                if (side === 'left') {
                    args.push('-af', 'pan=stereo|c0=0.0*c0|c1=1.0*c1');
                } else if (side === 'right') {
                    args.push('-af', 'pan=stereo|c0=1.0*c0|c1=0.0*c1');
                } else {
                    args.push('-af', 'volume=0');
                }
                break;
            }
            case 'audio-normalize': {
                const level = getVal('#audio-normalize-level', '-16');
                args.push('-af', `loudnorm=I=${level}:TP=-1.5:LRA=11`);
                break;
            }
            case 'audio-ringtone': {
                const start = getVal('#audio-ringtone-start', '00:00:00');
                const end = getVal('#audio-ringtone-end', '00:00:30');
                const format = getVal('#audio-ringtone-format', 'mp3');
                args = ['-ss', start, '-i', input, '-to', end, '-vn'];
                if (format === 'm4r') {
                    args.push('-acodec', 'aac', '-f', 'ipod');
                } else {
                    args.push('-acodec', 'libmp3lame');
                }
                break;
            }
            case 'audio-bass': {
                const gain = getVal('#audio-bass-level', '10');
                args.push('-af', `bass=g=${gain}:f=110:w=0.6`);
                break;
            }
            case 'audio-tempo': {
                const speed = getVal('#audio-tempo-value', '1.0');
                args.push('-af', `atempo=${speed}`);
                break;
            }
            case 'audio-silence-remove': {
                const sensitivity = getVal('#audio-silence-sensitivity', 'medium');
                let threshold = '-45dB';
                let duration = '0.5';
                if (sensitivity === 'low') {
                    threshold = '-35dB';
                    duration = '1.0';
                } else if (sensitivity === 'high') {
                    threshold = '-55dB';
                    duration = '0.2';
                }
                args.push('-af', `silenceremove=start_periods=1:start_duration=${duration}:start_threshold=${threshold}:stop_periods=-1:stop_duration=${duration}:stop_threshold=${threshold}`);
                break;
            }
            default:
                this.showToast(`Action '${action}' is not supported.`, 'error');
                return null;
        }

        args.push('-y', output);
        return args;
    }

    async executeCommand(args, form, action) {
        this.isProcessing = true;

        const statusContainer = form.querySelector('.process-status-container');
        const progressBar = statusContainer ? statusContainer.querySelector('.glass-progress-bar-fill') : null;
        const progressText = statusContainer ? statusContainer.querySelector('.process-percent') : null;
        const etaText = statusContainer ? statusContainer.querySelector('.estimated-time-counter') : null;

        if (statusContainer) statusContainer.style.display = 'block';
        if (progressBar) progressBar.style.width = '0%';
        if (progressText) progressText.textContent = 'Starting processing... 0%';
        if (etaText) etaText.textContent = 'Calculating ETA...';

        const executeBtn = form.querySelector('button[data-execute]');
        const originalText = executeBtn ? executeBtn.textContent : 'Execute';

        if (executeBtn) {
            executeBtn.style.opacity = '0.5';
            executeBtn.style.pointerEvents = 'none';
            executeBtn.textContent = 'Processing...';
        }

        let progressReceived = false;
        const watchDogTimeout = setTimeout(() => {
            if (!progressReceived && this.isProcessing) {
                this.isProcessing = false;
                if (executeBtn) {
                    executeBtn.style.opacity = '1';
                    executeBtn.style.pointerEvents = 'auto';
                    executeBtn.textContent = originalText;
                }
                this.showToast('Process timed out. Check if FFmpeg is working.', 'error');
            }
        }, 10000);

        window.electronAPI.onFFmpegProgress((data) => {
            progressReceived = true;
            if (data && data.percent !== undefined) {
                const percent = Math.min(Math.max(parseFloat(data.percent), 0), 100);
                if (progressBar) progressBar.style.width = `${percent}%`;
                if (progressText) progressText.textContent = `Processing... ${Math.round(percent)}%`;
                if (etaText) etaText.textContent = `Estimated Time: ~${data.eta || '00:00:00'}`;
            }
        });

        try {
            const result = await window.electronAPI.executeFFmpeg(args);
            clearTimeout(watchDogTimeout);

            if (result && result.cancelled) {
                this.showToast('Process was cancelled by user.', 'info');
                if (progressText) progressText.textContent = 'Cancelled.';
                if (etaText) etaText.textContent = 'Cancelled';
            } else if (result && result.success) {
                this.showToast(`Process '${action}' completed successfully!`, 'success');
                if (progressBar) progressBar.style.width = '100%';
                if (progressText) progressText.textContent = 'Complete! 100%';
                if (etaText) etaText.textContent = 'Finished';
            } else {
                const errorMsg = result && result.error ? result.error : 'Unknown error';
                this.showToast(`Process failed: ${errorMsg}`, 'error');
                if (progressText) progressText.textContent = 'Error occurred.';
                if (etaText) etaText.textContent = 'Failed';
            }
        } catch (error) {
            clearTimeout(watchDogTimeout);
            if (error && error.cancelled === true) {
                this.showToast('Process was cancelled by user.', 'info');
                if (progressText) progressText.textContent = 'Cancelled.';
                if (etaText) etaText.textContent = 'Cancelled';
            } else {
                console.error(error);
                const shortError = error.error ? error.error.split('\n').slice(-5).join(' ') : 'Unknown FFmpeg Error';
                this.showToast(`Process failed: ${shortError}`, 'error');
                if (progressText) progressText.textContent = 'Error occurred.';
                if (etaText) etaText.textContent = 'Failed';
            }
        } finally {
            this.isProcessing = false;
            if (executeBtn) {
                executeBtn.style.opacity = '1';
                executeBtn.style.pointerEvents = 'auto';
                executeBtn.textContent = originalText;
            }
        }
    }

    setupToastContainer() {
        if (!document.getElementById('toast-container')) {
            const container = document.createElement('div');
            container.id = 'toast-container';
            container.style.cssText = `
                position: fixed;
                bottom: 30px;
                left: 30px;
                z-index: 9999;
                display: flex;
                flex-direction: column;
                gap: 15px;
            `;
            document.body.appendChild(container);
        }
    }

    showToast(message, type = 'success') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        const isError = type === 'error';
        const colorMain = isError ? '#ff4b4b' : '#00f0ff';
        const colorShadow = isError ? 'rgba(255, 75, 75, 0.3)' : 'rgba(0, 240, 255, 0.3)';
        const iconSVG = isError 
            ? `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${colorMain}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`
            : `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${colorMain}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;

        toast.style.cssText = `
            background: rgba(15, 15, 25, 0.85);
            backdrop-filter: blur(16px);
            -webkit-backdrop-filter: blur(16px);
            border: 1px solid rgba(255, 255, 255, 0.1);
            border-left: 4px solid ${colorMain};
            border-radius: 12px;
            padding: 16px 20px;
            display: flex;
            align-items: center;
            gap: 15px;
            box-shadow: 0 10px 40px ${colorShadow};
            transform: translateX(-120%);
            transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
            max-width: 400px;
        `;

        toast.innerHTML = `
            <div style="display: flex; align-items: center; justify-content: center; width: 30px; height: 30px;">
                ${iconSVG}
            </div>
            <div style="flex: 1;">
                <h4 style="margin: 0 0 4px 0; color: #fff; font-family: 'Outfit', sans-serif; font-size: 1rem;">${isError ? 'Process Failed' : 'Success'}</h4>
                <p style="margin: 0; color: rgba(255, 255, 255, 0.7); font-size: 0.85rem; line-height: 1.4; word-wrap: break-word;">${message}</p>
            </div>
            <button class="toast-close-btn" style="background: none; border: none; color: rgba(255,255,255,0.5); cursor: pointer; padding: 5px; border-radius: 50%; transition: 0.3s;">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
        `;

        container.appendChild(toast);

        let autoHideTimer = setTimeout(() => {
            if (toast && toast.parentNode) {
                toast.style.transform = 'translateX(-120%)';
                setTimeout(() => {
                    if (toast.parentNode) toast.remove();
                }, 400);
            }
        }, 4000);

        const closeBtn = toast.querySelector('.toast-close-btn');
        closeBtn.addEventListener('mouseenter', () => closeBtn.style.color = '#fff');
        closeBtn.addEventListener('mouseleave', () => closeBtn.style.color = 'rgba(255,255,255,0.5)');
        
        closeBtn.addEventListener('click', () => {
            clearTimeout(autoHideTimer);
            toast.style.transform = 'translateX(-120%)';
            setTimeout(() => {
                if (toast.parentNode) toast.remove();
            }, 400);
        });

        setTimeout(() => toast.style.transform = 'translateX(0)', 50);
    }
}

window.audioServiceInstance = new AudioService();