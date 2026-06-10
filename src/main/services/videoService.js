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
        
        const inputs = form.querySelectorAll('input[required]');
        for (let input of inputs) {
            if (!input.value) {
                this.showToast('Please select all required files.', 'error');
                return;
            }
        }

        const commandArgs = this.buildCommandArgs(action, form);
        if (!commandArgs) return;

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

        window.electronAPI.onFFmpegProgress((data) => {
            progressBar.style.width = `${data.percent}%`;
            progressText.textContent = `Processing... ${data.percent}%`;
            etaText.textContent = `Estimated Time: ~${data.eta}`;
        });

        try {
            await window.electronAPI.executeFFmpeg(commandArgs);
            this.showToast(`Process '${action}' completed successfully!`, 'success');
            
            progressBar.style.width = '100%';
            progressText.textContent = 'Complete! 100%';
            etaText.textContent = 'Finished';
        } catch (error) {
            console.error(error);
            const shortError = error.error ? error.error.split('\n').slice(-5).join(' ') : 'Unknown FFmpeg Error';
            this.showToast(`Process failed: ${shortError}`, 'error');
        } finally {

            this.isProcessing = false;
            btn.style.opacity = '1';
            btn.style.pointerEvents = 'auto';
            btn.textContent = btn.getAttribute('data-original-text') || 'Execute Process';
            if(!btn.getAttribute('data-original-text')) btn.setAttribute('data-original-text', btn.textContent);
        }
    }

    buildCommandArgs(action, form) {
        const input = form.querySelector(`[id$="-input-path"], [id$="-video-input"]`)?.value;
        const output = form.querySelector(`[id$="-output-path"]`)?.value;

        switch (action) {
            case 'convert':
                const vQuality = form.querySelector('#convert-quality').value;
                return ['-i', input, '-c:v', 'libx264', '-crf', vQuality, '-c:a', 'aac', output];
            
            case 'cut':
                const start = form.querySelector('#cut-start').value || '00:00:00';
                const end = form.querySelector('#cut-end').value;
                let args = ['-ss', start];
                if (end) args.push('-to', end);
                args.push('-i', input, '-c', 'copy', output);
                return args;

            case 'compress':
                return ['-i', input, '-vcodec', 'libx264', '-crf', '32', '-preset', 'faster', '-tune', 'film', output];

            case 'extract-audio':
                const aFormat = form.querySelector('#audio-format').value;
                const aBitrate = form.querySelector('#audio-bitrate-preset').value;
                return ['-i', input, '-vn', '-c:a', aFormat === 'mp3' ? 'libmp3lame' : 'aac', '-b:a', aBitrate, output];
            
            case 'resize':
                const preset = form.querySelector('#resize-preset').value;
                return ['-i', input, '-vf', `scale=${preset}`, '-c:v', 'libx264', '-crf', '23', '-c:a', 'copy', output];

            case 'speed':
                const speed = parseFloat(form.querySelector('#speed-multiplier').value);
                const ptsMultiplier = (1 / speed).toFixed(4);
                return ['-i', input, '-filter_complex', `[0:v]setpts=${ptsMultiplier}*PTS[v];[0:a]atempo=${speed}[a]`, '-map', '[v]', '-map', '[a]', output];

            // برای اضافه کردن بقیه ابزارها به همین الگو ادامه بده...
            
            default:
                this.showToast(`Command logic for ${action} is not yet configured.`, 'error');
                return null;
        }
    }

    // --- سیستم نوتیفیکیشن اختصاصی شیشه‌ای ---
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

        // افکت هاور دکمه کلوز
        const closeBtn = toast.querySelector('.toast-close-btn');
        closeBtn.addEventListener('mouseenter', () => closeBtn.style.color = '#fff');
        closeBtn.addEventListener('mouseleave', () => closeBtn.style.color = 'rgba(255,255,255,0.5)');
        
        // بستن با کلیک (فقط دستی بسته می‌شود همانطور که خواستی)
        closeBtn.addEventListener('click', () => {
            toast.style.transform = 'translateX(-120%)';
            setTimeout(() => toast.remove(), 400);
        });

        // انیمیشن ورود
        setTimeout(() => toast.style.transform = 'translateX(0)', 50);
    }
}

// تخصیص به ویندو برای دسترسی عمومی
window.videoServiceInstance = new VideoService();