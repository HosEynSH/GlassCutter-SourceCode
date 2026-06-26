class VideoService {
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
                
                if (filePath) {
                    inputField.value = filePath;
                    const currentForm = btn.closest('.tool-action-form');
                    if (currentForm) {
                        const saveBtn = currentForm.querySelector('.save-as-btn');
                        const outputField = currentForm.querySelector('.glass-input[id$="-output"]') || currentForm.querySelectorAll('.glass-input')[1];
                        if (outputField && saveBtn) {
                            const suffix = saveBtn.getAttribute('data-suffix') || '_processed';
                            const ext = saveBtn.getAttribute('data-ext') || 'mp4';
                            const lastDot = filePath.lastIndexOf('.');
                            let baseName = filePath;
                            if (lastDot !== -1) {
                                baseName = filePath.substring(0, lastDot);
                            }
                            outputField.value = `${baseName}${suffix}.${ext}`;
                        }
                        this.updateEstimatedSize(currentForm);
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
                const outputField = currentForm.querySelector('.glass-input[id$="-output"]') || currentForm.querySelectorAll('.glass-input')[1];
                if (!inputField || !outputField) return;

                const suffix = btn.getAttribute('data-suffix') || '_processed';
                const ext = btn.getAttribute('data-ext') || 'mp4';

                let defaultPath = '';
                if (inputField.value) {
                    const lastDot = inputField.value.lastIndexOf('.');
                    const baseName = lastDot !== -1 ? inputField.value.substring(0, lastDot) : inputField.value;
                    defaultPath = `${baseName}${suffix}.${ext}`;
                }

                const filePath = await window.electronAPI.saveFile({
                    defaultPath: defaultPath,
                    filters: [{ name: 'Media Files', extensions: [ext] }]
                });

                if (filePath) {
                    outputField.value = filePath;
                    this.updateEstimatedSize(currentForm);
                }
            });
        });

        document.querySelectorAll('#compress-tier').forEach(select => {
            select.addEventListener('change', (e) => {
                const form = e.target.closest('.tool-action-form');
                if (form) {
                    this.updateEstimatedSize(form);
                }
            });
        });
    }

    bindExecuteButtons() {
        document.querySelectorAll('.action-button[data-execute]').forEach(btn => {
            btn.addEventListener('click', (e) => this.handleProcess(e.target));
        });
        const analyzeBtn = document.getElementById('analyze-execute');
        if (analyzeBtn) {
            analyzeBtn.removeEventListener('click', this.handleAnalyze);
            analyzeBtn.addEventListener('click', (e) => this.handleAnalyze(e.target));
        }
    }

    formatMetadata(data) {
        const videoStream = data.streams.find(s => s.codec_type === 'video');
        const audioStream = data.streams.find(s => s.codec_type === 'audio');
        const format = data.format;

        const formatSize = (sizeInBytes) => {
            if (!sizeInBytes) return 'N/A';
            const mb = sizeInBytes / (1024 * 1024);
            return mb.toFixed(2) + ' MB';
        };

        const formatBitrate = (bitrate) => {
            if (!bitrate) return 'N/A';
            const mbps = bitrate / 1000000;
            if (mbps >= 1) return mbps.toFixed(2) + ' Mbps';
            return (bitrate / 1000).toFixed(0) + ' kbps';
        };

        let html = `<div style="font-family: 'Outfit', sans-serif; color: #e0e0e0; font-size: 0.85rem; line-height: .75;">
            <h4 style="color: #00f0ff; margin: 0 0 12px 0;">File Information</h4>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px;">
            <span style="color: #aaa;">Filename:</span><span>${format.filename || 'N/A'}</span>
            <span style="color: #aaa;">Container:</span><span>${format.format_name || 'N/A'}</span>
            <span style="color: #aaa;">File Size:</span><span>${formatSize(format.size)}</span>
            <span style="color: #aaa;">Total Bitrate:</span><span>${formatBitrate(format.bit_rate)}</span>
            <span style="color: #aaa;">Duration:</span><span>${format.duration ? parseFloat(format.duration).toFixed(2) + ' sec' : 'N/A'}</span>
        </div>`;

        if (videoStream) {
            html += `<h4 style="color: #00f0ff; margin: 16px 0 8px 0;">Video Stream</h4>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px;">
                    <span style="color: #aaa;">Codec:</span><span>${videoStream.codec_name || 'N/A'} (${videoStream.profile || ''})</span>
                    <span style="color: #aaa;">Resolution:</span><span>${videoStream.width || '?'} x ${videoStream.height || '?'}</span>
                    <span style="color: #aaa;">Frame Rate:</span><span>${videoStream.r_frame_rate || 'N/A'} fps</span>
                    <span style="color: #aaa;">Bitrate:</span><span>${formatBitrate(videoStream.bit_rate)}</span>
                    <span style="color: #aaa;">Pixel Format:</span><span>${videoStream.pix_fmt || 'N/A'}</span>
                    <span style="color: #aaa;">Level:</span><span>${videoStream.level || 'N/A'}</span>
                    <span style="color: #aaa;">Total Frames:</span><span>${videoStream.nb_frames || 'N/A'}</span>
                    <span style="color: #aaa;">Duration:</span><span>${videoStream.duration ? parseFloat(videoStream.duration).toFixed(2) + ' sec' : 'N/A'}</span>
                </div>`;
        }

        if (audioStream) {
            html += `<h4 style="color: #00f0ff; margin: 12px 0 8px 0;">Audio Stream</h4>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px;">
                    <span style="color: #aaa;">Codec:</span><span>${audioStream.codec_name || 'N/A'}</span>
                    <span style="color: #aaa;">Sample Rate:</span><span>${audioStream.sample_rate ? (audioStream.sample_rate / 1000) + ' kHz' : 'N/A'}</span>
                    <span style="color: #aaa;">Channels:</span><span>${audioStream.channels || 'N/A'} (${audioStream.channel_layout || ''})</span>
                    <span style="color: #aaa;">Bitrate:</span><span>${formatBitrate(audioStream.bit_rate)}</span>
                    <span style="color: #aaa;">Duration:</span><span>${audioStream.duration ? parseFloat(audioStream.duration).toFixed(2) + ' sec' : 'N/A'}</span>
                </div>`;
        }

        if (!videoStream && !audioStream) {
            html += `<p style="color: #ffaa00; margin: 8px 0 0 0;">No recognized video/audio streams found.</p>`;
        }

        html += `</div>`;
        return html;
    }

    async handleProcess(btn) {
        if (this.isProcessing) {
            this.showToast('Another process is running. Please wait.', 'error');
            return;
        }

        const action = btn.getAttribute('data-execute');
        const form = document.getElementById(`form-${action}`);
        const inputField = form.querySelector(`[id*="-input"], [id$="-path"]`) || form.querySelector('input[type="text"]');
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

        const outputPathField = form.querySelector(`[id*="-output"]`) || form.querySelectorAll('input[type="text"]')[1];
        if (outputPathField && outputPathField.value) {
            const fileExists = await window.electronAPI.checkFileExists(outputPathField.value.trim());
            if (fileExists) {
                this.showToast('output file already exists. Choose a different path.', 'error');
                return;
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
                this.showToast('Process timed out. Check if FFmpeg is working.', 'error');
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
            this.showToast(`Process '${action}' completed successfully!`, 'success');
            progressBar.style.width = '100%';
            progressText.textContent = 'Complete! 100%';
            etaText.textContent = 'Finished';
        } catch (error) {
            clearTimeout(watchDogTimeout);
            if (error && error.cancelled === true) {
                this.showToast('Process was cancelled by user.', 'info');
            } else {
                console.error(error);
                const shortError = error.error ? error.error.split('\n').slice(-5).join(' ') : 'Unknown FFmpeg Error';
                this.showToast(`Process failed: ${shortError}`, 'error');
            }
        } finally {
            this.isProcessing = false;
            btn.style.opacity = '1';
            btn.style.pointerEvents = 'auto';
            btn.textContent = btn.getAttribute('data-original-text') || 'Execute Process';
            if (!btn.getAttribute('data-original-text')) btn.setAttribute('data-original-text', btn.textContent);
        }
    }

    async handleAnalyze(btn) {
        if (this.isProcessing) {
            this.showToast('Another process is running. Please wait.', 'error');
            return;
        }

        const form = document.getElementById('form-analyze');
        const inputField = document.getElementById('analyze-input-path');
        const filePath = inputField?.value;

        if (!filePath || filePath.trim() === "") {
            this.showToast('Please select a media file first.', 'error');
            return;
        }

        this.isProcessing = true;
        const originalText = btn.textContent;
        btn.style.opacity = '0.5';
        btn.style.pointerEvents = 'none';
        btn.textContent = 'Analyzing...';

        const statusContainer = form.querySelector('.process-status-container');
        let progressBar = null, progressText = null, etaText = null;
        if (statusContainer) {
            progressBar = statusContainer.querySelector('.glass-progress-bar-fill');
            progressText = statusContainer.querySelector('.process-percent');
            etaText = statusContainer.querySelector('.estimated-time-counter');
            statusContainer.style.display = 'block';
            if (progressBar) progressBar.style.width = '0%';
            if (progressText) progressText.textContent = 'Analyzing file...';
            if (etaText) etaText.textContent = 'Please wait';
        }

        try {
            const result = await window.electronAPI.executeFFprobe(filePath);
            if (result.success && result.data) {
                const metadata = JSON.parse(result.data);
                const formattedInfo = this.formatMetadata(metadata);
                const resultBox = document.getElementById('analyze-info');
                if (resultBox) {
                    resultBox.innerHTML = formattedInfo;
                    resultBox.style.display = 'block';
                } else {
                    console.error('analyze-info element not found');
                    this.showToast('Could not display results: missing container.', 'error');
                }
                this.showToast('Analysis completed successfully!', 'success');
                if (progressBar) progressBar.style.width = '100%';
                if (progressText) progressText.textContent = 'Analysis Complete!';
                if (etaText) etaText.textContent = 'Finished';
            } else {
                throw new Error('Invalid response from ffprobe: ' + (result.error || 'No data'));
            }
        } catch (error) {
            console.error('Analysis error:', error);
            this.showToast(`Analysis failed: ${error.message || 'Unknown error'}`, 'error');
            const resultBox = document.getElementById('analyze-info');
            if (resultBox) {
                resultBox.innerHTML = '<p style="color: #ff8888;">Failed to analyze file. Check console or ensure FFprobe is available.</p>';
                resultBox.style.display = 'block';
            }
        } finally {
            this.isProcessing = false;
            btn.style.opacity = '1';
            btn.style.pointerEvents = 'auto';
            btn.textContent = originalText;
            if (statusContainer) {
                setTimeout(() => {
                    statusContainer.style.display = 'none';
                }, 2000);
            }
        }
    }

    async updateEstimatedSize(form) {
        const inputField = form.querySelector('#compress-input-path');
        const tierSelect = form.querySelector('#compress-tier');
        const displayElement = document.getElementById('estimated-size-display');
        
        if (!inputField || !inputField.value || !displayElement || !tierSelect) {
            if (displayElement) displayElement.textContent = 'Select a file and compression level';
            return;
        }

        try {
            const filePath = inputField.value.trim();
            const fileSize = await window.electronAPI.getFileSize(filePath);
            
            if (!fileSize) {
                displayElement.textContent = 'Could not read file size';
                return;
            }

            const mode = tierSelect.value;
            let reductionPercent = 0;
            
            switch (mode) {
                case 'suggestion':
                    reductionPercent = 70;
                    break;
                case 'discord':
                case 'whatsapp':
                    reductionPercent = 75;
                    break;
                case 'half':
                    reductionPercent = 80;
                    break;
                default:
                    reductionPercent = 70;
            }

            const estimatedSize = fileSize * (1 - reductionPercent / 100);
            const formattedSize = this.formatFileSize(estimatedSize);
            const originalFormatted = this.formatFileSize(fileSize);
            
            displayElement.textContent = `~${formattedSize} (original: ${originalFormatted})`;
            displayElement.style.color = '#00f0ff';
        } catch (error) {
            console.error('Error estimating size:', error);
            displayElement.textContent = 'Error estimating size';
            displayElement.style.color = '#ff4b4b';
        }
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    buildCommandArgs(action, form) {
        const input = form.querySelector(`[id*="-input"], [id$="-path"]`)?.value || form.querySelector(`input[type="text"]`)?.value;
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
        const saveBtn = form.querySelector('.save-as-btn');
        const suffix = saveBtn?.getAttribute('data-suffix') || `_${action}`;
        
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
            output = `${inputFolder}${inputPureName}${suffix}.${targetExt}`;
            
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
            case 'compress': {
                const modeCompress = form.querySelector('#compress-tier').value;
                let args = ['-i', input];
                if (modeCompress === "half") {
                    args.push('-vf', 'scale=256:144', '-c:v', 'libx264', '-crf', '28', '-preset', 'fast', '-c:a', 'aac', '-b:a', '64k');
                } else if (modeCompress === "whatsapp") {
                    args.push('-vf', 'scale=854:480', '-c:v', 'libx264', '-crf', '28', '-preset', 'fast', '-c:a', 'aac', '-b:a', '64k');
                } else {
                    args.push('-vf', 'scale=1280:720', '-c:v', 'libx264', '-crf', '28', '-preset', 'fast', '-c:a', 'aac', '-b:a', '64k');
                }
                args.push('-y', output);
                this.updateEstimatedSize(form);
                return args;
            }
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
            case 'volume':
                const volumeFactor = parseFloat(form.querySelector('#volume-factor').value) || 1.0;
                return ['-i', input, '-af', `volume=${volumeFactor}`, '-c:v', 'copy', output];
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

window.videoServiceInstance = new VideoService();