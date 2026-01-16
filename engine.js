import topics from './topics.js';

// --- STATE MANAGEMENT ---
let currentData = [];
let currentSetData = [];
let currentSetIndex = 0;
let currentQuestionIndex = 0;
let userAnswers = {}; // { qIndex: 'a' }
let timeTotal = 0;
let timeRemaining = 0;
let timerInterval;
let isReviewMode = false;

// --- DOM ELEMENTS ---
const screens = {
    dashboard: document.getElementById('dashboard-screen'),
    setup: document.getElementById('setup-screen'),
    test: document.getElementById('test-screen'),
    result: document.getElementById('result-screen')
};

// --- INITIALIZATION ---
window.addEventListener('DOMContentLoaded', () => {
    loadTopics();
});

function switchScreen(screenName) {
    Object.values(screens).forEach(s => s.classList.add('hidden'));
    screens[screenName].classList.remove('hidden');
}

// --- 1. DASHBOARD LOGIC ---
function loadTopics() {
    const grid = document.getElementById('topic-grid');
    grid.innerHTML = '';
    
    topics.forEach(topic => {
        const card = document.createElement('div');
        card.className = 'topic-card';
        card.innerHTML = `<h3>${topic.name}</h3><p>CLICK TO LOAD</p>`;
        card.onclick = () => loadModuleData(topic);
        grid.appendChild(card);
    });
}

async function loadModuleData(topic) {
    try {
        // Dynamic import of the data file
        const module = await import(`./${topic.folder}/data.js`);
        currentData = module.default;
        
        // Prepare Setup Screen
        const setSelector = document.getElementById('set-selector');
        setSelector.innerHTML = '';
        
        // Create Sets of 50
        const totalSets = Math.ceil(currentData.length / 50);
        for(let i=0; i<totalSets; i++) {
            const start = i * 50 + 1;
            const end = Math.min((i + 1) * 50, currentData.length);
            const opt = document.createElement('option');
            opt.value = i;
            opt.innerText = `Set ${i+1} (Q.${start} - Q.${end})`;
            setSelector.appendChild(opt);
        }
        
        switchScreen('setup');
    } catch (e) {
        alert("Error loading data file. Make sure file structure is correct.\n" + e.message);
    }
}

// --- 2. SETUP LOGIC ---
window.startTest = function() {
    const setIndex = parseInt(document.getElementById('set-selector').value);
    const minutes = parseInt(document.getElementById('custom-timer').value);
    
    // Slice data for the specific set
    const start = setIndex * 50;
    const end = start + 50;
    currentSetData = currentData.slice(start, end);
    
    // Reset State
    currentQuestionIndex = 0;
    userAnswers = {};
    isReviewMode = false;
    timeTotal = minutes * 60;
    timeRemaining = timeTotal;
    
    // UI Setup
    generatePalette();
    loadQuestion(0);
    startTimer();
    switchScreen('test');
}

// --- 3. TEST LOGIC ---
function startTimer() {
    clearInterval(timerInterval);
    const display = document.getElementById('time-display');
    
    timerInterval = setInterval(() => {
        if(timeRemaining <= 0) {
            submitTest();
            return;
        }
        timeRemaining--;
        const m = Math.floor(timeRemaining / 60).toString().padStart(2, '0');
        const s = (timeRemaining % 60).toString().padStart(2, '0');
        display.innerText = `${m}:${s}`;
        
        // Panic mode visual
        if(timeRemaining < 60) display.style.color = 'var(--neon-pink)';
        else display.style.color = 'var(--neon-green)';
    }, 1000);
}

window.pauseTest = function() {
    alert("SYSTEM_PAUSED. Click OK to Resume.");
}

function generatePalette() {
    const palette = document.getElementById('q-palette');
    palette.innerHTML = '';
    currentSetData.forEach((_, idx) => {
        const btn = document.createElement('div');
        btn.className = 'p-btn';
        btn.innerText = idx + 1;
        btn.id = `p-btn-${idx}`;
        btn.onclick = () => loadQuestion(idx);
        palette.appendChild(btn);
    });
}

function loadQuestion(index) {
    // Boundary check
    if(index < 0 || index >= currentSetData.length) return;
    
    currentQuestionIndex = index;
    const q = currentSetData[index];
    
    // Update UI
    document.getElementById('q-number').innerText = `${q.questionNo} (Set Index: ${index + 1})`;
    document.getElementById('question-text').innerText = q.question;
    
    // Options
    const optContainer = document.getElementById('options-container');
    optContainer.innerHTML = '';
    
    Object.keys(q.options).forEach(key => {
        const optDiv = document.createElement('div');
        optDiv.className = 'option-box';
        optDiv.innerHTML = `<b>(${key})</b> ${q.options[key]}`;
        
        // State Styling
        if (userAnswers[index] === key) {
            optDiv.classList.add('selected');
        }
        
        // Review Mode Styling
        if (isReviewMode) {
            if (key === q.correctAnswer) optDiv.classList.add('correct'); // Show correct
            if (userAnswers[index] === key && key !== q.correctAnswer) optDiv.classList.add('wrong'); // Show user wrong
        } else {
            // Click Handler (Only in test mode)
            optDiv.onclick = () => selectOption(index, key);
        }
        
        optContainer.appendChild(optDiv);
    });
    
    // Review Explanation
    if(isReviewMode) {
        let expDiv = document.createElement('div');
        expDiv.style.marginTop = "20px";
        expDiv.style.padding = "15px";
        expDiv.style.border = "1px solid var(--neon-green)";
        expDiv.style.color = "var(--neon-green)";
        expDiv.innerHTML = `<strong>EXPLANATION:</strong><br>${q.explanation}`;
        optContainer.appendChild(expDiv);
    }

    // Palette Update
    updatePaletteUI();
}

function selectOption(qIdx, optKey) {
    userAnswers[qIdx] = optKey;
    loadQuestion(qIdx); // Re-render to show selection
}

window.clearResponse = function() {
    delete userAnswers[currentQuestionIndex];
    loadQuestion(currentQuestionIndex);
}

window.prevQuestion = () => loadQuestion(currentQuestionIndex - 1);
window.nextQuestion = () => loadQuestion(currentQuestionIndex + 1);

function updatePaletteUI() {
    // Reset all
    document.querySelectorAll('.p-btn').forEach(b => b.className = 'p-btn');
    
    // Mark answered
    Object.keys(userAnswers).forEach(idx => {
        const btn = document.getElementById(`p-btn-${idx}`);
        if(btn) btn.classList.add('answered');
    });
    
    // Mark active
    const activeBtn = document.getElementById(`p-btn-${currentQuestionIndex}`);
    if(activeBtn) activeBtn.classList.add('active');
}

// --- 4. SUBMIT & RESULT ---
window.submitTest = function() {
    if(!isReviewMode && !confirm("CONFIRM SUBMISSION?")) return;
    
    clearInterval(timerInterval);
    
    // Calculate Score
    let correct = 0;
    let wrong = 0;
    let attempted = Object.keys(userAnswers).length;
    
    currentSetData.forEach((q, idx) => {
        if(userAnswers[idx]) {
            if(userAnswers[idx] === q.correctAnswer) correct++;
            else wrong++;
        }
    });
    
    const score = (correct * 2) - (wrong * 0.5);
    const accuracy = attempted === 0 ? 0 : ((correct / attempted) * 100).toFixed(2);
    
    document.getElementById('final-score').innerText = score;
    document.getElementById('final-accuracy').innerText = accuracy + '%';
    document.getElementById('final-attempted').innerText = attempted;
    
    switchScreen('result');
}

window.reviewSolutions = function() {
    isReviewMode = true;
    currentQuestionIndex = 0;
    switchScreen('test'); // Go back to test screen but in read-only mode
    loadQuestion(0);
}

// --- 5. REPORT GENERATION ---
window.downloadReport = function() {
    let content = "CYBER_MOCK REPORT\n=================\n";
    content += `Date: ${new Date().toLocaleString()}\n`;
    content += `Score: ${document.getElementById('final-score').innerText}\n\n`;
    content += "DETAILED ANALYSIS:\n------------------\n";
    
    currentSetData.forEach((q, idx) => {
        const uAns = userAnswers[idx] || "Not Attempted";
        const status = uAns === q.correctAnswer ? "CORRECT" : (uAns === "Not Attempted" ? "SKIPPED" : "WRONG");
        
        content += `Q${idx+1} (${q.questionNo}): ${status}\n`;
        content += `Question: ${q.question}\n`;
        content += `Your Answer: ${uAns} | Correct Answer: ${q.correctAnswer}\n`;
        content += `Explanation: ${q.explanation}\n\n`;
    });
    
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Mock_Report_${Date.now()}.txt`;
    a.click();
}

window.goHome = function() {
    location.reload();
}