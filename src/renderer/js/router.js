document.addEventListener('DOMContentLoaded', () => {
    const mainContent = document.getElementById('main-content');
    const tabItems = document.querySelectorAll('.tab-item');
    const startBtn = document.getElementById('start-btn');

    async function loadTab(tabName) {
        try {
            const response = await fetch(`./views/${tabName}.html`);
            if (!response.ok) throw new Error();
            
            const htmlContent = await response.text();
            mainContent.innerHTML = htmlContent;
            
            manageDynamicStyles(tabName);
            if (typeof updateCursorListeners === 'function') {
                updateCursorListeners();
            }
        } catch (error) {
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

    startBtn.addEventListener('click', () => {
        setTimeout(() => {
            loadTab('video');
        }, 850);
    });
});