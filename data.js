// 중학교 2학년 과학 5단원 '동물과 에너지' - 영양소 & 검출 실험 데이터베이스

const NUTRIENT_INFO = {
    carbohydrate_starch: {
        id: "carbohydrate_starch",
        name: "녹말 (탄수화물)",
        type: "주영양소",
        function: "주요 에너지원 (4 kcal/g)",
        reagent: "아이오딘-아이오딘화 칼륨 용액",
        reagentColorBefore: "갈색 (연한 노란색)",
        reagentColorAfter: "청람색",
        reagentColorHex: "#1a2a6c",
        heatRequired: false,
        hint: "밥, 빵, 감자 등에 많이 들어있고 아이오딘 용액과 반응하여 청람색으로 변합니다."
    },
    carbohydrate_sugar: {
        id: "carbohydrate_sugar",
        name: "당분 (포도당/탄수화물)",
        type: "주영양소",
        function: "빠르게 흡수되는 에너지원 (4 kcal/g)",
        reagent: "베네딕트 용액",
        reagentColorBefore: "파란색",
        reagentColorAfter: "황록색 ~ 적갈색",
        reagentColorHex: "#d35400",
        heatRequired: true,
        hint: "과일, 이온음료 등에 들어있으며 베네딕트 용액을 넣고 '가열'해야 황록색/적갈색으로 변합니다."
    },
    protein: {
        id: "protein",
        name: "단백질",
        type: "주영양소",
        function: "몸의 구성 성분 (근육, 효소 등), 에너지원 (4 kcal/g)",
        reagent: "뷰렛 용액 (5% NaOH + 1% CuSO₄)",
        reagentColorBefore: "연한 파란색",
        reagentColorAfter: "보라색",
        reagentColorHex: "#8e44ad",
        heatRequired: false,
        hint: "달걀 흰자, 고기, 두부 등에 많으며 뷰렛 용액과 반응하여 보라색으로 변합니다."
    },
    fat: {
        id: "fat",
        name: "지방",
        type: "주영양소",
        function: "몸 구성 및 체온 유지, 효율적인 에너지 저장 (9 kcal/g)",
        reagent: "수단 Ⅲ 용액",
        reagentColorBefore: "선홍색",
        reagentColorAfter: "적황색 (붉은 주황색)",
        reagentColorHex: "#e67e22",
        heatRequired: false,
        hint: "식용유, 버터, 삼겹살 등에 많으며 수단 III 용액과 반응하여 적황색층을 이룹니다."
    },
    minerals: {
        id: "minerals",
        name: "무기질 (칼슘, 철분 등)",
        type: "부영양소",
        function: "뼈, 이, 혈액 구성 및 몸의 기능 조절",
        reagent: "직접 에너지원은 아님",
        reagentColorBefore: "-",
        reagentColorAfter: "-",
        heatRequired: false,
        hint: "우유, 멸치, 시금치 등에 풍부하며 몸의 구성 성분이 됩니다."
    },
    vitamins: {
        id: "vitamins",
        name: "비타민",
        type: "부영양소",
        function: "몸의 기능 조절 (에너지원 X, 적은 양으로 필수적인 작용)",
        reagent: "직접 에너지원은 아님",
        reagentColorBefore: "-",
        reagentColorAfter: "-",
        heatRequired: false,
        hint: "과일과 채소에 많으며 결핍 시 다양한 결핍증(야맹증, 괴혈병 등)이 발생합니다."
    },
    water: {
        id: "water",
        name: "물",
        type: "부영양소",
        function: "우리 몸의 약 66% 차지, 물질 수송 및 체온 조절",
        reagent: "-",
        reagentColorBefore: "-",
        reagentColorAfter: "-",
        heatRequired: false,
        hint: "체온을 유지하고 노폐물 배설 및 영양소 운반에 가장 중요한 역할을 합니다."
    }
};

const SAMPLE_FOODS = [
    {
        id: "food_bibimbap",
        name: "영양 비빔밥",
        category: "점심",
        image: "https://images.unsplash.com/photo-1553163147-622ab57be1c7?auto=format&fit=crop&w=600&q=80",
        description: "밥(녹말), 계란/고기(단백질), 참기름(지방), 채소(비타민, 무기질)가 들어간 조화로운 균형 식단",
        nutrients: { starch: 45, sugar: 5, protein: 25, fat: 15, minerals: 5, vitamins: 5 },
        mainNutrients: ["carbohydrate_starch", "protein", "fat", "vitamins"],
        detectionExpectations: {
            carbohydrate_starch: { react: true, color: "청람색", reagent: "아이오딘-아이오딘화 칼륨 용액" },
            carbohydrate_sugar: { react: true, color: "연한 황록색", reagent: "베네딕트 용액+가열" },
            protein: { react: true, color: "보라색", reagent: "뷰렛 용액" },
            fat: { react: true, color: "적황색", reagent: "수단 Ⅲ 용액" }
        }
    },
    {
        id: "food_tteokbokki",
        name: "매콤 떡볶이와 튀김",
        category: "간식",
        image: "https://images.unsplash.com/photo-1627308595229-7830a5c91f9f?auto=format&fit=crop&w=600&q=80",
        description: "떡(녹말)과 양념(당분), 튀김(지방) 비율이 높은 탄수화물 중심 식단",
        nutrients: { starch: 60, sugar: 20, protein: 8, fat: 12, minerals: 0, vitamins: 0 },
        mainNutrients: ["carbohydrate_starch", "carbohydrate_sugar", "fat"],
        detectionExpectations: {
            carbohydrate_starch: { react: true, color: "진한 청람색", reagent: "아이오딘-아이오딘화 칼륨 용액" },
            carbohydrate_sugar: { react: true, color: "진한 붉은색", reagent: "베네딕트 용액+가열" },
            protein: { react: false, color: "변화없음(연파랑)", reagent: "뷰렛 용액" },
            fat: { react: true, color: "선명한 적황색", reagent: "수단 Ⅲ 용액" }
        }
    },
    {
        id: "food_samgyeopsal",
        name: "노릇노릇 삼겹살 구이",
        category: "저녁",
        image: "https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80",
        description: "단백질과 지방이 풍부하여 근육 형성과 에너지 저장에 유리함",
        nutrients: { starch: 2, sugar: 1, protein: 45, fat: 50, minerals: 2, vitamins: 0 },
        mainNutrients: ["protein", "fat"],
        detectionExpectations: {
            carbohydrate_starch: { react: false, color: "변화없음(갈색)", reagent: "아이오딘-아이오딘화 칼륨 용액" },
            carbohydrate_sugar: { react: false, color: "변화없음(파란색)", reagent: "베네딕트 용액+가열" },
            protein: { react: true, color: "진한 보라색", reagent: "뷰렛 용액" },
            fat: { react: true, color: "진한 적황색", reagent: "수단 Ⅲ 용액" }
        }
    },
    {
        id: "food_egg_toast",
        name: "계란 프렌치 토스트 & 우유",
        category: "아침",
        image: "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=600&q=80",
        description: "식빵(녹말), 계란(단백질), 우유(칼슘/무기질, 단백질, 당분)가 들어간 아침 식단",
        nutrients: { starch: 35, sugar: 15, protein: 25, fat: 15, minerals: 10, vitamins: 0 },
        mainNutrients: ["carbohydrate_starch", "protein", "minerals"],
        detectionExpectations: {
            carbohydrate_starch: { react: true, color: "청람색", reagent: "아이오딘-아이오딘화 칼륨 용액" },
            carbohydrate_sugar: { react: true, color: "황록색", reagent: "베네딕트 용액+가열" },
            protein: { react: true, color: "보라색", reagent: "뷰렛 용액" },
            fat: { react: true, color: "연한 적황색", reagent: "수단 Ⅲ 용액" }
        }
    },
    {
        id: "food_apple_salad",
        name: "상큼 사과 샐러드",
        category: "간식",
        image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=600&q=80",
        description: "비타민과 수분, 무기질, 당분이 풍부한 신선한 건강 과일 샐러드",
        nutrients: { starch: 5, sugar: 40, protein: 5, fat: 5, minerals: 15, vitamins: 30 },
        mainNutrients: ["carbohydrate_sugar", "vitamins", "water"],
        detectionExpectations: {
            carbohydrate_starch: { react: false, color: "변화없음(갈색)", reagent: "아이오딘-아이오딘화 칼륨 용액" },
            carbohydrate_sugar: { react: true, color: "주황색 ~ 붉은색", reagent: "베네딕트 용액+가열" },
            protein: { react: false, color: "변화없음(파란색)", reagent: "뷰렛 용액" },
            fat: { react: false, color: "변화없음(선홍색)", reagent: "수단 Ⅲ 용액" }
        }
    }
];

const REAGENTS = [
    {
        id: "reagent_iodine",
        name: "아이오딘-아이오딘화 칼륨 용액",
        target: "carbohydrate_starch",
        targetName: "녹말",
        colorBefore: "갈색/노란색",
        colorAfter: "청람색",
        cssAfterColor: "#1a2a6c",
        heat: false
    },
    {
        id: "reagent_benedict",
        name: "베네딕트 용액",
        target: "carbohydrate_sugar",
        targetName: "당분(포도당)",
        colorBefore: "파란색",
        colorAfter: "황록색 ~ 적갈색",
        cssAfterColor: "#d35400",
        heat: true
    },
    {
        id: "reagent_biuret",
        name: "뷰렛 용액 (5% NaOH + 1% CuSO₄)",
        target: "protein",
        targetName: "단백질",
        colorBefore: "연파란색",
        colorAfter: "보라색",
        cssAfterColor: "#8e44ad",
        heat: false
    },
    {
        id: "reagent_sudan",
        name: "수단 Ⅲ 용액",
        target: "fat",
        targetName: "지방",
        colorBefore: "선홍색",
        colorAfter: "적황색",
        cssAfterColor: "#e67e22",
        heat: false
    }
];
