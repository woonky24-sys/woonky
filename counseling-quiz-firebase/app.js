import { firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import {
  getFirestore, collection, addDoc, onSnapshot, query, orderBy, limit
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

(function () {
  "use strict";

  // ---------------- Firebase bootstrap ----------------
  var firebaseReady = false;
  var db = null;
  try {
    if (!firebaseConfig || firebaseConfig.apiKey === "YOUR_API_KEY") {
      console.warn("firebase-config.js의 값을 아직 채우지 않았습니다. 결과 공유가 동작하지 않습니다.");
    } else {
      var app = initializeApp(firebaseConfig);
      db = getFirestore(app);
      firebaseReady = true;
    }
  } catch (e) {
    console.error("Firebase 초기화 실패:", e);
  }

  // ---------------- PIN gate (client-side screen lock only) ----------------
  // 이 해시는 대시보드 "화면"을 잠그는 용도입니다. Firestore 서버 접근 자체를
  // 막는 것이 아니므로, 실제 데이터 접근 제어는 firestore.rules에서 관리하세요.
  var PIN_HASH = "6c77b607e17df16d31c46c746a36328056fc8d153b71370ed1a56d4c0700238e";

  var GRADES = [
    {min:4, code:"S", title:"인지행동의 대가", emoji:"🧠✨", color:"var(--grade-s)",
      desc:"네 문항 모두 정확합니다. 핵심 개념을 완전히 통합하고 계십니다."},
    {min:3, code:"A", title:"통찰력 있는 수련생", emoji:"🎓", color:"var(--grade-a)",
      desc:"대부분의 개념을 정확히 이해하고 계십니다. 조금만 더 다지면 완성입니다."},
    {min:2, code:"B", title:"성장 중인 새싹 상담사", emoji:"🌱", color:"var(--grade-b)",
      desc:"기본기는 갖췄습니다. 헷갈렸던 개념만 다시 살펴보세요."},
    {min:1, code:"C", title:"복습이 필요한 시점", emoji:"📚", color:"var(--grade-c)",
      desc:"핵심 개념의 정리가 조금 더 필요합니다. 해설을 꼭 확인해 보세요."},
    {min:0, code:"D", title:"자유연상 중", emoji:"🌀", color:"var(--grade-d)",
      desc:"처음부터 차근차근 다시 살펴보시길 권합니다. 다음엔 분명 나아질 것입니다."}
  ];
  function gradeFor(score){
    for (var i=0;i<GRADES.length;i++){ if (score >= GRADES[i].min) return GRADES[i]; }
    return GRADES[GRADES.length-1];
  }

  function norm(s){ return (s||"").trim().replace(/\s+/g,""); }
  function oneOf(val, list){ var n=norm(val); return list.indexOf(n) !== -1; }

  var QUESTIONS = [
    {
      id:"q1", label:"문항 01", kind:"mc",
      check: function(v){ return v === "2"; },
      correctText: "② 환경적 사건에 대해 자신도 인식하지 못한 채 표층적으로 떠오르는 생각으로, 어린 시절 형성된 핵심 신념이 자동 적용된 것이다",
      explain: "자동적 사고는 핵심 신념(core belief)이 중간 신념을 거쳐 특정 상황에서 자동으로 표출되는 표층적 인지로, Ellis의 '비합리적 신념'과 구분되는 Beck 고유의 개념입니다.",
      answerText: function(v){ return v ? ("선택한 답: " + v + "번") : "미응답"; }
    },
    {
      id:"q2", label:"문항 02", kind:"mc",
      check: function(v){ return v === "4"; },
      correctText: "④ 변동 비율 강화",
      explain: "변동 비율 강화는 평균 횟수를 기준으로 불규칙하게 강화가 제공되어 예측이 불가능하므로, 네 가지 강화계획 중 소거에 가장 강한 저항성을 보입니다.",
      answerText: function(v){ return v ? ("선택한 답: " + v + "번") : "미응답"; }
    },
    {
      id:"q3", label:"문항 03", kind:"blank",
      check: function(v){ return oneOf(v.a, ["억압"]) && oneOf(v.b, ["부인","부정"]); },
      correctText: "(A) 억압, (B) 부인(또는 부정)",
      explain: "억압은 무의식 영역에서 불쾌한 충동·기억을 눌러두는 기제이며, 부인(부정)은 의식 수준에서 고통스러운 사실 자체를 인정하지 않는 기제입니다.",
      answerText: function(v){ return "입력한 답: (A) " + (v.a || "미응답") + " / (B) " + (v.b || "미응답"); }
    },
    {
      id:"q4", label:"문항 04", kind:"blank",
      check: function(v){ return oneOf(v.a, ["정신분석","정신분석상담","정신분석치료"]) && oneOf(v.b, ["해결중심상담","해결중심단기상담"]); },
      correctText: "(A) 정신분석(상담), (B) 해결중심상담(또는 해결중심단기상담)",
      explain: "정신분석은 과거 문제의 원인을 탐색·해석하는 데 중점을 두며, 해결중심상담은 내담자를 삶의 전문가로 보고 강점과 해결책에 초점을 맞추는 협력자 역할을 강조합니다.",
      answerText: function(v){ return "입력한 답: (A) " + (v.a || "미응답") + " / (B) " + (v.b || "미응답"); }
    }
  ];

  var state = { dashUnlocked:false, subscribed:false, unsub:null, pin:"" };

  function $(sel, root){ return (root||document).querySelector(sel); }
  function $all(sel, root){ return Array.prototype.slice.call((root||document).querySelectorAll(sel)); }

  /* ---------------- tabs ---------------- */
  var tabQuiz = $("#tabQuiz"), tabDash = $("#tabDash");
  var quizView = $("#quizView"), dashView = $("#dashView");

  function showQuiz(){
    tabQuiz.classList.add("active"); tabDash.classList.remove("active");
    quizView.hidden = false; dashView.hidden = true;
  }
  function showDash(){
    tabQuiz.classList.remove("active"); tabDash.classList.add("active");
    quizView.hidden = true; dashView.hidden = false;
    if (state.dashUnlocked) { unlockDashboardUI(); } else { $("#dashLock").hidden = false; $("#dashContent").hidden = true; }
  }
  tabQuiz.addEventListener("click", showQuiz);
  tabDash.addEventListener("click", showDash);
  $("#goDashFromResult").addEventListener("click", showDash);

  try {
    if (sessionStorage.getItem("qlab_dash_unlocked") === "1") state.dashUnlocked = true;
  } catch(e) {}

  /* ---------------- form progress + selection styling ---------------- */
  $all(".opt input[type=radio]").forEach(function(inp){
    inp.addEventListener("change", function(){
      $all(".opt", inp.closest(".options")).forEach(function(o){ o.classList.remove("selected"); });
      inp.closest(".opt").classList.add("selected");
      updateProgress();
    });
  });
  ["nameInput","q3a","q3b","q4a","q4b"].forEach(function(id){
    $("#"+id).addEventListener("input", updateProgress);
  });

  function currentAnswers(){
    var q1 = (document.querySelector('input[name="q1"]:checked')||{}).value || "";
    var q2 = (document.querySelector('input[name="q2"]:checked')||{}).value || "";
    return {
      name: $("#nameInput").value.trim(),
      q1: q1, q2: q2,
      q3: { a: $("#q3a").value, b: $("#q3b").value },
      q4: { a: $("#q4a").value, b: $("#q4b").value }
    };
  }

  function updateProgress(){
    var a = currentAnswers();
    var done = 0;
    if (a.name) done++;
    if (a.q1) done++;
    if (a.q2) done++;
    if (norm(a.q3.a) && norm(a.q3.b)) done++;
    if (norm(a.q4.a) && norm(a.q4.b)) done++;
    $("#progressLabel").textContent = done + " / 5 입력 완료";
    $("#progressFill").style.width = (done/5*100) + "%";
  }
  updateProgress();

  if (firebaseReady) {
    $("#syncNote").textContent = "제출 시 결과가 결과 대시보드에 실시간으로 공유됩니다.";
  } else {
    $("#syncNote").className = "note warn";
    $("#syncNote").textContent = "Firebase 설정이 완료되지 않아, 이 결과는 대시보드에 공유되지 않습니다. (firebase-config.js 확인)";
  }

  /* ---------------- submit / grading ---------------- */
  $("#submitBtn").addEventListener("click", function(){
    var a = currentAnswers();
    var missing = [];
    $all(".qcard").forEach(function(c){ c.classList.remove("invalid"); });
    $("#nameInput").classList.remove("invalid");

    if (!a.name) { missing.push("이름/별명"); $("#nameInput").classList.add("invalid"); }
    if (!a.q1) { missing.push("문항 01"); $('.qcard[data-q="1"]').classList.add("invalid"); }
    if (!a.q2) { missing.push("문항 02"); $('.qcard[data-q="2"]').classList.add("invalid"); }
    if (!norm(a.q3.a) || !norm(a.q3.b)) { missing.push("문항 03"); $('.qcard[data-q="3"]').classList.add("invalid"); }
    if (!norm(a.q4.a) || !norm(a.q4.b)) { missing.push("문항 04"); $('.qcard[data-q="4"]').classList.add("invalid"); }

    var errBox = $("#formError");
    if (missing.length) {
      errBox.hidden = false;
      errBox.textContent = "다음 항목을 확인해 주세요: " + missing.join(", ");
      document.querySelector(".invalid").scrollIntoView({behavior:"smooth", block:"center"});
      return;
    }
    errBox.hidden = true;

    var rawAnswers = { q1:a.q1, q2:a.q2, q3:a.q3, q4:a.q4 };
    var flags = QUESTIONS.map(function(q){ return q.check(rawAnswers[q.id]); });
    var score = flags.filter(Boolean).length;
    var grade = gradeFor(score);

    renderResult(a.name, rawAnswers, flags, score, grade);

    submitBtnLock(true);
    saveResult({
      name: a.name,
      score: score,
      gradeCode: grade.code,
      answers: { q1:a.q1, q2:a.q2, q3a:a.q3.a, q3b:a.q3.b, q4a:a.q4.a, q4b:a.q4.b },
      submittedAt: Date.now()
    }).then(function(res){
      var note = $("#resSyncNote");
      if (res.ok) {
        note.className = "note";
        note.textContent = "✓ 결과가 대시보드에 공유되었습니다.";
      } else if (res.reason === "unavailable") {
        note.className = "note warn";
        note.textContent = "Firebase 설정이 완료되지 않아 이 결과는 대시보드에 반영되지 않습니다.";
      } else {
        note.className = "note warn";
        note.textContent = "결과 저장 중 문제가 발생했습니다. 네트워크 상태를 확인하고 다시 시도해 주세요.";
      }
      submitBtnLock(false);
    });
  });

  function submitBtnLock(locked){
    $("#submitBtn").disabled = locked;
  }

  function renderResult(name, rawAnswers, flags, score, grade){
    $("#formSection").hidden = true;
    $("#resultSection").hidden = false;
    $("#resGradeLetter").textContent = grade.code;
    $("#resGradeLetter").style.background = "linear-gradient(155deg, " + grade.color + ", var(--accent-strong))";
    $("#resGradeTitle").textContent = grade.emoji + " " + grade.title + " (" + grade.code + "등급)";
    $("#resScore").textContent = name + "님 · " + score + " / 4 정답";
    $("#resDesc").textContent = grade.desc;
    $("#resSyncNote").className = "note";
    $("#resSyncNote").textContent = "결과를 저장하는 중입니다…";

    var list = $("#reviewList");
    list.innerHTML = "";
    QUESTIONS.forEach(function(q, i){
      var ok = flags[i];
      var row = document.createElement("div");
      row.className = "review-item";
      row.innerHTML =
        '<div class="review-mark ' + (ok?"ok":"no") + '">' + (ok?"✓":"✕") + '</div>' +
        '<div class="review-body">' +
          '<div class="rq">' + q.label + (ok ? " · 정답" : " · 오답") + '</div>' +
          '<div class="ra' + (ok?" correct":"") + '"><span class="' + (ok?"":"yours") + '">' + escapeHtml(q.answerText(rawAnswers[q.id])) + '</span></div>' +
          '<div class="ra">정답: ' + escapeHtml(q.correctText) + '</div>' +
          '<div class="rex">' + escapeHtml(q.explain) + '</div>' +
        '</div>';
      list.appendChild(row);
    });
  }

  function escapeHtml(s){
    return String(s).replace(/[&<>"']/g, function(c){
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }

  $("#retryBtn").addEventListener("click", function(){
    $("#resultSection").hidden = true;
    $("#formSection").hidden = false;
    $all('input[type="radio"]').forEach(function(r){ r.checked = false; });
    $all(".opt").forEach(function(o){ o.classList.remove("selected"); });
    ["q3a","q3b","q4a","q4b"].forEach(function(id){ $("#"+id).value = ""; });
    $all(".qcard").forEach(function(c){ c.classList.remove("invalid"); });
    updateProgress();
    window.scrollTo({top:0, behavior:"smooth"});
  });

  /* ---------------- Firestore write ---------------- */
  function saveResult(record){
    if (!firebaseReady || !db) return Promise.resolve({ok:false, reason:"unavailable"});
    return addDoc(collection(db, "submissions"), record).then(function(){
      return {ok:true};
    }).catch(function(e){
      console.error("결과 저장 실패:", e);
      return {ok:false, reason: (e && e.code) || "error"};
    });
  }

  /* ---------------- dashboard lock ---------------- */
  function sha256Hex(str){
    var enc = new TextEncoder().encode(str);
    return crypto.subtle.digest("SHA-256", enc).then(function(buf){
      return Array.prototype.map.call(new Uint8Array(buf), function(b){
        return b.toString(16).padStart(2,"0");
      }).join("");
    });
  }

  function renderPinDots(){
    $all(".pin-dot").forEach(function(dot, i){
      dot.classList.toggle("filled", i < state.pin.length);
    });
  }

  $("#keypad").addEventListener("click", function(e){
    var btn = e.target.closest("button[data-k]");
    if (!btn) return;
    var k = btn.getAttribute("data-k");
    $("#pinError").hidden = true;
    if (k === "clear") { state.pin = ""; }
    else if (k === "back") { state.pin = state.pin.slice(0,-1); }
    else if (state.pin.length < 4) { state.pin += k; }
    renderPinDots();
    if (state.pin.length === 4) {
      sha256Hex(state.pin).then(function(hex){
        if (hex === PIN_HASH) {
          state.dashUnlocked = true;
          try { sessionStorage.setItem("qlab_dash_unlocked","1"); } catch(e){}
          unlockDashboardUI();
        } else {
          $("#pinError").hidden = false;
          var card = $("#dashLock .lock-wrap");
          card.classList.add("shake");
          setTimeout(function(){ card.classList.remove("shake"); state.pin=""; renderPinDots(); }, 320);
        }
      });
    }
  });

  function unlockDashboardUI(){
    $("#dashLock").hidden = true;
    $("#dashContent").hidden = false;
    state.pin = ""; renderPinDots();
    if (!state.subscribed) subscribeResults();
  }

  $("#relockBtn").addEventListener("click", function(){
    state.dashUnlocked = false;
    try { sessionStorage.removeItem("qlab_dash_unlocked"); } catch(e){}
    if (state.unsub) { state.unsub(); state.unsub = null; state.subscribed = false; }
    $("#dashLock").hidden = false;
    $("#dashContent").hidden = true;
  });

  /* ---------------- dashboard data ---------------- */
  function subscribeResults(){
    if (!firebaseReady || !db) {
      var note = document.createElement("div");
      note.className = "note warn";
      note.textContent = "Firebase 설정이 완료되지 않아 데이터를 표시할 수 없습니다. (firebase-config.js 확인)";
      $("#dashContent").prepend(note);
      renderDashboard([]);
      return;
    }
    state.subscribed = true;
    var q = query(collection(db, "submissions"), orderBy("submittedAt", "desc"), limit(500));
    state.unsub = onSnapshot(q, function(snap){
      renderDashboard(snap.docs.map(function(d){ return d.data(); }));
    }, function(err){
      console.error("결과 구독 실패:", err);
      renderDashboard([]);
    });
  }

  var GRADE_ORDER = ["S","A","B","C","D"];
  function gradeColorVar(code){ return "var(--grade-" + code.toLowerCase() + ")"; }

  function renderDashboard(records){
    var total = records.length;
    var sum = 0, perfect = 0, mostRecent = 0;
    var counts = {S:0,A:0,B:0,C:0,D:0};
    records.forEach(function(r){
      sum += (typeof r.score === "number" ? r.score : 0);
      if (r.gradeCode === "S") perfect++;
      if (counts.hasOwnProperty(r.gradeCode)) counts[r.gradeCode]++;
      if (r.submittedAt > mostRecent) mostRecent = r.submittedAt;
    });

    $("#statTotal").textContent = total;
    $("#statAvg").textContent = total ? (sum/total).toFixed(1) + " / 4" : "–";
    $("#statPerfect").textContent = perfect;
    $("#statRecent").textContent = mostRecent ? new Date(mostRecent).toLocaleString("ko-KR", {month:"numeric", day:"numeric", hour:"2-digit", minute:"2-digit"}) : "–";

    var maxCount = Math.max(1, counts.S, counts.A, counts.B, counts.C, counts.D);
    var barsHtml = GRADE_ORDER.map(function(code){
      var c = counts[code];
      var pct = (c/maxCount*100);
      return '<div class="bar-row">' +
        '<span class="bar-tag" style="color:' + gradeColorVar(code) + '">' + code + '</span>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%;background:' + gradeColorVar(code) + '"></div></div>' +
        '<span class="bar-count">' + c + '</span>' +
      '</div>';
    }).join("");
    $("#gradeBars").innerHTML = barsHtml;

    var sorted = records.slice().sort(function(a,b){
      if (b.score !== a.score) return b.score - a.score;
      return (b.submittedAt||0) - (a.submittedAt||0);
    });
    var body = $("#resultsBody");
    body.innerHTML = sorted.map(function(r){
      var t = r.submittedAt ? new Date(r.submittedAt).toLocaleString("ko-KR", {month:"numeric", day:"numeric", hour:"2-digit", minute:"2-digit"}) : "–";
      return "<tr>" +
        "<td>" + escapeHtml(r.name || "익명") + "</td>" +
        '<td class="num">' + (typeof r.score === "number" ? r.score : "–") + " / 4</td>" +
        '<td><span class="grade-chip" style="background:' + gradeColorVar(r.gradeCode||"D") + '">' + (r.gradeCode||"–") + "</span></td>" +
        "<td>" + t + "</td>" +
      "</tr>";
    }).join("");
    $("#tableEmpty").hidden = sorted.length > 0;
  }
})();
