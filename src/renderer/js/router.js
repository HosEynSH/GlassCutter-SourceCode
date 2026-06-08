document.addEventListener('DOMContentLoaded', () => {
    const mainContent = document.getElementById('main-content');
    const tabItems = document.querySelectorAll('.tab-item');
    const startBtn = document.getElementById('start-btn');

    async function loadTab(tabName) {
        try {
            const htmlContent = await window.electronAPI.readViewFile(tabName);
            mainContent.innerHTML = htmlContent;
            
            manageDynamicStyles(tabName);
            if (typeof updateCursorListeners === 'function') {
                updateCursorListeners();
            }
        } catch (error) {
            console.error("Router error:", error);
            mainContent.innerHTML = `<div>Error loading content</div>`;
        }
    }

    function manageDynamicStyles(tabName) {
        const oldLink = document.getElementById('dynamic-page-style');
        if (oldLink) oldLink.remove();

        const link = document.createElement('link');
        link.id = 'dynamic-page-style';
        link.rel = 'stylesheet';
        link.href = `assets/CSS/${tabName}.css`; 
        
        document.head.appendChild(link);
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