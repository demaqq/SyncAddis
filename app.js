let activeUser = null;
let applicationsChartInstance = null;
let serviceChartInstance = null;

// --- Page & Section Navigation ---

function showPage(pageId, moveFocus = true) {
    // Hide all pages
    document.querySelectorAll('.page').forEach(page => {
        page.classList.remove('active');
    });
    
    // Show the target page
    let targetPage = document.getElementById(pageId + '-page');
    if (!targetPage) {
        // Default to home if page not found
        targetPage = document.getElementById('home-page');
    }
    targetPage.classList.add('active');
    
    // Update header tabs
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
        btn.removeAttribute('aria-current');
    });
    let activeTab = null;
    if (pageId === 'home') {
        activeTab = document.querySelector('.tab-btn[data-page="home"]');
    } else if (pageId.startsWith('citizen') || pageId.startsWith('apply-')) {
        activeTab = document.querySelector('.tab-btn[data-page="citizen"]');
    }
    if (activeTab) {
        activeTab.classList.add('active');
        activeTab.setAttribute('aria-current', 'page');
    }
    
    // Scroll to top
    window.scrollTo(0, 0);

    // The button that was pressed may now be hidden (a footer link, a
    // form's submit), so give keyboard and screen reader users the new
    // page's heading instead of losing focus.
    if (moveFocus) {
        const heading = targetPage.querySelector('h1, h2');
        if (heading) {
            heading.setAttribute('tabindex', '-1');
            heading.focus({ preventScroll: true });
        }
    }
}

function showAdminSection(sectionId, scrollToSection = true) {
    // Hide all admin sections
    document.querySelectorAll('.admin-section').forEach(section => {
        section.classList.remove('active');
    });
    
    // Show the target section
    document.getElementById('admin-' + sectionId + '-section').classList.add('active');
    
    // Update active menu item
    document.querySelectorAll('.admin-menu-item').forEach(item => {
        item.classList.remove('active');
        item.removeAttribute('aria-current');
    });
    const menuItem = document.querySelector(`.admin-menu-item[data-section="${sectionId}"]`);
    menuItem.classList.add('active');
    menuItem.setAttribute('aria-current', 'page');

    // On narrow screens the menu sits above the content and fills the
    // screen, so bring the chosen section into view.
    if (scrollToSection && window.matchMedia('(max-width: 992px)').matches) {
        document.getElementById('admin-' + sectionId + '-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}

// --- Authentication ---

const CITIZEN_WELCOME = 'Welcome to SyncAddis Citizen Portal';

// The simulated sign-in waits a second. Remember it so a log out or a
// second sign-in in that second doesn't get overridden when it finishes.
let pendingLogin = null;

function cancelPendingLogin() {
    if (!pendingLogin) return;
    clearTimeout(pendingLogin.timer);
    pendingLogin.btn.classList.remove('loading');
    pendingLogin.btn.disabled = false;
    pendingLogin = null;
}

function login(userType) {
    cancelPendingLogin();
    const authBtn = (userType === 'admin') 
        ? document.querySelector('#admin-login-page .btn-login-submit') 
        : document.querySelector('#login-page .btn-login-submit');
    
    authBtn.classList.add('loading');
    authBtn.disabled = true;

    const timer = setTimeout(() => { // Simulate API call
        pendingLogin = null;
        authBtn.classList.remove('loading');
        authBtn.disabled = false;
        
        if (userType === 'admin') {
            activeUser = { type: 'admin', name: 'Addis Admin', avatar: 'AA', role: 'Demo Administrator' };
            updateHeader();
            showPage('admin-dashboard');
            showAdminSection('dashboard', false);
            initAdminCharts();
        } else {
            activeUser = { type: 'citizen', name: 'Citizen User', avatar: 'CU', role: 'Demo Citizen' };
            document.getElementById('citizenWelcome').innerText = `Welcome back, ${activeUser.name}!`;
            updateHeader();
            showPage('citizen');
        }
    }, 1000);
    pendingLogin = { timer, btn: authBtn };
}

function logout() {
    cancelPendingLogin();
    activeUser = null;
    document.getElementById('citizenWelcome').innerText = CITIZEN_WELCOME;
    showPage('home');
    updateHeader();
}

function updateHeader() {
    const authButtons = document.getElementById('authButtons');
    const userMenu = document.getElementById('userMenu');
    
    if (activeUser) {
        authButtons.style.display = 'none';
        userMenu.style.display = 'flex';
        document.getElementById('userName').innerText = activeUser.name;
        document.getElementById('userAvatar').innerText = activeUser.avatar;
        document.getElementById('userRole').innerText = activeUser.role;
    } else {
        authButtons.style.display = 'flex';
        userMenu.style.display = 'none';
    }
}

// --- Application & Modal Logic ---

function submitApplication(type) {
    const now = new Date();
    const appId = makeAppId(type, now.getFullYear(), existingAppIds());
    const serviceName = type === 'birth' ? 'Birth Certificate' : (type === 'marriage' ? 'Marriage Certificate' : 'Business Permit');
    // 'numeric' is the valid option; a literal year like '2025' throws a RangeError and stopped the modal from opening.
    const submitDate = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

    // Update modal content
    document.getElementById('generatedAppId').innerText = appId;
    document.getElementById('modalAppId').innerText = appId;
    document.getElementById('modalServiceType').innerText = serviceName;
    document.getElementById('modalSubmitDate').innerText = submitDate;

    addApplicationCard(serviceName, appId, submitDate);
    const form = document.getElementById('apply-' + type + '-page').querySelector('form');
    if (form) form.reset();

    // Show modal
    modalReturnFocus = document.activeElement;
    document.getElementById('notificationModal').style.display = 'flex';
    document.querySelector('#notificationModal .modal-close').focus();
}

// Same prefixes as the sample card (BC-2025-891). A random 3-digit number
// could repeat, so skip any ID already on the page.
const APP_PREFIX = { birth: 'BC', marriage: 'MC', business: 'BP' };

function makeAppId(type, year, existing, rand = Math.random) {
    const prefix = APP_PREFIX[type] || 'AP';
    for (let i = 0; i < 50; i++) {
        const id = `${prefix}-${year}-${Math.floor(rand() * 900) + 100}`;
        if (!existing.has(id)) return id;
    }
    let n = 1000;
    while (existing.has(`${prefix}-${year}-${n}`)) n++;
    return `${prefix}-${year}-${n}`;
}

function existingAppIds() {
    const ids = new Set();
    document.querySelectorAll('#citizenApplications .application-card').forEach(card => {
        const value = card.querySelector('.detail-value');
        if (value) ids.add(value.textContent.trim());
    });
    return ids;
}

// Adds the just-submitted application to "My Applications" so the
// "View My Applications" button shows it (kept in this page only).
function addApplicationCard(serviceName, appId, submitDate) {
    const list = document.getElementById('citizenApplications');
    const template = list && list.querySelector('.application-card');
    if (!template) return;
    const card = template.cloneNode(true);
    card.querySelector('.application-id').textContent = serviceName;
    const values = card.querySelectorAll('.detail-value');
    if (values[0]) values[0].textContent = appId;
    if (values[1]) values[1].textContent = submitDate;
    const badge = card.querySelector('.status-badge');
    if (badge) {
        // The template card is "Processing" (blue); a new one is only submitted.
        badge.classList.remove('status-processing');
        badge.classList.add('status-pending');
        badge.innerHTML = '<i class="fas fa-paper-plane" aria-hidden="true"></i> Submitted';
    }
    const bar = card.querySelector('.progress-bar');
    if (bar) bar.style.width = '25%';
    card.querySelectorAll('.progress-step').forEach((step, i) => {
        step.classList.toggle('active', i === 0);
    });
    list.insertBefore(card, list.firstChild);
}

// Where keyboard focus goes back to when the dialog closes.
let modalReturnFocus = null;

function closeModal(restoreFocus = true) {
    document.getElementById('notificationModal').style.display = 'none';
    const back = modalReturnFocus;
    modalReturnFocus = null;
    if (restoreFocus && back && back.isConnected && back.offsetParent !== null) back.focus();
}

// Close the dialog with Escape or a click on the dark backdrop.
document.addEventListener('keydown', (e) => {
    const modal = document.getElementById('notificationModal');
    if (modal.style.display !== 'flex') return;
    if (e.key === 'Escape') {
        closeModal();
    } else if (e.key === 'Tab') {
        // Keep Tab inside the dialog while it is open.
        const items = modal.querySelectorAll('button');
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
        } else if (!modal.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
        }
    }
});
document.getElementById('notificationModal').addEventListener('click', (e) => {
    if (e.target.id === 'notificationModal') closeModal();
});

function viewMyApplications() {
    closeModal(false);
    showPage('citizen', false);
    // Scroll to the "My Applications" section and put keyboard focus there.
    const anchor = document.getElementById('myApplicationsAnchor');
    anchor.focus({ preventScroll: true });
    anchor.scrollIntoView({ behavior: 'smooth' });
}

// --- Admin Dashboard Charts ---

// Canvas can't read CSS variables, so look the colour up first.
function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// If the Chart.js CDN can't load (offline, blocked network), say so in
// place of each chart instead of leaving blank boxes or throwing.
function showChartFallback(canvas) {
    if (!canvas || canvas.dataset.fallback) return;
    canvas.dataset.fallback = '1';
    canvas.style.display = 'none';
    const msg = document.createElement('p');
    msg.className = 'chart-fallback';
    msg.textContent = 'Chart unavailable: the chart library could not load. Check your connection and reload the page.';
    canvas.parentNode.appendChild(msg);
}

// Chart.js is only needed on the admin dashboard, so it loads on the first
// admin sign-in instead of with every public page view. The integrity hash
// is for this exact file; change both together.
const CHART_JS_SRC = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.js';
const CHART_JS_SRI = 'sha384-dug+JxfBvklEQdJ4AYuBBAIScUz0bVN73xpy273gcAwHjb3qI0fXmuYNaNfdyYJG';
let chartLibLoading = null;

function loadChartLib() {
    if (typeof Chart !== 'undefined') return Promise.resolve();
    if (!chartLibLoading) {
        chartLibLoading = new Promise((resolve, reject) => {
            const tag = document.createElement('script');
            tag.src = CHART_JS_SRC;
            tag.integrity = CHART_JS_SRI;
            tag.crossOrigin = 'anonymous';
            tag.referrerPolicy = 'no-referrer';
            tag.onload = resolve;
            tag.onerror = () => {
                // Let a later sign-in try again (for example once back online).
                chartLibLoading = null;
                tag.remove();
                reject(new Error('Chart.js did not load'));
            };
            document.head.appendChild(tag);
        });
    }
    return chartLibLoading;
}

function initAdminCharts() {
    return loadChartLib().then(drawAdminCharts, () => {
        showChartFallback(document.getElementById('applicationsChart'));
        showChartFallback(document.getElementById('serviceChart'));
    });
}

function drawAdminCharts() {
    const appCtx = document.getElementById('applicationsChart');
    const srvCtx = document.getElementById('serviceChart');

    if (typeof Chart === 'undefined') {
        showChartFallback(appCtx);
        showChartFallback(srvCtx);
        return;
    }

    Chart.defaults.font.family = "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
    Chart.defaults.color = cssVar('--gray-600');

    if (appCtx && !applicationsChartInstance) {
        applicationsChartInstance = new Chart(appCtx, {
            type: 'bar',
            data: {
                labels: ['Bole', 'Yeka', 'Kolfe', 'Nifas Silk', 'Lideta', 'Arada'],
                datasets: [{
                    label: 'Applications',
                    data: [120, 88, 65, 92, 45, 30],
                    backgroundColor: 'rgba(30, 64, 175, 0.7)',
                    borderColor: cssVar('--primary-dark'),
                    borderRadius: 5,
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, grid: { color: cssVar('--gray-200') } },
                    x: { grid: { display: false } }
                }
            }
        });
    }

    if (srvCtx && !serviceChartInstance) {
        serviceChartInstance = new Chart(srvCtx, {
            type: 'doughnut',
            data: {
                labels: ['Birth Cert.', 'Marriage Cert.', 'Business Permit'],
                datasets: [{
                    data: [450, 310, 190],
                    backgroundColor: [
                        cssVar('--primary'),
                        cssVar('--secondary'),
                        cssVar('--success')
                    ],
                    borderColor: cssVar('--light'),
                    borderWidth: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { padding: 20 }
                    }
                }
            }
        });
    }
}

// --- Buttons, links and forms ---
// The page has no inline onclick/onsubmit handlers (so the CSP can forbid
// inline script); each control names what it does in a data- attribute.
const ACTIONS = {
    logout: () => logout(),
    'close-modal': () => closeModal(),
    'view-applications': () => viewMyApplications(),
};

document.addEventListener('click', (e) => {
    const control = e.target.closest && e.target.closest('[data-page], [data-section], [data-action]');
    if (!control) return;
    if (control.tagName === 'A') e.preventDefault();
    if (control.dataset.page) showPage(control.dataset.page);
    else if (control.dataset.section) showAdminSection(control.dataset.section);
    else if (ACTIONS[control.dataset.action]) ACTIONS[control.dataset.action]();
});

document.addEventListener('submit', (e) => {
    const form = e.target;
    // Nothing is ever sent anywhere: every form is handled here.
    e.preventDefault();
    if (form.dataset.login) login(form.dataset.login);
    else if (form.dataset.apply) submitApplication(form.dataset.apply);
});

// Initial setup
function initPage() {
    // Births and marriages being registered can't be in the future.
    const today = new Date();
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    ['birthDate', 'marriageDate'].forEach(id => {
        const input = document.getElementById(id);
        if (input) input.max = todayIso;
    });
    showPage('home', false);
}

// app.js is loaded with defer, so the page may already be parsed.
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPage);
} else {
    initPage();
}
