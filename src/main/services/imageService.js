class ImageService {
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
            window.electronAPI.cancelSharp();
            this.showToast('Process cancelled by user.', 'info');
            this.isProcessing = false;
        }
    }

    init() {
        this.bindFilePickers();
        this.bindExecuteButtons();
        this.bindDashboardNavigation();
        window.imageServiceInstance = this;
    }

    bindDashboardNavigation() {
        document.querySelectorAll('.image-dashboard .tool-card').forEach(card => {
            card.removeEventListener('click', this.cardClickHandler);
            card.addEventListener('click', this.cardClickHandler);
        });
        document.querySelectorAll('.back-to-dashboard-btn').forEach(btn => {
            btn.removeEventListener('click', this.backClickHandler);
            btn.addEventListener('click', this.backClickHandler);
        });
    }

    cardClickHandler = (e) => {
        const card = e.currentTarget;
        const action = card.getAttribute('data-action');
        const dashboard = document.getElementById('image-dashboard');
        const actionContainer = document.getElementById('image-tools-action-container');
        const allForms = document.querySelectorAll('.tool-action-form');

        if (dashboard && actionContainer) {
            const targetForm = document.getElementById(`form-${action}`);
            if (targetForm) {
                dashboard.style.display = 'none';
                allForms.forEach(form => { form.style.display = 'none'; });
                actionContainer.style.setProperty('display', 'flex', 'important');
                targetForm.style.setProperty('display', 'block', 'important');
            }
        }
    }

    backClickHandler = (e) => {
        e.preventDefault();
        const dashboard = document.getElementById('image-dashboard');
        const actionContainer = document.getElementById('image-tools-action-container');
        const allForms = document.querySelectorAll('.tool-action-form');

        if (dashboard && actionContainer) {
            actionContainer.style.setProperty('display', 'none', 'important');
            allForms.forEach(form => { form.style.display = 'none'; });
            dashboard.style.setProperty('display', 'grid', 'important');
        }
    }

    bindFilePickers() {
        document.querySelectorAll('#image-tab-content .browse-btn').forEach(btn => {
            btn.replaceWith(btn.cloneNode(true));
        });

        document.querySelectorAll('#image-tab-content .browse-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                const inputWrapper = btn.closest('.glass-input-wrapper');
                if (!inputWrapper) return;
                const inputField = inputWrapper.querySelector('.glass-input');
                if (!inputField) return;

                try {
                    const filePath = await window.electronAPI.selectFile({
                        filters: [{ name: 'Image Files', extensions: ['png', 'jpg', 'jpeg', 'webp', 'avif', 'tiff'] }]
                    });
                    if (filePath) {
                        inputField.value = filePath;
                        const currentForm = btn.closest('.tool-action-form');
                        if (currentForm) {
                            this.updateOutputPath(currentForm);
                        }
                    }
                } catch (err) {
                    this.showToast('Error selecting file: ' + err.message, 'error');
                }
            });
        });

        document.querySelectorAll('#image-tab-content .save-as-btn').forEach(btn => {
            btn.replaceWith(btn.cloneNode(true));
        });

        document.querySelectorAll('#image-tab-content .save-as-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                const currentForm = btn.closest('.tool-action-form');
                if (!currentForm) return;

                const actionBtn = currentForm.querySelector('button[data-execute]');
                const action = actionBtn ? actionBtn.getAttribute('data-execute') : '';

                let inputField;
                const outputField = currentForm.querySelector('[id*="-output-path"]');
                if (!outputField) return;

                if (action === 'image-merge') {
                    inputField = currentForm.querySelector('#image-merge-input1');
                } else {
                    inputField = currentForm.querySelector('[id*="-input-path"]');
                }

                if (!inputField || !inputField.value) return;

                const formatSelect = currentForm.querySelector('select[id$="-format"]');
                let ext = formatSelect ? formatSelect.value : '';
                if (!ext && inputField.value) {
                    const lastDot = inputField.value.lastIndexOf('.');
                    ext = lastDot !== -1 ? inputField.value.substring(lastDot + 1) : 'png';
                }
                if (!ext) ext = 'png';

                const suffix = btn.getAttribute('data-suffix') || (action ? `_${action.replace('image-', '')}` : '_processed');

                const lastDot = inputField.value.lastIndexOf('.');
                const baseName = lastDot !== -1 ? inputField.value.substring(0, lastDot) : inputField.value;
                const defaultPath = `${baseName}${suffix}.${ext}`;

                try {
                    const filePath = await window.electronAPI.saveFile({
                        defaultPath: defaultPath,
                        filters: [{ name: 'Image Files', extensions: [ext] }]
                    });
                    if (filePath) {
                        outputField.value = filePath;
                    }
                } catch (err) {
                    this.showToast('Error saving file: ' + err.message, 'error');
                }
            });
        });

        document.querySelectorAll('#image-tab-content select[id$="-format"]').forEach(select => {
            select.replaceWith(select.cloneNode(true));
        });

        document.querySelectorAll('#image-tab-content select[id$="-format"]').forEach(select => {
            select.addEventListener('change', (e) => {
                const form = e.target.closest('.tool-action-form');
                if (form) {
                    this.updateOutputPath(form);
                }
            });
        });
    }

    updateOutputPath(form) {
        const outputField = form.querySelector('[id*="-output-path"]');
        if (!outputField) return;

        const actionBtn = form.querySelector('button[data-execute]');
        const action = actionBtn ? actionBtn.getAttribute('data-execute') : '';
        const suffix = action ? `_${action.replace('image-', '')}` : '_processed';

        if (action === 'image-merge') {
            const input1 = form.querySelector('#image-merge-input1');
            if (input1 && input1.value) {
                const lastDot = input1.value.lastIndexOf('.');
                const baseName = lastDot !== -1 ? input1.value.substring(0, lastDot) : input1.value;
                const formatSelect = form.querySelector('#image-merge-format');
                const ext = formatSelect ? formatSelect.value : 'png';
                outputField.value = `${baseName}${suffix}.${ext}`;
            }
            return;
        }

        const inputField = form.querySelector('[id*="-input-path"]');
        if (!inputField || !inputField.value) return;
        const input = inputField.value.trim();
        const lastSlash = input.lastIndexOf('\\') !== -1 ? input.lastIndexOf('\\') : input.lastIndexOf('/');
        const inputFolder = input.substring(0, lastSlash + 1);
        const baseFileNameWithExt = input.substring(lastSlash + 1);
        const dotIdxInput = baseFileNameWithExt.lastIndexOf('.');
        const inputPureName = dotIdxInput !== -1 ? baseFileNameWithExt.substring(0, dotIdxInput) : baseFileNameWithExt;
        const inputExt = dotIdxInput !== -1 ? baseFileNameWithExt.substring(dotIdxInput + 1) : 'png';

        let targetExt = inputExt;
        if (action === 'image-convert') {
            const formatSelect = form.querySelector('#image-convert-format');
            targetExt = formatSelect ? formatSelect.value : 'png';
        }

        outputField.value = `${inputFolder}${inputPureName}${suffix}.${targetExt}`;
    }

    bindExecuteButtons() {
        document.querySelectorAll('button[data-execute]').forEach(btn => {
            const action = btn.getAttribute('data-execute');
            if (!action.startsWith('image-')) return;

            btn.replaceWith(btn.cloneNode(true));
        });

        document.querySelectorAll('button[data-execute]').forEach(btn => {
            const action = btn.getAttribute('data-execute');
            if (!action.startsWith('image-')) return;

            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                if (this.isProcessing) {
                    this.showToast('Another process is running. Please wait.', 'error');
                    return;
                }

                const form = document.getElementById(`form-${action}`);
                if (!form) return;

                if (action === 'image-merge') {
                    const input1 = form.querySelector('#image-merge-input1');
                    const input2 = form.querySelector('#image-merge-input2');
                    if (!input1 || !input1.value || input1.value.trim() === '' || !input2 || !input2.value || input2.value.trim() === '') {
                        this.showToast('Please select both input files.', 'error');
                        return;
                    }
                } else {
                    const inputField = form.querySelector('[id*="-input-path"]');
                    if (!inputField || !inputField.value || inputField.value.trim() === '') {
                        this.showToast('Input cannot be empty. Please select the input file first.', 'error');
                        return;
                    }
                }

                const outputPathField = form.querySelector('[id*="-output-path"]');
                if (!outputPathField || !outputPathField.value || outputPathField.value.trim() === '') {
                    this.showToast('Please set output path.', 'error');
                    return;
                }

                const options = this.gatherFormOptions(action, form);
                if (!options) return;

                await this.executeImageProcess(action, options, form);
            });
        });
    }

    gatherFormOptions(action, form) {
        const output = form.querySelector('[id*="-output-path"]')?.value;

        const getVal = (id, fallback) => {
            const el = form.querySelector(id);
            return el ? el.value : fallback;
        };

        let options = { output };

        switch (action) {
            case 'image-convert':
                options.input = form.querySelector('[id*="-input-path"]')?.value;
                options.format = getVal('#image-convert-format', 'png');
                options.quality = parseInt(getVal('#image-convert-quality', '90'));
                break;
            case 'image-resize':
                options.input = form.querySelector('[id*="-input-path"]')?.value;
                options.width = parseInt(getVal('#image-resize-width', '')) || null;
                options.height = parseInt(getVal('#image-resize-height', '')) || null;
                options.fit = getVal('#image-resize-fit', 'cover');
                break;
            case 'image-compress':
                options.input = form.querySelector('[id*="-input-path"]')?.value;
                options.quality = parseInt(getVal('#image-compress-quality', '70'));
                break;
            case 'image-rotate':
                options.input = form.querySelector('[id*="-input-path"]')?.value;
                options.angle = parseInt(getVal('#image-rotate-angle', '90'));
                break;
            case 'image-flip':
                options.input = form.querySelector('[id*="-input-path"]')?.value;
                options.direction = getVal('#image-flip-direction', 'horizontal');
                break;
            case 'image-filters':
                options.input = form.querySelector('[id*="-input-path"]')?.value;
                options.brightness = parseFloat(getVal('#image-filters-brightness', '1'));
                options.saturation = parseFloat(getVal('#image-filters-saturation', '1'));
                break;
            case 'image-merge': {
                const input1 = form.querySelector('#image-merge-input1');
                const input2 = form.querySelector('#image-merge-input2');
                if (!input1 || !input1.value || input1.value.trim() === '' || !input2 || !input2.value || input2.value.trim() === '') {
                    this.showToast('Please select both input files.', 'error');
                    return null;
                }
                options.input = input1.value;
                options.blendImage = input2.value;
                break;
            }
            default:
                return null;
        }

        if (!options.input) {
            this.showToast('Input file is required.', 'error');
            return null;
        }

        return options;
    }

    async executeImageProcess(action, options, form) {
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

        const startTime = Date.now();
        let lastPercent = 0;

        const progressInterval = setInterval(() => {
            if (lastPercent < 95) {
                const increment = Math.random() * 4 + 2;
                lastPercent = Math.min(lastPercent + increment, 95);
                if (progressBar) progressBar.style.width = `${lastPercent}%`;
                if (progressText) progressText.textContent = `Processing... ${Math.round(lastPercent)}%`;

                const elapsed = (Date.now() - startTime) / 1000;
                if (lastPercent > 5 && elapsed > 0.5) {
                    const totalEstimated = (elapsed / lastPercent) * 100;
                    const remaining = totalEstimated - elapsed;
                    const mins = Math.floor(remaining / 60);
                    const secs = Math.floor(remaining % 60);
                    if (etaText) etaText.textContent = `Estimated Time: ~${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
                }
            }
        }, 75);

        try {
            const result = await window.electronAPI.executeSharp(action, options);
            clearInterval(progressInterval);

            if (result && result.cancelled) {
                this.showToast('Process was cancelled by user.', 'info');
                if (progressBar) progressBar.style.width = '0%';
                if (progressText) progressText.textContent = 'Cancelled.';
                if (etaText) etaText.textContent = 'Cancelled';
            } else if (result && result.success) {
                const actionName = action.replace('image-', '');
                this.showToast(`Process '${actionName}' completed successfully!`, 'success');
                if (progressBar) progressBar.style.width = '100%';
                if (progressText) progressText.textContent = 'Complete! 100%';
                if (etaText) etaText.textContent = 'Finished';
            } else {
                const errorMsg = result && result.error ? result.error : 'Unknown error';
                this.showToast(`Process failed: ${errorMsg}`, 'error');
                if (progressBar) progressBar.style.width = '0%';
                if (progressText) progressText.textContent = 'Error occurred.';
                if (etaText) etaText.textContent = 'Failed';
            }
        } catch (error) {
            clearInterval(progressInterval);
            if (progressBar) progressBar.style.width = '0%';
            if (progressText) progressText.textContent = 'Error occurred.';
            if (etaText) etaText.textContent = 'Failed';
            let errorMsg = error.message || 'Unknown error';
            if (error.error) errorMsg = error.error;
            this.showToast(`Process failed: ${errorMsg}`, 'error');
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

new ImageService();