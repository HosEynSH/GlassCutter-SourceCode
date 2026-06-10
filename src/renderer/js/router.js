document.addEventListener('DOMContentLoaded', () => {
    const mainContent = document.getElementById('main-content');
    const tabItems = document.querySelectorAll('.tab-item');
    const startBtn = document.getElementById('start-btn');

    async function loadTab(tabName) {
        try {
            const htmlContent = await window.electronAPI.readViewFile(tabName);
            mainContent.innerHTML = htmlContent;
            
            manageDynamicStyles(tabName);
            
            if (tabName === 'video') {
                setTimeout(() => {
                    initVideoTools();
                }, 60);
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
            console.error("المان‌های داشبورد یا کانتینر ابزارها یافت نشدند!");
            return;
        }

        const toolCards = document.querySelectorAll('.tool-card.box');
        
        toolCards.forEach(card => {
            card.addEventListener('click', () => {
                const actionType = card.getAttribute('data-action');
                console.log(`Card clicked: ${actionType}`);
                
                const targetForm = document.getElementById(`form-${actionType}`);

                if (targetForm) {
                    console.log(` Form found: form-${actionType}`);
                    
                    dashboard.style.display = 'none'; 
                    
                    allForms.forEach(form => {
                        form.style.display = 'none';
                    }); 
                    
                    actionContainer.style.setProperty('display', 'flex', 'important'); 
                    
                    targetForm.style.setProperty('display', 'block', 'important'); 
                    
                    console.log(`Container and form displayed`);
                } else {
                    console.warn(`فرم مورد نظر یافت نشد: form-${actionType}`);
                }
            });
        });

        const backBtns = document.querySelectorAll('.back-to-dashboard-btn');
        console.log(`Found ${backBtns.length} back buttons`);
        
        backBtns.forEach(backBtn => {
            backBtn.addEventListener('click', () => {
                console.log(`Back button clicked`);
                actionContainer.style.setProperty('display', 'none', 'important');
                allForms.forEach(form => {
                    form.style.display = 'none';
                });
                dashboard.style.display = 'grid';
                console.log(`✅ Returned to dashboard`);
            });
        });

        if (window.videoServiceInstance) {
            window.videoServiceInstance.init();
        }
    }

    tabItems.forEach(tab => {
        tab.addEventListener('click', () => {
            const tabName = tab.getAttribute('data-tab');
            tabItems.forEach(item => item.classList.remove('active'));
            tab.classList.add('active');
            loadTab(tabName);
        });
    });

    if (startBtn) {
        startBtn.addEventListener('click', () => {
            setTimeout(() => {
                loadTab('video');
            }, 850);
        });
    }
});