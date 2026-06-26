document.addEventListener('DOMContentLoaded', () => {
    const mainContent = document.getElementById('main-content');
    const tabItems = document.querySelectorAll('.tab-item');
    const startBtn = document.getElementById('start-btn');

    let warningModal = null;
    let pendingTabChange = null;

    function createWarningModal() {
        if (warningModal) return warningModal;
        const modal = document.createElement('div');
        modal.id = 'processing-warning-modal';
        modal.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0,0,0,0.75);
            backdrop-filter: blur(16px);
            display: flex;
            justify-content: center;
            align-items: center;
            z-index: 1000000;
        `;
        const card = document.createElement('div');
        card.style.cssText = `
            background: rgba(15, 20, 35, 0.95);
            backdrop-filter: blur(24px);
            border: 1px solid rgba(255,255,255,0.15);
            border-radius: 32px;
            padding: 32px 36px;
            max-width: 420px;
            text-align: center;
            box-shadow: 0 25px 45px rgba(0,0,0,0.5);
        `;
        card.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" width="54" height="54" fill="currentColor" class="bi bi-exclamation-triangle" viewBox="0 0 16 16">
                <path d="M7.938 2.016A.13.13 0 0 1 8.002 2a.13.13 0 0 1 .063.016.15.15 0 0 1 .054.057l6.857 11.667c.036.06.035.124.002.183a.2.2 0 0 1-.054.06.1.1 0 0 1-.066.017H1.146a.1.1 0 0 1-.066-.017.2.2 0 0 1-.054-.06.18.18 0 0 1 .002-.183L7.884 2.073a.15.15 0 0 1 .054-.057m1.044-.45a1.13 1.13 0 0 0-1.96 0L.165 13.233c-.457.778.091 1.767.98 1.767h13.713c.889 0 1.438-.99.98-1.767z"/>
                <path d="M7.002 12a1 1 0 1 1 2 0 1 1 0 0 1-2 0M7.1 5.995a.905.905 0 1 1 1.8 0l-.35 3.507a.552.552 0 0 1-1.1 0z"/>
            </svg>
            <h3 style="font-family: Outfit, sans-serif; font-size: 1.6rem; margin: 16px 0 8px 0; background: linear-gradient(135deg, #fff, #a78bfa); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">Processing in Progress</h3>
            <p style="color: #aaa; margin-bottom: 28px;">A task is currently running. If you leave this tab, the process will be cancelled.</p>
            <div style="display: flex; gap: 16px; justify-content: center;">
                <button id="stay-btn" style="background: linear-gradient(135deg, #3f51b5, #673ab7); border: none; color: white; padding: 10px 28px; border-radius: 40px; font-weight: 600; cursor: pointer;">Stay</button>
                <button id="leave-btn" style="background: transparent; border: 1px solid rgba(255,255,255,0.3); color: white; padding: 10px 28px; border-radius: 40px; font-weight: 600; cursor: pointer;">Leave Anyway</button>
            </div>
        `;
        modal.appendChild(card);
        document.body.appendChild(modal);

        const stayBtn = card.querySelector('#stay-btn');
        const leaveBtn = card.querySelector('#leave-btn');

        stayBtn.addEventListener('click', () => {
            modal.style.display = 'none';
            pendingTabChange = null;
        });

        leaveBtn.addEventListener('click', () => {
            modal.style.display = 'none';
            if (window.videoServiceInstance && typeof window.videoServiceInstance.cancelProcess === 'function') {
                window.videoServiceInstance.cancelProcess();
            }
            if (window.audioServiceInstance && typeof window.audioServiceInstance.cancelProcess === 'function') {
                window.audioServiceInstance.cancelProcess();
            }
            if (window.imageServiceInstance && typeof window.imageServiceInstance.cancelProcess === 'function') {
                window.imageServiceInstance.cancelProcess();
            }
            if (pendingTabChange) {
                pendingTabChange();
                pendingTabChange = null;
            }
        });

        warningModal = modal;
        return modal;
    }

    async function loadTab(tabName) {
        try {
            const htmlContent = await window.electronAPI.readViewFile(tabName);
            mainContent.innerHTML = htmlContent;
            manageDynamicStyles(tabName);
            
            if (tabName === 'video') {
                setTimeout(() => initVideoTools(), 60);
            } else if (tabName === 'audio') {
                setTimeout(() => initAudioTools(), 60);
            } else if (tabName === 'image') {
                setTimeout(() => initImageTools(), 60);
            }

            if (typeof updateCursorListeners === 'function') {
                updateCursorListeners();
            }
        } catch (error) {
            console.error("Router error:", error);
            mainContent.innerHTML = `<div style="color: white; padding: 20px;">Error loading content: ${error.message}</div>`;
        }
    }

    function manageDynamicStyles(tabName) {
        const oldLink = document.getElementById('dynamic-page-style');
        if (oldLink) oldLink.remove();
        const link = document.createElement('link');
        link.id = 'dynamic-page-style';
        link.rel = 'stylesheet';
        link.href = `assets/css/${tabName}.css`;
        document.head.appendChild(link);
    }

    function initVideoTools() {
        const dashboard = document.getElementById('video-dashboard');
        const actionContainer = document.getElementById('tools-action-container');
        const allForms = document.querySelectorAll('.tool-action-form');

        if (!dashboard || !actionContainer) {
            console.error("Video dashboard or tools container not found");
            return;
        }

        const toolCards = document.querySelectorAll('.tool-card.box');
        toolCards.forEach(card => {
            card.addEventListener('click', () => {
                const actionType = card.getAttribute('data-action');
                const targetForm = document.getElementById(`form-${actionType}`);
                if (targetForm) {
                    dashboard.style.display = 'none';
                    allForms.forEach(form => { form.style.display = 'none'; });
                    actionContainer.style.setProperty('display', 'flex', 'important');
                    targetForm.style.setProperty('display', 'block', 'important');
                } else {
                    console.warn(`Form not found: form-${actionType}`);
                }
            });
        });

        const backBtns = document.querySelectorAll('.back-to-dashboard-btn');
        backBtns.forEach(backBtn => {
            backBtn.addEventListener('click', () => {
                actionContainer.style.setProperty('display', 'none', 'important');
                allForms.forEach(form => { form.style.display = 'none'; });
                dashboard.style.display = 'grid';
            });
        });

        if (window.videoServiceInstance) {
            window.videoServiceInstance.init();
        }
    }

    function initAudioTools() {
        const dashboard = document.getElementById('audio-dashboard');
        const actionContainer = document.getElementById('audio-tools-action-container');
        const allForms = document.querySelectorAll('.tool-action-form');

        if (!dashboard || !actionContainer) {
            console.error("Audio dashboard or tools container not found");
            return;
        }

        const audioCards = dashboard.querySelectorAll('.card');
        audioCards.forEach(card => {
            card.addEventListener('click', () => {
                const actionType = card.getAttribute('data-action');
                const targetForm = document.getElementById(`form-${actionType}`);
                if (targetForm) {
                    dashboard.style.display = 'none';
                    allForms.forEach(form => { form.style.display = 'none'; });
                    actionContainer.style.setProperty('display', 'flex', 'important');
                    targetForm.style.setProperty('display', 'block', 'important');
                } else {
                    console.warn(`Form not found: form-${actionType}`);
                }
            });
        });

        const backBtns = actionContainer.querySelectorAll('.back-to-dashboard-btn');
        backBtns.forEach(backBtn => {
            backBtn.addEventListener('click', () => {
                actionContainer.style.setProperty('display', 'none', 'important');
                allForms.forEach(form => { form.style.display = 'none'; });
                dashboard.style.display = 'grid';
            });
        });

        if (window.audioServiceInstance) {
            window.audioServiceInstance.init();
        }
    }

    function initImageTools() {
        const dashboard = document.getElementById('image-dashboard');
        const actionContainer = document.getElementById('image-tools-action-container');
        const allForms = document.querySelectorAll('.tool-action-form');

        if (!dashboard || !actionContainer) {
            console.error("Image dashboard or tools container not found");
            return;
        }

        const imageCards = dashboard.querySelectorAll('.tool-card');
        imageCards.forEach(card => {
            card.addEventListener('click', () => {
                const actionType = card.getAttribute('data-action');
                const targetForm = document.getElementById(`form-${actionType}`);
                if (targetForm) {
                    dashboard.style.display = 'none';
                    allForms.forEach(form => { form.style.display = 'none'; });
                    actionContainer.style.setProperty('display', 'flex', 'important');
                    targetForm.style.setProperty('display', 'block', 'important');
                } else {
                    console.warn(`Form not found: form-${actionType}`);
                }
            });
        });

        const backBtns = actionContainer.querySelectorAll('.back-to-dashboard-btn');
        backBtns.forEach(backBtn => {
            backBtn.addEventListener('click', () => {
                actionContainer.style.setProperty('display', 'none', 'important');
                allForms.forEach(form => { form.style.display = 'none'; });
                dashboard.style.setProperty('display', 'grid', 'important');
            });
        });

        if (window.imageServiceInstance) {
            window.imageServiceInstance.bindFilePickers();
            window.imageServiceInstance.bindExecuteButtons();
        }
    }

    let currentTab = 'video';

    tabItems.forEach(tab => {
        tab.addEventListener('click', async (e) => {
            const newTab = tab.getAttribute('data-tab');
            if (newTab === currentTab) return;

            const isVideoProcessing = window.videoServiceInstance && typeof window.videoServiceInstance.isProcessingNow === 'function' ? window.videoServiceInstance.isProcessingNow() : false;
            const isAudioProcessing = window.audioServiceInstance && typeof window.audioServiceInstance.isProcessingNow === 'function' ? window.audioServiceInstance.isProcessingNow() : false;
            const isImageProcessing = window.imageServiceInstance && typeof window.imageServiceInstance.isProcessingNow === 'function' ? window.imageServiceInstance.isProcessingNow() : false;

            if (isVideoProcessing || isAudioProcessing || isImageProcessing) {
                const modal = createWarningModal();
                modal.style.display = 'flex';
                pendingTabChange = () => {
                    currentTab = newTab;
                    tabItems.forEach(item => item.classList.remove('active'));
                    tab.classList.add('active');
                    loadTab(newTab);
                };
                return;
            }

            currentTab = newTab;
            tabItems.forEach(item => item.classList.remove('active'));
            tab.classList.add('active');
            await loadTab(newTab);
        });
    });

    if (startBtn) {
        startBtn.addEventListener('click', () => {
            setTimeout(() => {
                currentTab = 'video';
                loadTab('video');
            }, 850);
        });
    }
});