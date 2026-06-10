class VideoService {
    constructor() {
        this.isProcessing = false;
        this.setupToastContainer();
    }

    init() {
        this.bindFilePickers();
        this.bindExecuteButtons();
    }

    bindFilePickers() {
        document.querySelectorAll('.browse-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                const inputWrapper = e.target.closest('.glass-input-wrapper');
                const inputField = inputWrapper.querySelector('.glass-input');
                
                const filePath = await window.electronAPI.selectFile({
                    filters: [{ name: 'Media Files', extensions: ['mp4', 'mkv', 'avi', 'webm', 'mp3', 'wav', 'png', 'jpg'] }]
                });
                if (filePath) inputField.value = filePath;
            });
        });

        document.querySelectorAll('.save-as-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                const inputWrapper = e.target.closest('.glass-input-wrapper');
                const inputField = inputWrapper.querySelector('.glass-input');
                
                const filePath = await window.electronAPI.saveFile({
                    filters: [{ name: 'All Files', extensions: ['*'] }]
                });
                if (filePath) inputField.value = filePath;
            });
        });
    }

    bindExecuteButtons() {
        document.querySelectorAll('.action-button[data-execute]').forEach(btn => {
            btn.addEventListener('click', (e) => this.handleProcess(e.target));
        });
    }

async handleProcess(btn) {
        if (this.isProcessing) {
            this.showToast('Another process is running. Please wait.', 'error');
            return;
        }

        const action = btn.getAttribute('data-execute');
        const form = document.getElementById(`form-${action}`);
        
        const inputField = form.querySelector(`[id*="-input"]`, `[id$="-path"]`) || form.querySelector('input[type="text"]');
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

        if (action !== 'analyze') {
            const outputPathField = form.querySelector(`[id*="-output"]`) || form.querySelectorAll('input[type="text"]')[1];
            if (outputPathField && outputPathField.value) {
                const fileExists = await window.electronAPI.checkFileExists(outputPathField.value.trim());
                if (fileExists) {
                    this.showToast('Error executing process. probably a file with the same name exists in the current path.', 'error');
                    return;
                }
            }
        }

        this.isProcessing = true;
        btn.style.opacity = '0.5';
        btn.style.pointerEvents = 'none';
        btn.textContent = 'Processing...';

        const statusContainer = form.querySelector('.process-status-container');
        const progressBar = statusContainer.querySelector('.glass-progress-bar-fill');
        const progressText = statusContainer.querySelector('.process-percent');
        const etaText = statusContainer.querySelector('.estimated-time-counter');
        
        statusContainer.style.display = 'block';
        progressBar.style.width = '0%';
        progressText.textContent = 'Starting processing... 0%';
        etaText.textContent = 'Calculating ETA...';

        let progressReceived = false;
        const watchDogTimeout = setTimeout(() => {
            if (!progressReceived && this.isProcessing) {
                this.isProcessing = false;
                btn.style.opacity = '1';
                btn.style.pointerEvents = 'auto';
                btn.textContent = btn.getAttribute('data-original-text') || 'Execute Process';
                this.showToast('Error executing process. probably a file with the same name exists in the current path.', 'error');
            }
        }, 10000);

        window.electronAPI.onFFmpegProgress((data) => {
            progressReceived = true;
            progressBar.style.width = `${data.percent}%`;
            progressText.textContent = `Processing... ${data.percent}%`;
            etaText.textContent = `Estimated Time: ~${data.eta}`;
        });

        try {
            const result = await window.electronAPI.executeFFmpeg(commandArgs);
            clearTimeout(watchDogTimeout);
            
            if (action === 'analyze') {
                this.showToast('File analysis completed successfully!', 'success');
                progressBar.style.width = '100%';
                progressText.textContent = 'Analysis Complete!';
                etaText.textContent = 'Finished';
                
                const metaDisplay = form.querySelector('.metadata-display') || form.querySelector('.analysis-result');
                if (metaDisplay) {
                    metaDisplay.textContent = result || 'No meta information extracted.';
                    metaDisplay.style.display = 'block';
                }
            } else {
                this.showToast(`Process '${action}' completed successfully!`, 'success');
                progressBar.style.width = '100%';
                progressText.textContent = 'Complete! 100%';
                etaText.textContent = 'Finished';
            }
        } catch (error) {
            clearTimeout(watchDogTimeout);
            console.error(error);
            const shortError = error.error ? error.error.split('\n').slice(-5).join(' ') : 'Unknown FFmpeg Error';
            this.showToast(`Process failed: ${shortError}`, 'error');
        } finally {
            clearTimeout(watchDogTimeout);
            this.isProcessing = false;
            btn.style.opacity = '1';
            btn.style.pointerEvents = 'auto';
            btn.textContent = btn.getAttribute('data-original-text') || 'Execute Process';
            if(!btn.getAttribute('data-original-text')) btn.setAttribute('data-original-text', btn.textContent);
        }
    }


    buildCommandArgs(action, form) {
        const input = form.querySelector(`[id*="-input"]`, `[id$="-path"]`)?.value || form.querySelector(`input[type="text"]`)?.value;
        let output = form.querySelector(`[id*="-output"]`)?.value;

        if (!input || input.trim() === "") {
            this.showToast('Input cannot be empty. Please select the input file first.', 'error');
            return null;
        }

        const lastSlash = input.lastIndexOf('\\') !== -1 ? input.lastIndexOf('\\') : input.lastIndexOf('/');
        const inputFolder = input.substring(0, lastSlash + 1);
        const baseFileNameWithExt = input.substring(lastSlash + 1);
        const dotIdxInput = baseFileNameWithExt.lastIndexOf('.');
        const inputPureName = dotIdxInput !== -1 ? baseFileNameWithExt.substring(0, dotIdxInput) : baseFileNameWithExt;
        const inputExt = dotIdxInput !== -1 ? baseFileNameWithExt.substring(dotIdxInput + 1) : 'mp4';

        let targetExt = inputExt;
        if (action === 'convert') {
            targetExt = form.querySelector('#convert-format')?.value || 'mp4';
        } else if (action === 'extract-audio') {
            targetExt = form.querySelector('#audio-format')?.value || 'mp3';
        } else if (action === 'gif') {
            targetExt = 'gif';
        } else if (action === 'screenshot') {
            targetExt = form.querySelector('#screenshot-format')?.value || 'png';
        }

        if (action !== 'analyze') {
            if (!output || output.trim() === "") {
                output = `${inputFolder}${inputPureName}_${action}.${targetExt}`;
            } else {
                const dotIndex = output.lastIndexOf('.');
                if (dotIndex !== -1) {
                    output = output.substring(0, dotIndex) + '.' + targetExt;
                } else {
                    output = output + '.' + targetExt;
                }
            }
            const outputPathField = form.querySelector(`[id*="-output"]`) || form.querySelectorAll('input[type="text"]')[1];
            if (outputPathField) {
                outputPathField.value = output;
            }
        }

        switch (action) {
            case 'convert':
                const vQuality = form.querySelector('#convert-quality').value;
                let videoCodec = targetExt === 'webm' ? 'libvpx-vp9' : 'libx264';
                let audioCodec = targetExt === 'webm' ? 'libvorbis' : 'aac';
                return ['-i', input, '-c:v', videoCodec, '-crf', vQuality, '-c:a', audioCodec, output];
            
            case 'cut':
                const start = form.querySelector('#cut-start').value || '00:00:00';
                const end = form.querySelector('#cut-end').value;
                let cutArgs = ['-ss', start];
                if (end) cutArgs.push('-to', end);
                cutArgs.push('-i', input, '-c', 'copy', output);
                return cutArgs;

            case 'compress':
                return ['-i', input, '-vcodec', 'libx264', '-crf', '30', '-preset', 'faster', '-tune', 'film', output];

            case 'extract-audio':
                const aBitrate = form.querySelector('#audio-bitrate-preset')?.value || '192k';
                return ['-i', input, '-vn', '-c:a', targetExt === 'mp3' ? 'libmp3lame' : 'aac', '-b:a', aBitrate, output];
            
            case 'resize':
                const preset = form.querySelector('#resize-preset').value;
                return ['-i', input, '-vf', `scale=${preset}`, '-c:v', 'libx264', '-crf', '23', '-c:a', 'copy', output];

            case 'speed':
                const speed = parseFloat(form.querySelector('#speed-multiplier').value);
                const ptsMultiplier = (1 / speed).toFixed(4);
                return ['-i', input, '-filter_complex', `[0:v]setpts=${ptsMultiplier}*PTS[v];[0:a]atempo=${speed}[a]`, '-map', '[v]', '-map', '[a]', output];
            
            case 'fps':
                const fpsVal = form.querySelector('#fps-value').value;
                return ['-i', input, '-filter:v', `fps=${fpsVal}`, '-c:a', 'copy', output];

            case 'watermark':
                const wmPath = form.querySelector('#watermark-file-path').value;
                const wmPos = form.querySelector('#watermark-pos').value;
                let overlay = '10:10';
                if (wmPos === 'top-right') overlay = 'W-w-10:10';
                if (wmPos === 'bottom-left') overlay = '10:H-h-10';
                if (wmPos === 'bottom-right') overlay = 'W-w-10:H-h-10';
                return ['-i', input, '-i', wmPath, '-filter_complex', `overlay=${overlay}`, '-c:a', 'copy', output];

            case 'audio-convert':
                const acCodec = form.querySelector('#audio-codec').value;
                return ['-i', input, '-c:v', 'copy', '-c:a', acCodec, output];

            case 'mute':
                return ['-i', input, '-c', 'copy', '-an', output];

            case 'gif':
                const gWidth = form.querySelector('#gif-width').value;
                const gFps = form.querySelector('#gif-fps').value;
                return ['-i', input, '-vf', `fps=${gFps},scale=${gWidth}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`, '-loop', '0', output];

            case 'subtitle':
                const subPath = form.querySelector('#subtitle-file-path').value;
                const subEnc = form.querySelector('#sub-encoding').value;
                const escapedSub = subPath.replace(/\\/g, '/').replace(/:/g, '\\\\:');
                return ['-i', input, '-vf', `subtitles='${escapedSub}':charenc=${subEnc}`, '-c:a', 'copy', output];

            case 'crop':
                const cPreset = form.querySelector('#crop-preset').value;
                let cFilter = 'iw:iw/(16/9)';
                if (cPreset === '4:3') cFilter = 'iw:iw/(4/3)';
                if (cPreset === '1:1') cFilter = 'min(iw\\,ih):min(iw\\,ih)';
                if (cPreset === '9:16') cFilter = 'ih*(9/16):ih';
                return ['-i', input, '-vf', `crop=${cFilter}`, '-c:a', 'copy', output];

            case 'rotate':
                const rAngle = form.querySelector('#rotate-angle').value;
                let rFilter = 'transpose=1';
                if (rAngle === '180') rFilter = 'transpose=2,transpose=2';
                if (rAngle === '270') rFilter = 'transpose=2';
                if (rAngle === 'hflip') rFilter = 'hflip';
                if (rAngle === 'vflip') rFilter = 'vflip';
                return ['-i', input, '-vf', rFilter, '-c:a', 'copy', output];

            case 'add-audio':
                const mixAudio = form.querySelector('#mix-audio-path').value;
                const mixMode = form.querySelector('#audio-mix-mode').value;
                if (mixMode === 'replace') {
                    return ['-i', input, '-i', mixAudio, '-c:v', 'copy', '-c:a', 'aac', '-map', '0:v:0', '-map', '1:a:0', '-shortest', output];
                } else {
                    return ['-i', input, '-i', mixAudio, '-filter_complex', '[0:a][1:a]amix=inputs=2:duration=first[a]', '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', output];
                }

            case 'screenshot':
                const sTime = form.querySelector('#screenshot-time').value || '00:00:05';
                return ['-ss', sTime, '-i', input, '-vframes', '1', '-q:v', '2', output];

            case 'normalize':
                const nLevel = form.querySelector('#normalize-level').value;
                let iLevel = '-16';
                if (nLevel === 'low') iLevel = '-24';
                if (nLevel === 'high') iLevel = '-8';
                return ['-i', input, '-filter:a', `loudnorm=I=${iLevel}:TP=-1.5:LRA=11`, '-c:v', 'copy', output];

            case 'analyze':
                return ['-i', input, '-f', 'null', '-'];

            default:
                this.showToast(`Command logic for ${action} is not yet configured.`, 'error');
                return null;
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

        const closeBtn = toast.querySelector('.toast-close-btn');
        closeBtn.addEventListener('mouseenter', () => closeBtn.style.color = '#fff');
        closeBtn.addEventListener('mouseleave', () => closeBtn.style.color = 'rgba(255,255,255,0.5)');
        
        closeBtn.addEventListener('click', () => {
            toast.style.transform = 'translateX(-120%)';
            setTimeout(() => toast.remove(), 400);
        });

        setTimeout(() => toast.style.transform = 'translateX(0)', 50);
    }
}

window.videoServiceInstance = new VideoService();