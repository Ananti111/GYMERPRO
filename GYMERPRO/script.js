// script.js

/*
GymER AI - Artefact Features (for report mapping)

1. Context-Aware Dashboard (Web Interface)
2. Biometric & Environmental Simulator
3. AI-Driven Workout Generation Logic (Client-Side)
4. Dynamic Categorization System
5. Local Session Persistence (History Log) via LocalStorage (per user)
6. Specific Focus Request Engine
7. Cook AI Meal Planner
8. Nearby Gym Finder
*/

document.addEventListener('DOMContentLoaded', () => {

    // --- CONFIG ---
    const API_KEY = "AIzaSyCGqlykI43tFbJ3-mNKmt_8WGu5TBK8OC8";       // 🔐 put your Gemini API key here
    const MODEL = "gemini-2.5-flash";

    // --- MOTIVATIONAL QUOTES ---
    const quotes = [
        "The body achieves what the mind believes.",
        "Small consistent steps beat big inconsistent bursts.",
        "You don’t need motivation, you need a habit.",
        "Your future self is watching what you do today.",
        "Discipline is just choosing what you want most over what you want now.",
        "One workout won’t change your life, but it will change your mood.",
        "Tired is fine. Done is better.",
        "You are one good decision away from a different day."
    ];

    function setRandomQuote() {
        const textEl = document.getElementById('motivation-text');
        if (!textEl) return;
        const pick = quotes[Math.floor(Math.random() * quotes.length)];
        textEl.textContent = pick;
    }

    const btnNewQuote = document.getElementById('btn-new-quote');
    if (btnNewQuote) {
        btnNewQuote.addEventListener('click', () => {
            setRandomQuote();
        });
    }

    setRandomQuote();

    // --- CLIENT-SIDE DATABASE (LocalStorage) ---
    let users = [];
    try {
        users = JSON.parse(localStorage.getItem('gymER_users')) || [];
    } catch (e) {
        console.error("Failed to parse users from localStorage", e);
        users = [];
    }

    let currentUser = null;
    try {
        currentUser = JSON.parse(localStorage.getItem('gymER_currentUser')) || null;
    } catch (e) {
        console.error("Failed to parse currentUser from localStorage", e);
    }

    // HISTORY IS PER USER
    let workoutHistory = [];
    let currentCalendarDate = new Date();
    let currentSessionId = null;
    let currentSessionCompleted = false;

    function getHistoryKey() {
        if (currentUser && currentUser.email) {
            return `gymER_history_${currentUser.email}`;
        }
        return 'gymER_history_guest';
    }

    function loadHistoryForCurrentUser() {
        const key = getHistoryKey();
        try {
            workoutHistory = JSON.parse(localStorage.getItem(key)) || [];
        } catch (e) {
            console.error("Failed to parse history for user", e);
            workoutHistory = [];
        }
        renderHistory(); // also updates stats & calendar
    }

    function saveHistory() {
        const key = getHistoryKey();
        localStorage.setItem(key, JSON.stringify(workoutHistory));
    }

    // --- NAVIGATION PAGES ---
    const pages = {
        landing: document.getElementById('page-landing'),
        login: document.getElementById('page-login'),
        dashboard: document.getElementById('page-dashboard')
    };

    function showPage(pageId) {
        Object.values(pages).forEach(p => { if (p) p.style.display = 'none'; });
        if (pages[pageId]) pages[pageId].style.display = 'block';

        if (pageId === 'dashboard') {
            setTodaysDate();
            updateWelcome();
            renderHistory();
        }
    }

    function setNav(id, target) {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('click', (e) => {
            e.preventDefault();
            if (target === 'dashboard' && !currentUser) {
                showPage('login');
            } else {
                showPage(target);
            }
        });
    }

    setNav('nav-home', 'landing');
    setNav('nav-logo', 'landing');
    setNav('nav-dashboard', 'dashboard');
    setNav('nav-login', 'login');

    const navLogout = document.getElementById('nav-logout');
    if (navLogout) {
        navLogout.addEventListener('click', (e) => {
            e.preventDefault();
            currentUser = null;
            localStorage.removeItem('gymER_currentUser');
            syncAuthUI();
            // Clear in-memory history (do NOT overwrite stored histories)
            workoutHistory = [];
            renderHistory();
            showPage('landing');
        });
    }

    const getStartedBtn = document.getElementById('landing-get-started');
    if (getStartedBtn) {
        getStartedBtn.addEventListener('click', (e) => {
            e.preventDefault();
            if (currentUser) showPage('dashboard');
            else showPage('login');
        });
    }

    function setTodaysDate() {
        const dateEl = document.getElementById('display-date');
        if (dateEl) {
            dateEl.textContent = new Date().toLocaleDateString('en-US', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric'
            });
        }
    }

    function updateWelcome() {
        const welcomeEl = document.getElementById('user-welcome');
        if (!welcomeEl) return;
        if (currentUser && currentUser.name) {
            welcomeEl.textContent = `Logged in as ${currentUser.name}`;
        } else {
            welcomeEl.textContent = "You’re using the prototype – log in to sync history per account.";
        }
    }

    function syncAuthUI() {
        const greetingEl = document.getElementById('user-greeting');
        const navLogin = document.getElementById('nav-login');

        if (currentUser) {
            if (greetingEl) greetingEl.textContent = `Hi, ${currentUser.name}`;
            if (navLogout) navLogout.style.display = 'inline-block';
            if (navLogin) {
                navLogin.style.display = 'inline-block';
                navLogin.textContent = "Account";
            }
        } else {
            if (greetingEl) greetingEl.textContent = "";
            if (navLogout) navLogout.style.display = 'none';
            if (navLogin) {
                navLogin.style.display = 'inline-block';
                navLogin.textContent = "Log In / Sign Up";
            }
        }
    }

    syncAuthUI();

    if (currentUser) {
        loadHistoryForCurrentUser();
    } else {
        renderHistory(); // renders empty state
    }

    // --- AUTH: SIGNUP & LOGIN ---
    const signupForm = document.getElementById('signup-form');
    const loginForm = document.getElementById('login-form');
    const authMessage = document.getElementById('auth-message');

    function setAuthMessage(text, isError = true) {
        if (!authMessage) return;
        authMessage.textContent = text;
        authMessage.style.color = isError ? '#c00' : '#0a7b39';
    }

    function saveUsersToDB() {
        localStorage.setItem('gymER_users', JSON.stringify(users));
    }

    if (signupForm) {
        signupForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const name = document.getElementById('signup-name').value.trim();
            const email = document.getElementById('signup-email').value.trim().toLowerCase();
            const password = document.getElementById('signup-password').value;

            if (!name || !email || !password) {
                setAuthMessage("Please fill in all fields for sign up.");
                return;
            }

            const exists = users.find(u => u.email === email);
            if (exists) {
                setAuthMessage("An account with this email already exists. Please log in instead.");
                return;
            }

            const newUser = { name, email, password };
            users.push(newUser);
            saveUsersToDB();

            currentUser = { name, email };
            localStorage.setItem('gymER_currentUser', JSON.stringify(currentUser));
            syncAuthUI();
            setAuthMessage("Account created. You are now logged in.", false);

            loadHistoryForCurrentUser();
            showPage('dashboard');
        });
    }

    if (loginForm) {
        loginForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const email = document.getElementById('login-email').value.trim().toLowerCase();
            const password = document.getElementById('login-password').value;

            if (!email || !password) {
                setAuthMessage("Please enter your email and password.");
                return;
            }

            const found = users.find(u => u.email === email && u.password === password);
            if (!found) {
                setAuthMessage("Incorrect email or password.");
                return;
            }

            currentUser = { name: found.name, email: found.email };
            localStorage.setItem('gymER_currentUser', JSON.stringify(currentUser));
            syncAuthUI();
            setAuthMessage("Welcome back! Redirecting to dashboard...", false);

            loadHistoryForCurrentUser();
            showPage('dashboard');
        });
    }

    const btnTabLogin = document.getElementById('tab-login');
    const btnTabSignup = document.getElementById('tab-signup');

    function showAuthTab(tab) {
        if (!signupForm || !loginForm) return;
        if (tab === 'login') {
            loginForm.style.display = 'block';
            signupForm.style.display = 'none';
            if (btnTabLogin) btnTabLogin.classList.add('active');
            if (btnTabSignup) btnTabSignup.classList.remove('active');
        } else {
            loginForm.style.display = 'none';
            signupForm.style.display = 'block';
            if (btnTabLogin) btnTabLogin.classList.remove('active');
            if (btnTabSignup) btnTabSignup.classList.add('active');
        }
        setAuthMessage("");
    }

    if (btnTabLogin) btnTabLogin.addEventListener('click', () => showAuthTab('login'));
    if (btnTabSignup) btnTabSignup.addEventListener('click', () => showAuthTab('signup'));

    showAuthTab('login');

    // --- DASHBOARD SECTION ICONS ---
    const dashSections = document.querySelectorAll('.dash-section');
    const actionCards = document.querySelectorAll('.action-card');

    function activateSection(targetId) {
        dashSections.forEach(sec => {
            sec.classList.toggle('active', sec.id === targetId);
        });
        actionCards.forEach(card => {
            card.classList.toggle('active', card.dataset.target === targetId);
        });

        // Show Context only for Gym AI, center layout for others
const contextPanel = document.getElementById('context-panel');
const dashboardGrid = document.querySelector('.dashboard-grid');

if (targetId === 'section-workout') {
    contextPanel.style.display = 'block';

    // return layout to normal two-column
    dashboardGrid.classList.remove('dashboard-centered');

} else {
    contextPanel.style.display = 'none';

    // center the right column for aesthetic layout
    dashboardGrid.classList.add('dashboard-centered');
}

    }

    actionCards.forEach(card => {
        card.addEventListener('click', () => {
            const target = card.dataset.target;
            if (target) activateSection(target);
        });
    });

    // Default
    activateSection('section-workout');

    // --- MAIN WORKOUT GENERATION ---
    const btnGenerate = document.getElementById('btn-generate');

    if (btnGenerate) {
        btnGenerate.addEventListener('click', async () => {
            const resultContainer = document.getElementById('ai-result-content');
            const badgeEl = document.getElementById('category-badge');
            const loadingIndicator = document.getElementById('ai-loading');

            if (window.location.protocol === 'file:') {
                alert(
                    "🔴 CRITICAL ERROR 🔴\n\n" +
                    "You are running this file directly (file://).\n" +
                    "The AI will NOT work securely.\n\n" +
                    "Please open this folder in VS Code, install the 'Live Server' extension,\n" +
                    "and Right Click -> 'Open with Live Server'."
                );
                return;
            }

            const context = {
                sleep: document.getElementById('sim-sleep').value,
                stress: document.getElementById('sim-stress').value,
                weather: document.getElementById('sim-weather').value,
                goal: document.getElementById('sim-goal').value,
                focus: document.getElementById('sim-focus').value.trim(),
                intent: document.getElementById('sim-intent').value.trim()
            };

            // Loading UI
            resultContainer.style.display = 'none';
            loadingIndicator.style.display = 'block';
            btnGenerate.disabled = true;
            badgeEl.textContent = "Connecting...";
            badgeEl.className = "badge badge-gray";

            try {
                const response = await fetchWorkoutPlan(context);
                const rawHtml = response.html;

                // Save session immediately (completed = false) per user
                const newId = saveToDatabase(response.category, rawHtml, false);
                currentSessionId = newId;
                currentSessionCompleted = false;

                // Show nicely formatted current workout with checkboxes
                renderCurrentWorkout(rawHtml, false);
                resultContainer.style.display = 'block';

                // Update badge (category)
                updateBadge(badgeEl, response.category);

            } catch (err) {
                console.error(err);

                const msg = err.message || "";
                let helpMsg = "Unknown error.";
                if (msg.includes("API key not valid") || msg.includes("permission")) {
                    helpMsg = "Your API Key is invalid or does not have access. Create a new Gemini API key in Google AI Studio.";
                } else if (msg.includes("429")) {
                    helpMsg = "You exceeded the free quota or rate limit. Wait a bit or use a new Google account/API key.";
                } else if (msg.includes("Failed to fetch")) {
                    helpMsg = "Network blocked or CORS issue. Make sure you're using Live Server (http://localhost...).";
                } else if (msg.includes("not found") || msg.includes("was not found")) {
                    helpMsg = "The selected AI model is not available. Check the model name (e.g. 'gemini-2.5-flash').";
                }

                resultContainer.innerHTML = `
                    <div style="background:#fff0f0; border:2px solid red; padding:20px; border-radius:10px; color:#c00;">
                        <h3 style="margin-top:0;">🛑 Connection Failed</h3>
                        <p><strong>Diagnosis:</strong> ${helpMsg}</p>
                        <p><strong>Technical Error:</strong> <code>${msg}</code></p>
                    </div>`;
                resultContainer.style.display = 'block';
                badgeEl.textContent = "Error";
                badgeEl.className = "badge badge-gray";

            } finally {
                loadingIndicator.style.display = 'none';
                btnGenerate.disabled = false;
            }
        });
    }

    function updateBadge(el, category) {
        el.textContent = category;
        el.className = "badge";
        if (category.includes('Strength')) el.classList.add('badge-strength');
        else if (category.includes('Cardio')) el.classList.add('badge-cardio');
        else el.classList.add('badge-recovery');
    }

    // --- API CONTROLLER (Gemini 2.5, ≥5 exercises) ---
    async function fetchWorkoutPlan(ctx) {
        const focusText = ctx.focus || "No specific focus provided.";
        const intentText = ctx.intent || "No additional notes provided.";

        const prompt = `
Act as an elite, safety-first fitness coach.

User Context:
- Sleep: ${ctx.sleep}
- Stress: ${ctx.stress}
- Weather: ${ctx.weather}
- Primary Goal: ${ctx.goal}
- Specific Focus: "${focusText}"
- Session Intent / Notes: "${intentText}"

Safety & Logic Rules:
1. If sleep is "Poor" OR stress is "High", the plan MUST be lower intensity and restorative. Category should be "Recovery" or clearly recovery-focused.
2. If weather is "Rainy" AND Goal is "Cardio", the plan MUST favour indoor-friendly movements. Mention "Cardio (Indoor)" clearly in the title or reasoning.
3. Always respect the Specific Focus and Session Intent fields (e.g. avoid jumping if requested, support match preparation, etc.).
4. No dangerous or extreme exercises. Keep the session doable in a regular gym or at home.

Output Requirements:
- You MUST output valid HTML only (no Markdown, no backticks).
- Provide AT LEAST 5 exercises (you can give more, but never fewer than 5).
- Structure:

<div class="ai-reasoning"><strong>🧠 Coach's Logic:</strong> [Short explanation of why this plan fits the sleep, stress, weather, focus and intent]</div>
<h3>[Short, motivational workout title]</h3>
<ul>
    <li>[Exercise 1 – include reps/time and short coaching note]</li>
    <li>[Exercise 2 – include reps/time and short coaching note]</li>
    <li>[Exercise 3 – include reps/time and short coaching note]</li>
    <li>[Exercise 4 – include reps/time and short coaching note]</li>
    <li>[Exercise 5 – include reps/time and short coaching note]</li>
    [Add more <li> items if needed]
</ul>
        `;

        const url = `https://generativelanguage.googleapis.com/v1/models/${MODEL}:generateContent`;

        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': API_KEY
            },
            body: JSON.stringify({
                contents: [
                    { parts: [{ text: prompt }] }
                ]
            })
        });

        if (!res.ok) {
            const errorData = await res.json().catch(() => ({}));
            throw new Error(errorData.error?.message || `HTTP Error ${res.status}`);
        }

        const data = await res.json();

        if (!data.candidates || data.candidates.length === 0) {
            throw new Error("The AI returned no content.");
        }

        let aiText = data.candidates[0].content.parts[0].text || "";
        aiText = aiText.replace(/```html/gi, '').replace(/```/g, '');

        // Category logic
        let cat = ctx.goal;
        if (ctx.sleep.includes("Poor") || ctx.stress.includes("High")) {
            cat = "Recovery";
        }
        if (aiText.includes("Cardio (Indoor)")) {
            cat = "Cardio";
        }
        if (aiText.includes("Recovery")) {
            cat = "Recovery";
        }

        return { html: aiText, category: cat };
    }

    // --- COOK AI: MEAL PLAN CONTROLLER ---
    async function fetchMealPlan(ctx) {
        const pantry = ctx.pantry || "No foods listed";
        const goal = ctx.goal || "general health";
        const duration = ctx.duration || "7 days";
        const notes = ctx.notes || "No extra notes";

        const prompt = `
Act as a professional nutritionist and meal-prep coach.

User context:
- Available foods at home: ${pantry}
- Goal: ${goal}
- Desired plan duration: ${duration}
- Extra notes / restrictions: ${notes}

Rules:
1. Only use the listed foods as the MAIN ingredients where possible. You may add small basics like oil, spices, salt, pepper, onions, tomatoes, etc.
2. Respect the goal (e.g., higher protein for muscle gain, controlled calories for fat loss).
3. Respect restrictions mentioned in notes (e.g., lactose-free, halal, vegetarian).
4. Organise the plan clearly so a normal person can follow it.
5. For long durations (90+ days), give a weekly structure with examples, not every single day's details.

Output format (HTML only, no Markdown, no backticks):

<div class="ai-reasoning"><strong>🧠 Cook's Logic:</strong> [Short explanation of how this plan uses their food and supports their goal]</div>
<h3>[High-level meal plan title]</h3>
<p>[Short summary of daily structure, e.g. 3 meals + 1 snack]</p>
<ul>
    <li><strong>Day 1:</strong> [Breakfast], [Lunch], [Dinner], [Snack]</li>
    <li><strong>Day 2:</strong> ...</li>
    <li><strong>Day 3:</strong> ...</li>
    [Continue up to a sensible number of days or "typical week" depending on duration]
</ul>
        `;

        const url = `https://generativelanguage.googleapis.com/v1/models/${MODEL}:generateContent`;

        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': API_KEY
            },
            body: JSON.stringify({
                contents: [
                    { parts: [{ text: prompt }] }
                ]
            })
        });

        if (!res.ok) {
            const errorData = await res.json().catch(() => ({}));
            throw new Error(errorData.error?.message || `HTTP Error ${res.status}`);
        }

        const data = await res.json();

        if (!data.candidates || data.candidates.length === 0) {
            throw new Error("Cook AI returned no content.");
        }

        let aiText = data.candidates[0].content.parts[0].text || "";
        aiText = aiText.replace(/```html/gi, '').replace(/```/g, '');

        return aiText;
    }

    // --- CURRENT WORKOUT LAYOUT + CHECKBOXES ---
    function renderCurrentWorkout(html, isCompleted) {
        const container = document.getElementById('ai-result-content');
        if (!container) return;

        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');
        const reasoningEl = doc.querySelector('.ai-reasoning');
        const titleEl = doc.querySelector('h3');
        const liNodes = doc.querySelectorAll('li');

        const reasoningHTML = reasoningEl ? reasoningEl.innerHTML : "Coach's notes unavailable.";
        const titleText = titleEl ? titleEl.textContent : "Workout Plan";
        const exercises = [];
        liNodes.forEach(li => exercises.push(li.textContent));

        let exercisesHTML = '';
        exercises.forEach((text, index) => {
            exercisesHTML += `
                <label class="exercise-card">
                    <input type="checkbox" class="exercise-checkbox" data-index="${index}">
                    <div class="exercise-number">${index + 1}</div>
                    <div class="exercise-text">${text}</div>
                </label>
            `;
        });

        container.innerHTML = `
            <div class="workout-layout">
                <div class="ai-reasoning">${reasoningHTML}</div>
                <h3 class="workout-title">${titleText}</h3>
                <div class="exercise-grid">
                    ${exercisesHTML}
                </div>
                <p id="session-status-message" class="session-status-message"></p>
            </div>
        `;

        const statusMsgEl = document.getElementById('session-status-message');
        const checkboxes = container.querySelectorAll('.exercise-checkbox');

        if (!checkboxes.length) return;

        if (isCompleted) {
            checkboxes.forEach(cb => {
                cb.checked = true;
                cb.disabled = true;
            });
            if (statusMsgEl) {
                statusMsgEl.textContent = "✅ Session already completed and recorded.";
            }
            currentSessionCompleted = true;
        } else {
            currentSessionCompleted = false;
            checkboxes.forEach(cb => {
                cb.checked = false;
                cb.disabled = false;
            });
            if (statusMsgEl) statusMsgEl.textContent = "";

            checkboxes.forEach(cb => {
                cb.addEventListener('change', () => {
                    if (currentSessionCompleted) return;
                    const allChecked = Array.from(checkboxes).every(c => c.checked);
                    if (allChecked) {
                        completeCurrentSession();
                    }
                });
            });
        }
    }

    function completeCurrentSession() {
        if (!currentSessionId) return;
        const entry = workoutHistory.find(e => e.id === currentSessionId);
        if (!entry) return;

        if (entry.completed === true) return; // already marked

        entry.completed = true;
        saveHistory();
        currentSessionCompleted = true;

        const statusMsgEl = document.getElementById('session-status-message');
        if (statusMsgEl) {
            statusMsgEl.textContent = "🎉 Congrats on completing this session! It has now been recorded.";
        }

        renderHistory(); // refresh history + insights
    }

    // --- DATABASE: SAVE & HISTORY ---
    function saveToDatabase(category, content, completed) {
        const now = new Date();
        const iso = now.toISOString().slice(0, 10);
        const newEntry = {
            id: Date.now(),
            date: now.toLocaleDateString(),
            isoDate: iso,
            time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            category: category,
            content: content,
            completed: completed === true // default false
        };
        workoutHistory.unshift(newEntry);
        saveHistory();
        renderHistory();
        return newEntry.id;
    }

    function updateStats() {
        const totalEl = document.getElementById('stat-total-sessions');
        const lastCatEl = document.getElementById('stat-last-category');
        if (!totalEl || !lastCatEl) return;

        const total = workoutHistory.length;
        totalEl.textContent = String(total);

        if (total === 0) {
            lastCatEl.textContent = "–";
        } else {
            lastCatEl.textContent = workoutHistory[0].category || "–";
        }
    }

    // --- CHART (Session Types) using ALL sessions ---
    function updateCharts() {
        const strengthBar = document.getElementById('chart-strength');
        const cardioBar = document.getElementById('chart-cardio');
        const recoveryBar = document.getElementById('chart-recovery');
        const strengthCountEl = document.getElementById('chart-strength-count');
        const cardioCountEl = document.getElementById('chart-cardio-count');
        const recoveryCountEl = document.getElementById('chart-recovery-count');
        if (!strengthBar || !cardioBar || !recoveryBar) return;

        let strength = 0, cardio = 0, recovery = 0;
        workoutHistory.forEach(item => {
            if (item.category.includes('Strength')) strength++;
            else if (item.category.includes('Cardio')) cardio++;
            else recovery++;
        });

        const maxVal = Math.max(strength, cardio, recovery, 1);

        strengthBar.style.width = (strength / maxVal * 100) + '%';
        cardioBar.style.width = (cardio / maxVal * 100) + '%';
        recoveryBar.style.width = (recovery / maxVal * 100) + '%';

        if (strengthCountEl) strengthCountEl.textContent = strength;
        if (cardioCountEl) cardioCountEl.textContent = cardio;
        if (recoveryCountEl) recoveryCountEl.textContent = recovery;
    }

    // --- CALENDAR (ALL sessions) ---
    function buildCalendarIndex() {
        const index = {};
        workoutHistory.forEach(item => {
            const iso = item.isoDate;
            if (!iso) return;
            if (!index[iso]) index[iso] = [];
            index[iso].push(item); // most recent first
        });
        return index;
    }

    function renderCalendar() {
        const monthLabel = document.getElementById('cal-month-label');
        const daysContainer = document.getElementById('calendar-days');
        const selectedInfo = document.getElementById('cal-selected-info');
        if (!monthLabel || !daysContainer) return;

        const year = currentCalendarDate.getFullYear();
        const month = currentCalendarDate.getMonth();
        const first = new Date(year, month, 1);
        const startingDay = (first.getDay() + 6) % 7; // Monday = 0
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        monthLabel.textContent = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

        const index = buildCalendarIndex();

        let html = '';
        for (let i = 0; i < startingDay; i++) {
            html += '<div class="cal-day empty"></div>';
        }

        function pad(n) { return n < 10 ? '0' + n : '' + n; }

        for (let day = 1; day <= daysInMonth; day++) {
            const iso = `${year}-${pad(month + 1)}-${pad(day)}`;
            const entries = index[iso] || [];
            const hasWorkout = entries.length > 0;
            html += `
                <div class="cal-day ${hasWorkout ? 'has-workout' : ''}" data-date="${iso}">
                    <span class="cal-day-number">${day}</span>
                    ${hasWorkout ? '<span class="cal-dot"></span>' : ''}
                </div>
            `;
        }

        daysContainer.innerHTML = html;

        const dayCells = daysContainer.querySelectorAll('.cal-day.has-workout');
        dayCells.forEach(cell => {
            cell.addEventListener('click', () => {
                const iso = cell.getAttribute('data-date');
                const entries = index[iso] || [];
                if (!entries.length) {
                    if (selectedInfo) selectedInfo.textContent = "No sessions on this day.";
                    return;
                }

                const latest = entries[0]; // most recent session that day
                const datePretty = new Date(iso).toLocaleDateString();
                const summary = entries.map(e => e.category).join(', ');

                if (selectedInfo) {
                    selectedInfo.textContent = `${datePretty}: ${entries.length} session(s) – ${summary}`;
                }

                // Load this session into main workout card (checkboxes disabled if completed)
                loadSession(latest);
                activateSection('section-workout');
            });
        });

        if (selectedInfo) selectedInfo.textContent = "";
    }

    const calPrev = document.getElementById('cal-prev');
    const calNext = document.getElementById('cal-next');
    if (calPrev) {
        calPrev.addEventListener('click', () => {
            currentCalendarDate.setMonth(currentCalendarDate.getMonth() - 1);
            renderCalendar();
        });
    }
    if (calNext) {
        calNext.addEventListener('click', () => {
            currentCalendarDate.setMonth(currentCalendarDate.getMonth() + 1);
            renderCalendar();
        });
    }

    function updateInsights() {
        updateStats();
        updateCharts();
        renderCalendar();
    }

    // --- LOAD SESSION FROM CALENDAR ---
    function loadSession(entry) {
        const resultContainer = document.getElementById('ai-result-content');
        const badgeEl = document.getElementById('category-badge');

        currentSessionId = entry.id;
        currentSessionCompleted = entry.completed === true;

        if (badgeEl) updateBadge(badgeEl, entry.category);
        renderCurrentWorkout(entry.content, currentSessionCompleted);
        if (resultContainer) resultContainer.style.display = 'block';
    }

    // --- HISTORY (PER USER) ---
    function renderHistory() {
        const listEl = document.getElementById('history-list');
        if (!listEl) return;
        listEl.innerHTML = "";
        if (workoutHistory.length === 0) {
            listEl.innerHTML = '<p class="small-text" style="text-align:center; padding:20px;">No history found for this account.</p>';
            updateInsights();
            return;
        }

        const parser = new DOMParser();

        workoutHistory.slice(0, 5).forEach(item => {
            const div = document.createElement('div');
            div.className = 'history-item';
            let badgeClass = 'badge-gray';
            if (item.category.includes('Strength')) badgeClass = 'badge-strength';
            else if (item.category.includes('Cardio')) badgeClass = 'badge-cardio';
            else badgeClass = 'badge-recovery';

            const doc = parser.parseFromString(item.content, 'text/html');
            const title = (doc.querySelector('h3') || {}).textContent || 'Workout';
            const liNodes = doc.querySelectorAll('li');
            const previewExercises = [];
            liNodes.forEach((li, idx) => {
                if (idx < 2) previewExercises.push(li.textContent);
            });

            const isCompleted = item.completed === true;

            let exercisesHTML = '';
            previewExercises.forEach(text => {
                exercisesHTML += `<li>${text}</li>`;
            });

            const statusLabel = isCompleted ? 'Completed' : 'Not completed yet';

            div.innerHTML = `
                <div class="history-meta">
                    <span>${item.date} • ${item.time}</span>
                    <span class="badge ${badgeClass}" style="font-size:0.7em; padding:3px 8px;">${item.category}</span>
                </div>
                <div class="history-title">${title}</div>
                <ul class="history-exercises">
                    ${exercisesHTML}
                </ul>
                <p class="small-text" style="margin-top:4px;">Status: ${statusLabel}</p>
            `;
            listEl.appendChild(div);
        });

        updateInsights();
    }

    const clearHistoryBtn = document.getElementById('btn-clear-history');
    if (clearHistoryBtn) {
        clearHistoryBtn.addEventListener('click', () => {
            workoutHistory = [];
            saveHistory();
            renderHistory();
        });
    }

    // --- COOK AI: EVENT LISTENER ---
    const btnMealGenerate = document.getElementById('btn-meal-generate');
    if (btnMealGenerate) {
        btnMealGenerate.addEventListener('click', async () => {
            const pantry = document.getElementById('meal-pantry').value.trim();
            const goal = document.getElementById('meal-goal').value;
            const duration = document.getElementById('meal-duration').value;
            const notes = document.getElementById('meal-notes').value.trim();
            const mealResultEl = document.getElementById('meal-result');
            const mealLoadingEl = document.getElementById('meal-loading');

            if (!pantry) {
                mealResultEl.innerHTML = `<span style="color:#c00;">Please list some foods you have at home first.</span>`;
                return;
            }

            mealResultEl.innerHTML = "";
            mealLoadingEl.style.display = 'block';
            btnMealGenerate.disabled = true;

            try {
                const html = await fetchMealPlan({
                    pantry,
                    goal,
                    duration,
                    notes
                });
                mealResultEl.innerHTML = html;
            } catch (err) {
                console.error(err);
                const msg = err.message || "Unknown error.";
                mealResultEl.innerHTML = `
                    <div style="background:#fff0f0; border:2px solid red; padding:10px; border-radius:8px; color:#c00;">
                        <strong>Cook AI failed:</strong> ${msg}
                    </div>
                `;
            } finally {
                mealLoadingEl.style.display = 'none';
                btnMealGenerate.disabled = false;
            }
        });
    }

    // --- COOK AI: DOWNLOAD MEAL PLAN AS PDF (via browser print) ---
    const btnMealDownload = document.getElementById('btn-meal-download');
    if (btnMealDownload) {
        btnMealDownload.addEventListener('click', () => {
            const mealResultEl = document.getElementById('meal-result');
            if (!mealResultEl || !mealResultEl.innerHTML.trim()) {
                alert("No meal plan to download yet. Generate one first.");
                return;
            }

            const content = mealResultEl.innerHTML;

            const win = window.open('', '_blank');
            if (!win) {
                alert("Popup blocked. Please allow popups for this site to download the PDF.");
                return;
            }

            win.document.write(`
                <html>
                    <head>
                        <title>GymER AI - Meal Plan</title>
                        <style>
                            body {
                                font-family: Arial, sans-serif;
                                padding: 20px;
                                color: #333;
                                background: #ffffff;
                            }
                            h1 {
                                font-size: 1.6em;
                                margin-bottom: 10px;
                            }
                            .ai-reasoning {
                                background: #f3f8ff;
                                border-left: 4px solid #0072ff;
                                padding: 10px 12px;
                                margin-bottom: 15px;
                            }
                            ul {
                                padding-left: 18px;
                                line-height: 1.5;
                            }
                        </style>
                    </head>
                    <body>
                        <h1>GymER AI - Meal Plan</h1>
                        ${content}
                    </body>
                </html>
            `);
            win.document.close();
            win.focus();
            win.print(); // user can choose "Save as PDF"
        });
    }

    // --- NEARBY GYM FINDER ---
    const btnGymSearch = document.getElementById('btn-gym-search');
    if (btnGymSearch) {
        btnGymSearch.addEventListener('click', () => {
            const locInput = document.getElementById('gym-location');
            const wrapper = document.getElementById('gym-map-wrapper');
            if (!locInput || !wrapper) return;

            const location = locInput.value.trim();
            if (!location) {
                wrapper.innerHTML = `<p class="small-text" style="padding:8px; color:#c00;">Please enter your area or postcode.</p>`;
                return;
            }

            const q = encodeURIComponent(`gym near ${location}`);
            const src = `https://www.google.com/maps?q=${q}&output=embed`;

            wrapper.innerHTML = `
                <iframe
                    loading="lazy"
                    referrerpolicy="no-referrer-when-downgrade"
                    src="${src}">
                </iframe>
            `;
        });
    }

    // Initial insights
    updateInsights();
});
