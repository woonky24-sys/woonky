// ===== NutriLab Application Logic =====

// Global State
const state = {
    xp: 0,
    streak: 0,
    level: 1,
    registeredFoods: [],
    currentQuizFood: null,
    uploadedImage: null
};

// Sound Effect Helper (Web Audio API)
const soundEffects = {
    playSuccess() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
            osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.3); // A5
            gain.gain.setValueAtTime(0.3, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.3);
        } catch (e) {}
    },
    playError() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(220, ctx.currentTime); // A3
            osc.frequency.setValueAtTime(164.81, ctx.currentTime + 0.15); // E3
            gain.gain.setValueAtTime(0.3, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.3);
        } catch (e) {}
    }
};

let reportChartInstance = null;

// Initialization when DOM ready
document.addEventListener('DOMContentLoaded', () => {
    initNavigationTabs();
    initPresetFoods();
    initUploadDropzone();
    initQuizEngine();
    initVirtualLab();
    updateDateDisplay();

    // Default sample food register for instant playability
    addFoodToDailyList(SAMPLE_FOODS[0]);
});

// 1. Navigation Tabs Handling
function initNavigationTabs() {
    const tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));

            tab.classList.add('active');
            const targetTabId = tab.getAttribute('data-tab');
            document.getElementById(targetTabId).classList.add('active');

            // Trigger tab specific refresh logic
            if (targetTabId === 'tab-nutrient-quiz') {
                setupQuizWithCurrentFood();
            } else if (targetTabId === 'tab-report') {
                renderReport();
            }
        });
    });
}

// 2. Tab 1: Food Register & Preset Selectors
function initPresetFoods() {
    const container = document.getElementById('preset-food-list');
    container.innerHTML = '';

    SAMPLE_FOODS.forEach(food => {
        const card = document.createElement('div');
        card.className = 'food-card-thumb';
        card.innerHTML = `
            <img src="${food.image}" alt="${food.name}">
            <div class="food-title">${food.name}</div>
        `;
        card.addEventListener('click', () => {
            triggerScannerAnimation(food.image, food.name, () => {
                addFoodToDailyList(food);
            });
        });
        container.appendChild(card);
    });
}

function initUploadDropzone() {
    const dropzone = document.getElementById('upload-dropzone');
    const fileInput = document.getElementById('food-file-input');
    const btnAdd = document.getElementById('btn-add-food');

    dropzone.addEventListener('click', () => fileInput.click());

    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                state.uploadedImage = event.target.result;
                const nameInput = document.getElementById('input-food-name');
                if (!nameInput.value.trim()) {
                    nameInput.value = file.name.split('.')[0];
                }
                triggerScannerAnimation(state.uploadedImage, nameInput.value || "내가 올린 음식", null);
            };
            reader.readAsDataURL(file);
        }
    });

    btnAdd.addEventListener('click', () => {
        const nameInput = document.getElementById('input-food-name');
        const name = nameInput.value.trim() || "오늘의 맛있 식단";
        const mealType = document.getElementById('select-meal-type').value;

        const customFood = {
            id: 'custom_' + Date.now(),
            name: name,
            category: mealType,
            image: state.uploadedImage || SAMPLE_FOODS[0].image,
            description: `학생이 선택/업로드한 ${name} 식단`,
            nutrients: { starch: 40, sugar: 15, protein: 25, fat: 20, minerals: 5, vitamins: 5 },
            mainNutrients: ["carbohydrate_starch", "protein", "fat"],
            detectionExpectations: {
                carbohydrate_starch: { react: true, color: "청람색", reagent: "아이오딘-아이오딘화 칼륨 용액" },
                carbohydrate_sugar: { react: true, color: "황록색", reagent: "베네딕트 용액+가열" },
                protein: { react: true, color: "보라색", reagent: "뷰렛 용액" },
                fat: { react: true, color: "적황색", reagent: "수단 Ⅲ 용액" }
            }
        };

        addFoodToDailyList(customFood);
        nameInput.value = '';
    });
}

function triggerScannerAnimation(imgSrc, title, callback) {
    const previewBox = document.getElementById('scan-preview-box');
    const imgDisplay = document.getElementById('scanned-img-display');
    imgDisplay.src = imgSrc;
    previewBox.style.display = 'block';

    setTimeout(() => {
        if (callback) callback();
    }, 1200);
}

function addFoodToDailyList(food) {
    state.registeredFoods.push(food);
    updateRegisteredFoodsUI();
    state.currentQuizFood = food;

    // Award initial XP for registering
    addXP(10);
}

function updateRegisteredFoodsUI() {
    document.getElementById('registered-count').textContent = state.registeredFoods.length;
    const container = document.getElementById('registered-food-tags');
    container.innerHTML = '';

    state.registeredFoods.forEach(food => {
        const tag = document.createElement('span');
        tag.className = 'badge-grade';
        tag.style.background = 'rgba(16, 185, 129, 0.2)';
        tag.style.color = '#6ee7b7';
        tag.style.borderColor = 'rgba(16, 185, 129, 0.4)';
        tag.style.cursor = 'pointer';
        tag.innerHTML = `<i class="fa-solid fa-check"></i> ${food.name} (${food.category})`;
        tag.addEventListener('click', () => {
            state.currentQuizFood = food;
            document.querySelector('[data-tab="tab-nutrient-quiz"]').click();
        });
        container.appendChild(tag);
    });
}

// 3. Tab 2: Interactive Drag & Drop Quiz Engine
function initQuizEngine() {
    // Registered drag & drop listeners to target slots
    const slots = document.querySelectorAll('.slot-target-box');
    slots.forEach(slot => {
        slot.addEventListener('dragover', (e) => {
            e.preventDefault();
            slot.parentElement.classList.add('drag-over');
        });

        slot.addEventListener('dragleave', () => {
            slot.parentElement.classList.remove('drag-over');
        });

        slot.addEventListener('drop', (e) => {
            e.preventDefault();
            slot.parentElement.classList.remove('drag-over');

            const cardKey = e.dataTransfer.getData('text/plain');
            checkQuizAnswer(slot, cardKey);
        });
    });
}

function setupQuizWithCurrentFood() {
    const food = state.currentQuizFood || SAMPLE_FOODS[0];
    
    document.getElementById('quiz-food-img').src = food.image;
    document.getElementById('quiz-food-cat').textContent = food.category;
    document.getElementById('quiz-food-title').textContent = food.name;
    document.getElementById('quiz-food-desc').textContent = food.description;

    // Reset Slots
    document.querySelectorAll('.slot-item').forEach(slotItem => {
        slotItem.classList.remove('correct', 'incorrect');
        const box = slotItem.querySelector('.slot-target-box');
        box.textContent = "여기에 카드를 드래그하세요";
        box.style.background = 'rgba(15, 23, 42, 0.6)';
    });

    // Set correct answer keys for this food
    const mainKeys = food.mainNutrients || ["carbohydrate_starch", "protein"];
    const slot1 = document.querySelector('[data-slot-type="main_nutrient_1"] .slot-target-box');
    const slot2 = document.querySelector('[data-slot-type="main_nutrient_2"] .slot-target-box');
    const slot3 = document.querySelector('[data-slot-type="reagent_test"] .slot-target-box');

    slot1.setAttribute('data-accept', mainKeys[0] || 'carbohydrate_starch');
    slot2.setAttribute('data-accept', mainKeys[1] || 'protein');
    slot3.setAttribute('data-accept', 'reagent_' + (mainKeys[0] || 'carbohydrate_starch'));

    // Render Draggable Cards
    renderDraggableCards(food);
}

function renderDraggableCards(food) {
    const container = document.getElementById('drag-cards-container');
    container.innerHTML = '';

    // Generate list of draggable cards (mixing nutrients and reagents)
    const cards = [
        { key: "carbohydrate_starch", name: "녹말 (아이오딘 청람색)", icon: "fa-wheat-awn" },
        { key: "carbohydrate_sugar", name: "당분 (베네딕트 황록/붉은색)", icon: "fa-candy-cane" },
        { key: "protein", name: "단백질 (뷰렛 보라색)", icon: "fa-drumstick-bite" },
        { key: "fat", name: "지방 (수단Ⅲ 적황색)", icon: "fa-bacon" },
        { key: "minerals", name: "무기질 (칼슘/철분)", icon: "fa-bone" },
        { key: "vitamins", name: "비타민 (기능 조절)", icon: "fa-apple-whole" },
        { key: "reagent_carbohydrate_starch", name: "🧪 아이오딘 반응 (청람색)", icon: "fa-vial" },
        { key: "reagent_protein", name: "🧪 뷰렛 반응 (보라색)", icon: "fa-vial" },
        { key: "reagent_carbohydrate_sugar", name: "🧪 베네딕트 반응 (적갈색)", icon: "fa-vial" }
    ];

    // Shuffle cards array for fun quiz
    cards.sort(() => Math.random() - 0.5);

    cards.forEach(card => {
        const cardElem = document.createElement('div');
        cardElem.className = 'drag-card';
        cardElem.setAttribute('draggable', 'true');
        cardElem.setAttribute('data-card-key', card.key);
        cardElem.innerHTML = `
            <span><i class="fa-solid ${card.icon}"></i> ${card.name}</span>
            <i class="fa-solid fa-grip-dots-vertical"></i>
        `;

        cardElem.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', card.key);
        });

        container.appendChild(cardElem);
    });
}

function checkQuizAnswer(slotBox, cardKey) {
    const expectedKey = slotBox.getAttribute('data-accept');
    const slotItem = slotBox.parentElement;

    if (cardKey === expectedKey || (expectedKey.startsWith('reagent_') && cardKey.includes(expectedKey.replace('reagent_', '')))) {
        // Correct Answer
        slotItem.classList.remove('incorrect');
        slotItem.classList.add('correct');
        const cardInfo = NUTRIENT_INFO[cardKey] || { name: cardKey };
        slotBox.textContent = cardInfo.name || "정답 맞춤!";
        slotBox.style.background = 'rgba(16, 185, 129, 0.3)';

        soundEffects.playSuccess();
        confetti({ particleCount: 40, spread: 60, origin: { y: 0.6 } });
        addXP(20);
        state.streak++;
        updateScoreDashboard();
    } else {
        // Wrong Answer
        slotItem.classList.add('incorrect');
        soundEffects.playError();
        state.streak = 0;
        updateScoreDashboard();
        setTimeout(() => slotItem.classList.remove('incorrect'), 600);
    }
}

function addXP(amount) {
    state.xp += amount;
    updateScoreDashboard();
}

function updateScoreDashboard() {
    document.getElementById('user-score').textContent = state.xp;
    document.getElementById('streak-count').textContent = state.streak;

    // Calculate level
    if (state.xp >= 150) {
        state.level = 3;
        document.getElementById('level-title').textContent = "🏆 영양 탐구 마스터";
    } else if (state.xp >= 60) {
        state.level = 2;
        document.getElementById('level-title').textContent = "⭐ 숙련 탐구자";
    } else {
        state.level = 1;
        document.getElementById('level-title').textContent = "🌱 탐구 입문자";
    }

    document.getElementById('report-score-display').textContent = `${state.xp} XP (레벨 ${state.level})`;
}

// 4. Tab 3: Virtual Detection Lab
function initVirtualLab() {
    const container = document.getElementById('reagent-select-grid');
    container.innerHTML = '';

    REAGENTS.forEach(reagent => {
        const btn = document.createElement('button');
        btn.className = 'reagent-btn';
        btn.innerHTML = `
            <div class="reagent-title"><i class="fa-solid fa-vial" style="color: ${reagent.cssAfterColor};"></i> ${reagent.name}</div>
            <div class="reagent-sub">타겟: ${reagent.targetName} (${reagent.colorAfter})</div>
        `;
        btn.addEventListener('click', () => {
            triggerReagentReaction(reagent);
        });
        container.appendChild(btn);
    });

    document.getElementById('btn-heat-benedict').addEventListener('click', () => {
        const flame = document.getElementById('flame-sugar');
        const fill = document.getElementById('fill-sugar');
        flame.style.display = 'block';

        setTimeout(() => {
            fill.style.backgroundColor = '#d35400'; // Change to reddish orange
            flame.style.display = 'none';
            soundEffects.playSuccess();
        }, 1500);
    });

    document.getElementById('btn-reset-lab').addEventListener('click', () => {
        document.getElementById('fill-starch').style.backgroundColor = 'rgba(255, 255, 255, 0.2)';
        document.getElementById('fill-sugar').style.backgroundColor = 'rgba(255, 255, 255, 0.2)';
        document.getElementById('fill-protein').style.backgroundColor = 'rgba(255, 255, 255, 0.2)';
        document.getElementById('fill-fat').style.backgroundColor = 'rgba(255, 255, 255, 0.2)';
        document.getElementById('flame-sugar').style.display = 'none';
    });
}

function triggerReagentReaction(reagent) {
    let targetFillId = '';
    if (reagent.target === 'carbohydrate_starch') targetFillId = 'fill-starch';
    else if (reagent.target === 'carbohydrate_sugar') targetFillId = 'fill-sugar';
    else if (reagent.target === 'protein') targetFillId = 'fill-protein';
    else if (reagent.target === 'fat') targetFillId = 'fill-fat';

    if (targetFillId) {
        const fill = document.getElementById(targetFillId);
        if (reagent.heat) {
            // Benedict needs heating notification
            fill.style.backgroundColor = '#3b82f6'; // Initial blue
            alert('베네딕트 용액을 떨어뜨렸습니다! 하단의 [가열하기] 버튼을 눌러 반응을 완성하세요.');
        } else {
            fill.style.backgroundColor = reagent.cssAfterColor;
            soundEffects.playSuccess();
        }
    }
}

// 5. Tab 4: Daily Report & Chart rendering
function renderReport() {
    const tableBody = document.getElementById('report-food-table-body');
    tableBody.innerHTML = '';

    let totalNutrients = { starch: 0, sugar: 0, protein: 0, fat: 0, minerals: 0, vitamins: 0 };

    state.registeredFoods.forEach(food => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><b>${food.category}</b></td>
            <td>${food.name}</td>
            <td>${food.mainNutrients ? food.mainNutrients.map(k => NUTRIENT_INFO[k]?.name || k).join(', ') : '탄수화물, 단백질'}</td>
            <td><span style="color: #10b981; font-weight:700;">주에너지원 (4~9 kcal/g)</span></td>
        `;
        tableBody.appendChild(row);

        // Sum up nutrient ratios
        if (food.nutrients) {
            totalNutrients.starch += food.nutrients.starch || 30;
            totalNutrients.protein += food.nutrients.protein || 30;
            totalNutrients.fat += food.nutrients.fat || 20;
        }
    });

    renderNutrientChart(totalNutrients);
}

function renderNutrientChart(nutrients) {
    const ctx = document.getElementById('reportChart').getContext('2d');
    
    if (reportChartInstance) {
        reportChartInstance.destroy();
    }

    reportChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['탄수화물 (녹말/당분)', '단백질', '지방'],
            datasets: [{
                data: [nutrients.starch || 50, nutrients.protein || 30, nutrients.fat || 20],
                backgroundColor: ['#6366f1', '#8e44ad', '#e67e22'],
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: {
                    position: 'bottom'
                }
            }
        }
    });
}

function updateDateDisplay() {
    const now = new Date();
    const formatted = `${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일`;
    const dateElem = document.getElementById('report-date');
    if (dateElem) dateElem.textContent = formatted;
}
