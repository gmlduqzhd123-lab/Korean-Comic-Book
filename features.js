/* ==========================================================================
   오타 몬스터 우리말 학습만화 뷰어 (100컷) - Wave 3 Modular Features
   Package A (Webtoon Dock, Backup/Sync) + Package B (Home Bookcase, Monster
   Bestiary, Magic Pencil Dictation, Printable Study Sheet, Web Audio SFX) +
   Package C (Speech-Bubble Masks, Drawing PNG Export, Classroom Team Scoreboard
   & Timer, Speech-Bubble Magnifier Loupe)
   ========================================================================== */

(function initOtaFeatures() {
  // ------------------------------------------------------------------------
  // 1. Web Audio SFX Engine (0KB synthesized chimes, default OFF)
  // ------------------------------------------------------------------------
  let audioCtx = null;

  function getAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(ctx, freq, startOffset, duration, type = "sine", peakGain = 0.12) {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playSfx(kind) {
    if (!state.sfxEnabled) return;
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      if (kind === "correct") {
        playTone(ctx, 523.25, 0, 0.14, "triangle", 0.13);
        playTone(ctx, 659.25, 0.1, 0.2, "triangle", 0.14);
      } else if (kind === "wrong") {
        playTone(ctx, 270, 0, 0.14, "sine", 0.1);
        playTone(ctx, 215, 0.12, 0.2, "sine", 0.1);
      } else if (kind === "fanfare") {
        playTone(ctx, 523.25, 0, 0.14, "triangle", 0.13);
        playTone(ctx, 659.25, 0.11, 0.14, "triangle", 0.13);
        playTone(ctx, 783.99, 0.22, 0.16, "triangle", 0.14);
        playTone(ctx, 1046.5, 0.34, 0.36, "triangle", 0.15);
      } else if (kind === "timer") {
        playTone(ctx, 880, 0, 0.16, "sine", 0.15);
        playTone(ctx, 880, 0.22, 0.16, "sine", 0.15);
        playTone(ctx, 1174.66, 0.44, 0.38, "sine", 0.16);
      }
    } catch (e) {}
  }

  // ------------------------------------------------------------------------
  // 2. Webtoon Floating Navigation Dock (#wtFloatDock)
  // ------------------------------------------------------------------------
  function updateWebtoonDock() {
    if (!el.wtFloatDock) return;
    const cut = getCutByNum(state.currentNum);
    const ep = getEpById(cut.ep);
    el.wtDockLabel.textContent = `${ep.label} · ${pad3(cut.num)}컷`;
    el.btnWtDockPrev.disabled = ep.id <= 1;
    el.btnWtDockNext.disabled = ep.id >= EPISODES.length;

    const shouldShow = state.mode === "webtoon" && !state.homeOpen && el.webtoonView.scrollTop > 220;
    el.wtFloatDock.classList.toggle("show", shouldShow);
  }

  el.webtoonView.addEventListener("scroll", updateWebtoonDock, { passive: true });

  el.btnWtDockPrev.addEventListener("click", () => {
    const curEp = getCutByNum(state.currentNum).ep;
    if (curEp > 1) goToCut(getEpById(curEp - 1).start);
  });

  el.btnWtDockNext.addEventListener("click", () => {
    const curEp = getCutByNum(state.currentNum).ep;
    if (curEp < EPISODES.length) goToCut(getEpById(curEp + 1).start);
  });

  el.btnWtDockTop.addEventListener("click", () => {
    el.webtoonView.scrollTo({ top: 0, behavior: "smooth" });
  });

  // ------------------------------------------------------------------------
  // 3. Visual Bookcase / Cover Home View (#homeView)
  // ------------------------------------------------------------------------
  function renderHomeView() {
    const readCount = state.readSet.size;
    const pct = Math.round((readCount / TOTAL_CUTS) * 100);
    const clearedQuizCount = EPISODES.filter(ep => {
      const rec = state.quizPassed[ep.id];
      return rec && rec.best >= rec.total;
    }).length;
    const continueNum = state.resumePending ? state.savedLastCut : state.currentNum;
    const continueCut = getCutByNum(continueNum);
    const continueEp = getEpById(continueCut.ep);
    const coverCands = getOrderedImageCandidates(CUTS[0].id, 600, false);
    const coverUrl = coverCands[0].url;
    const coverFallback = coverCands[1] ? coverCands[1].url : "";

    const cardsHtml = EPISODES.map(ep => {
      const total = ep.end - ep.start + 1;
      let readInEp = 0;
      for (let n = ep.start; n <= ep.end; n++) if (state.readSet.has(n)) readInEp++;
      const epPct = Math.round((readInEp / total) * 100);
      const qRec = state.quizPassed[ep.id];
      const quizClear = qRec && qRec.best >= qRec.total;
      const thumbCut = getCutByNum(ep.monsterCut || ep.start);
      const thumbCands = getOrderedImageCandidates(thumbCut.id, 480, false);
      const thumbUrl = thumbCands[0].url;
      const thumbFb = thumbCands[1] ? thumbCands[1].url : "";

      return `<button class="book-card" type="button" data-home-ep="${ep.id}">
        <div class="book-card-thumb">
          <img src="${thumbUrl}" alt="${ep.label} ${escapeHtml(ep.topic)}" loading="lazy" onerror="this.onerror=function(){this.style.display='none'};this.src='${thumbFb}'">
          <span class="book-card-ep-badge">${ep.label} · ${total}컷</span>
          ${quizClear ? `<span class="book-card-clear-badge">★ 정화 완료</span>` : ""}
        </div>
        <div class="book-card-info">
          <div class="book-card-topic">${escapeHtml(ep.topic)}</div>
          <div class="book-card-monster">👾 ${escapeHtml(ep.monster)}</div>
          <div class="ep-meta-bar" style="margin-top:auto;"><div class="ep-meta-fill" style="width:${epPct}%"></div></div>
          <div style="font-size:11px;font-weight:700;color:var(--ink-subtle);display:flex;justify-content:space-between;">
            <span>${ep.start}~${ep.end}컷</span>
            <span>읽음 ${readInEp}/${total} (${epPct}%)</span>
          </div>
        </div>
      </button>`;
    }).join("");

    el.homeView.innerHTML = `
      <div class="home-container">
        <section class="home-hero">
          <div class="home-cover-wrap">
            <img src="${coverUrl}" alt="오타 몬스터 우리말 학습만화 표지" onerror="this.onerror=function(){this.style.display='none'};this.src='${coverFallback}'">
          </div>
          <div class="home-hero-body">
            <h2>오타 몬스터 우리말 학습만화</h2>
            <p>11가지 헷갈리는 우리말 맞춤법과 띄어쓰기를 100컷 만화로 쉽고 재미있게 익혀 보세요. 오타 몬스터를 정화하고 말끝 수호대 임명장까지 도전할 수 있어요!</p>
            <div class="home-stat-pills">
              <span class="home-stat-pill">📖 읽음 ${readCount} / ${TOTAL_CUTS}컷 (${pct}%)</span>
              <span class="home-stat-pill">✨ 몬스터 정화 ${clearedQuizCount} / ${EPISODES.length}화</span>
              <span class="home-stat-pill">★ 즐겨찾기 ${state.bookmarks.size}컷</span>
            </div>
            <div class="home-hero-actions">
              <button class="nav-btn-mobile" id="btnHomeContinue" type="button">
                ▶ 이어보기 (${continueEp.label} ${pad3(continueNum)}컷)
              </button>
              <button class="nav-btn-mobile secondary" id="btnHomeStartFirst" type="button">📖 1컷부터 읽기</button>
              <button class="nav-btn-mobile mint" id="btnHomeOpenBestiary" type="button">👾 몬스터 도감</button>
              <button class="nav-btn-mobile secondary" id="btnHomeOpenSheet" type="button">📄 요약 학습지</button>
            </div>
          </div>
        </section>

        <div class="home-section-head">
          <h3>📚 전체 11화 책장 (원하는 화를 눌러 바로 읽기)</h3>
          <button class="icon-btn compact" id="btnHomeCloseBack" type="button">현재 보던 컷으로 돌아가기 →</button>
        </div>

        <div class="bookcase-grid" id="homeBookcaseGrid">
          ${cardsHtml}
        </div>
      </div>
    `;

    document.getElementById("btnHomeContinue").addEventListener("click", () => {
      setHomeOpen(false, { silent: true });
      goToCut(continueNum);
    });
    document.getElementById("btnHomeStartFirst").addEventListener("click", () => {
      setHomeOpen(false, { silent: true });
      goToCut(1);
    });
    document.getElementById("btnHomeOpenBestiary").addEventListener("click", openBestiary);
    document.getElementById("btnHomeOpenSheet").addEventListener("click", openStudySheet);
    document.getElementById("btnHomeCloseBack").addEventListener("click", () => setHomeOpen(false));

    document.getElementById("homeBookcaseGrid").addEventListener("click", e => {
      const card = e.target.closest("[data-home-ep]");
      if (!card) return;
      const ep = getEpById(parseInt(card.dataset.homeEp, 10));
      setHomeOpen(false, { silent: true });
      goToCut(ep.start, { closeMobileSidebar: true });
    });
  }

  function setHomeOpen(on, opts = {}) {
    state.homeOpen = Boolean(on);
    if (state.homeOpen) {
      closeMoreMenu();
      closeReadSettings();
      if (state.drawActive) setDrawMode(false);
      if (state.loupeActive) setLoupeMode(false, true);
      if (state.autoplayActive) stopAutoplay();
      el.slideView.classList.add("hidden");
      el.webtoonView.classList.remove("active");
      el.homeView.classList.add("active");
      renderHomeView();
      el.homeView.scrollTop = 0;
    } else {
      el.homeView.classList.remove("active");
      el.slideView.classList.toggle("hidden", state.mode !== "slide");
      el.webtoonView.classList.toggle("active", state.mode === "webtoon");
      requestAnimationFrame(() => {
        clampPan();
        applyTransform();
        resizeDrawCanvas(true);
      });
    }
    el.menuHomeView.classList.toggle("active-item", state.homeOpen);
    updateWebtoonDock();
    if (!opts.silent) {
      showToast(state.homeOpen ? "표지 · 11화 책장 홈을 열었어요 📚" : "만화 보기로 돌아왔어요");
    }
  }

  function toggleHomeView() {
    setHomeOpen(!state.homeOpen);
  }

  el.menuHomeView.addEventListener("click", () => {
    closeMoreMenu();
    setHomeOpen(!state.homeOpen);
  });

  // ------------------------------------------------------------------------
  // 4. 오타 몬스터 11종 도감 (#bestiaryModal, shortcut C)
  // ------------------------------------------------------------------------
  function renderBestiary() {
    let seenCount = 0;
    let purifiedCount = 0;

    const cardsHtml = EPISODES.map(ep => {
      let readInEp = 0;
      for (let n = ep.start; n <= ep.end; n++) if (state.readSet.has(n)) readInEp++;
      const qRec = state.quizPassed[ep.id];
      const purified = Boolean(qRec && qRec.best >= qRec.total);
      const seen = purified || readInEp > 0;
      if (seen) seenCount++;
      if (purified) purifiedCount++;

      const statusClass = purified ? "purified" : seen ? "seen" : "locked";
      const statusLabel = purified ? "✨ 정화 완료" : seen ? "👀 목격함" : "🔒 미발견";
      const mCutNum = ep.monsterCut || ep.start;
      const mCut = getCutByNum(mCutNum);
      const thumbCands = getOrderedImageCandidates(mCut.id, 360, false);
      const thumbUrl = thumbCands[0].url;
      const thumbFb = thumbCands[1] ? thumbCands[1].url : "";
      const descText = seen
        ? (ep.monsterDesc || ep.summary)
        : `${ep.label}(${ep.shortTopic})에 숨어 있는 미발견 오타 몬스터예요. 만화를 읽고 정체를 밝혀 보세요!`;

      return `<article class="monster-card ${statusClass}">
        <div class="monster-thumb">
          <img src="${thumbUrl}" alt="${escapeHtml(ep.monster)}" loading="lazy" onerror="this.onerror=function(){this.style.display='none'};this.src='${thumbFb}'">
          <span class="monster-status-chip">${statusLabel}</span>
        </div>
        <div class="monster-body">
          <div style="font-size:11.5px;font-weight:800;color:var(--primary);">${ep.label} · ${escapeHtml(ep.shortTopic)}</div>
          <div class="monster-name">${seen ? escapeHtml(ep.monster) : "??? (미발견 몬스터)"}</div>
          <div class="monster-desc">${escapeHtml(descText)}</div>
          <div class="monster-weakness">💡 약점 비법: ${escapeHtml(ep.ruleBadge)}</div>
          <div class="monster-actions">
            <button class="icon-btn compact" style="flex:1;" type="button" data-bestiary-cut="${mCutNum}">
              📖 ${seen ? "등장 컷" : "만나러 가기"}
            </button>
            <button class="icon-btn compact active" style="flex:1;" type="button" data-bestiary-quiz="${ep.id}">
              ⚡ ${purified ? "다시 정화" : "정화 퀴즈"}
            </button>
          </div>
        </div>
      </article>`;
    }).join("");

    el.bestiaryBody.innerHTML = `
      <div class="bestiary-summary">
        <div style="font-size:13.5px;font-weight:800;color:var(--ink);">
          도감 수집 현황: <strong style="color:var(--primary);">발견 ${seenCount} / ${EPISODES.length}</strong> · <strong style="color:var(--mint);">정화 완료 ${purifiedCount} / ${EPISODES.length}</strong>
        </div>
        <button class="nav-btn-mobile mint" id="btnBestiaryAllQuiz" type="button">🏆 전체 11종 종합 정화 도전</button>
      </div>
      <div class="bestiary-grid" id="bestiaryGrid">${cardsHtml}</div>
    `;

    document.getElementById("btnBestiaryAllQuiz").addEventListener("click", () => {
      openQuizModal("all");
    });

    document.getElementById("bestiaryGrid").addEventListener("click", e => {
      const cutBtn = e.target.closest("[data-bestiary-cut]");
      if (cutBtn) {
        closeModal(el.bestiaryModal);
        goToCut(parseInt(cutBtn.dataset.bestiaryCut, 10));
        return;
      }
      const quizBtn = e.target.closest("[data-bestiary-quiz]");
      if (quizBtn) {
        openQuizModal(`ep-${quizBtn.dataset.bestiaryQuiz}`);
      }
    });
  }

  function openBestiary() {
    renderBestiary();
    openModal(el.bestiaryModal);
  }

  el.menuBestiary.addEventListener("click", () => {
    closeMoreMenu();
    openBestiary();
  });
  el.btnBestiaryClose.addEventListener("click", () => closeModal(el.bestiaryModal));

  // ------------------------------------------------------------------------
  // 5. '마법 연필' 직접 입력 받아쓰기 퀴즈 모드 (inside #quizModal)
  // ------------------------------------------------------------------------
  const CHOSEONG = ["ㄱ","ㄲ","ㄴ","ㄷ","ㄸ","ㄹ","ㅁ","ㅂ","ㅃ","ㅅ","ㅆ","ㅇ","ㅈ","ㅉ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"];

  function getKoreanInitials(str) {
    return Array.from(String(str)).map(ch => {
      const code = ch.charCodeAt(0);
      if (code >= 0xAC00 && code <= 0xD7A3) {
        return CHOSEONG[Math.floor((code - 0xAC00) / 588)];
      }
      return ch;
    }).join("");
  }

  function normalizeKoreanAnswer(str) {
    return String(str || "")
      .trim()
      .replace(/\s+/g, " ")
      .replace(/[.!?~]+$/g, "")
      .trim();
  }

  function getQuizTypeTabsHtml() {
    const isChoice = state.quizType !== "dictation";
    return `<div class="quiz-type-tabs" id="quizTypeTabs" role="tablist" aria-label="퀴즈 유형 선택">
      <button class="quiz-type-btn ${isChoice ? "active" : ""}" type="button" data-quiz-type="choice" role="tab" aria-selected="${isChoice}">⚡ 객관식 정화 퀴즈</button>
      <button class="quiz-type-btn ${!isChoice ? "active" : ""}" type="button" data-quiz-type="dictation" role="tab" aria-selected="${!isChoice}">✏️ 마법 연필 받아쓰기</button>
    </div>`;
  }

  function bindQuizTypeTabs(modeKey) {
    const tabs = document.getElementById("quizTypeTabs");
    if (!tabs) return;
    tabs.addEventListener("click", e => {
      const btn = e.target.closest("[data-quiz-type]");
      if (!btn || btn.dataset.quizType === state.quizType) return;
      state.quizType = btn.dataset.quizType;
      startQuizSession(modeKey);
    });
  }

  let dictationSession = null;

  function startDictationSession(modeKey) {
    el.quizModeSelect.value = modeKey;
    let items = [];
    let title = "";
    let recordKey = modeKey;

    if (modeKey === "all") {
      title = "✏️ 전체 11화 마법 연필 종합 받아쓰기";
      items = EPISODES.map(ep => {
        const list = ep.dictations || [];
        const pick = list[Math.floor(Math.random() * list.length)] || list[0];
        return { ...pick, epLabel: `${ep.label} · ${ep.shortTopic}`, epId: ep.id };
      }).filter(Boolean);
    } else {
      const epId = parseInt(modeKey.replace("ep-", ""), 10) || 1;
      const ep = getEpById(epId);
      recordKey = ep.id;
      title = `${ep.label} · 마법 연필 받아쓰기`;
      items = (ep.dictations || []).map(d => ({ ...d, epLabel: `${ep.label} · ${ep.topic}`, epId: ep.id }));
    }

    dictationSession = {
      modeKey,
      recordKey,
      title,
      items,
      index: 0,
      score: 0,
      answered: false,
      hintShown: false
    };
    renderDictationStep();
  }

  function renderDictationStep() {
    const s = dictationSession;
    if (!s) return;
    const tabsHtml = getQuizTypeTabsHtml();

    if (s.index >= s.items.length) {
      const perfect = s.score === s.items.length;
      if (perfect && typeof s.recordKey === "number") {
        const ep = getEpById(s.recordKey);
        const totalQ = ep.quizzes ? ep.quizzes.length : s.items.length;
        const prev = state.quizPassed[s.recordKey];
        if (!prev || prev.best < prev.total) {
          state.quizPassed[s.recordKey] = { best: totalQ, total: totalQ };
          saveState({ preserveLastCut: state.resumePending });
          updateProgressUI();
          renderSidebar();
        }
      }
      playSfx(perfect ? "fanfare" : "correct");
      const nextEpId = typeof s.recordKey === "number" && s.recordKey < EPISODES.length ? s.recordKey + 1 : null;

      el.quizBody.innerHTML = `${tabsHtml}
        <div class="quiz-result-box">
          <div style="font-size:44px;margin-bottom:4px;">${perfect ? "✏️✨🎉" : "📝"}</div>
          <div style="font-size:13px;font-weight:800;color:var(--ink-muted);">${escapeHtml(s.title)}</div>
          <div class="quiz-result-score">${s.score} / ${s.items.length}</div>
          <div class="quiz-result-msg">
            ${perfect
              ? "마법 연필 완벽 성공! 직접 써서 오타 몬스터를 정화했어요! ★"
              : "아주 잘했어요! 헷갈린 표현을 한 번 더 써 보면서 익혀 볼까요?"}
          </div>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            <button class="nav-btn-mobile secondary" type="button" id="btnDictRetry">다시 쓰기</button>
            ${typeof s.recordKey === "number" ? `<button class="nav-btn-mobile secondary" type="button" id="btnDictTip">핵심 비법 보기</button>` : ""}
            ${nextEpId ? `<button class="nav-btn-mobile" type="button" id="btnDictNextEp">${nextEpId}화 받아쓰기 →</button>` : `<button class="nav-btn-mobile mint" type="button" id="btnDictCert">🏅 수호대 임명장 보기</button>`}
          </div>
        </div>
      `;

      bindQuizTypeTabs(s.modeKey);
      document.getElementById("btnDictRetry").addEventListener("click", () => startDictationSession(s.modeKey));
      const tipBtn = document.getElementById("btnDictTip");
      if (tipBtn) tipBtn.addEventListener("click", () => openStudyTipModal(s.recordKey));
      const nextBtn = document.getElementById("btnDictNextEp");
      if (nextBtn) nextBtn.addEventListener("click", () => startDictationSession(`ep-${nextEpId}`));
      const certBtn = document.getElementById("btnDictCert");
      if (certBtn) certBtn.addEventListener("click", () => openCertModal());
      return;
    }

    const item = s.items[s.index];
    const pct = Math.round((s.index / s.items.length) * 100);
    const primaryAnswer = item.answers[0];
    const hintText = `초성 힌트: ${getKoreanInitials(primaryAnswer)} (${primaryAnswer.length}글자)`;

    el.quizBody.innerHTML = `${tabsHtml}
      <div class="quiz-progress-row">
        <span>${escapeHtml(s.title)}</span>
        <span>문제 ${s.index + 1} / ${s.items.length} · 현재 ${s.score}점</span>
      </div>
      <div class="quiz-bar"><div class="quiz-bar-fill" style="width:${pct}%"></div></div>
      <div class="quiz-question-card">
        <span class="quiz-ep-chip">${escapeHtml(item.epLabel)}</span>
        <div style="font-size:12.5px;font-weight:700;color:var(--ink-muted);margin-bottom:6px;">
          빨간 밑줄의 오타를 마법 연필로 바르게 고쳐 입력해 보세요!
        </div>
        <p class="quiz-q-text">
          ${escapeHtml(item.before)}<span class="dictation-wrong-mark">${escapeHtml(item.wrong)}</span>${escapeHtml(item.after)}
        </p>
      </div>
      <div class="dictation-input-row">
        <input type="text" class="dictation-input" id="dictationInput" autocomplete="off" spellcheck="false" placeholder="바른 표현을 직접 입력하고 Enter...">
        <button class="nav-btn-mobile" id="btnDictationSubmit" type="button" style="height:44px;padding:0 18px;">정화!</button>
      </div>
      <div class="dictation-hint-row">
        <span id="dictationHintText">${s.hintShown ? escapeHtml(hintText) : "어려우면 초성 힌트를 눌러 볼 수 있어요."}</span>
        <button class="icon-btn compact" id="btnDictationHint" type="button">💡 초성 힌트</button>
      </div>
      <div class="quiz-feedback" id="dictationFeedback"></div>
      <div style="display:flex;justify-content:flex-end;">
        <button class="nav-btn-mobile" id="btnDictationNext" type="button" style="display:none;">
          ${s.index + 1 === s.items.length ? "결과 보기 →" : "다음 문제 →"}
        </button>
      </div>
    `;

    bindQuizTypeTabs(s.modeKey);

    const inputEl = document.getElementById("dictationInput");
    const submitBtn = document.getElementById("btnDictationSubmit");
    const hintBtn = document.getElementById("btnDictationHint");
    const hintTextEl = document.getElementById("dictationHintText");
    const feedbackEl = document.getElementById("dictationFeedback");
    const nextBtn = document.getElementById("btnDictationNext");

    setTimeout(() => inputEl.focus(), 30);

    hintBtn.addEventListener("click", () => {
      s.hintShown = true;
      hintTextEl.textContent = hintText;
      hintTextEl.style.color = "var(--primary)";
      inputEl.focus();
    });

    const submitAnswer = () => {
      if (s.answered) {
        nextBtn.click();
        return;
      }
      const userVal = normalizeKoreanAnswer(inputEl.value);
      if (!userVal) {
        showToast("바른 우리말 표현을 입력해 주세요!");
        inputEl.focus();
        return;
      }
      s.answered = true;
      const accepted = item.answers.map(normalizeKoreanAnswer);
      const isCorrect = accepted.includes(userVal);
      if (isCorrect) s.score++;
      playSfx(isCorrect ? "correct" : "wrong");

      inputEl.disabled = true;
      submitBtn.disabled = true;
      hintBtn.disabled = true;
      feedbackEl.className = `quiz-feedback show ${isCorrect ? "is-good" : "is-bad"}`;
      feedbackEl.textContent = isCorrect
        ? `⭕ 정답 (‘${primaryAnswer}’)! ${item.explain}`
        : `❌ 정답은 ‘${primaryAnswer}’이에요! ${item.explain}`;
      nextBtn.style.display = "inline-flex";
      nextBtn.focus();
    };

    submitBtn.addEventListener("click", submitAnswer);
    inputEl.addEventListener("keydown", e => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitAnswer();
      }
    });

    nextBtn.addEventListener("click", () => {
      s.index++;
      s.answered = false;
      s.hintShown = false;
      renderDictationStep();
    });
  }

  // ------------------------------------------------------------------------
  // 6. 11화 맞춤법 핵심 요약 학습지 인쇄 (#sheetModal)
  // ------------------------------------------------------------------------
  function renderStudySheet() {
    const todayStr = new Date().toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
    const studentLine = state.studentName.trim() || "________________";

    const rowsHtml = EPISODES.map(ep => {
      const examplesHtml = ep.comparisons.map(c =>
        `<div class="sheet-good">✓ ${escapeHtml(c.good)}</div><div class="sheet-bad">✕ ${escapeHtml(c.bad)}</div>`
      ).join("");
      return `<tr>
        <td style="font-weight:800;white-space:nowrap;">${ep.label}</td>
        <td style="font-weight:800;white-space:nowrap;">${escapeHtml(ep.shortTopic)}</td>
        <td><strong>${escapeHtml(ep.ruleBadge)}</strong><div style="font-size:11.5px;color:#4B5563;margin-top:2px;">${escapeHtml(ep.summary)}</div></td>
        <td>${examplesHtml}</td>
      </tr>`;
    }).join("");

    const practiceEps = [1, 2, 5, 7, 11];
    const practiceHtml = practiceEps.map(epId => {
      const ep = getEpById(epId);
      const q = ep.quizzes[0];
      return `<li>${escapeHtml(q.q)} &nbsp;[ ${q.choices.map(escapeHtml).join(" / ")} ]</li>`;
    }).join("");

    el.sheetBody.innerHTML = `
      <div class="study-sheet-paper" id="studySheetPaper">
        <div class="sheet-header">
          <h4>오타 몬스터 우리말 맞춤법 핵심 요약 학습지 (11화 총정리)</h4>
          <p>날짜: ${escapeHtml(todayStr)} &nbsp;&nbsp;|&nbsp;&nbsp; 학년·반 / 이름: ${escapeHtml(studentLine)}</p>
        </div>

        <table class="sheet-table">
          <thead>
            <tr>
              <th>화</th>
              <th>주제</th>
              <th>1줄 핵심 비법 &amp; 뜻</th>
              <th>바른 표현 (✓) / 틀린 표현 (✕)</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="sheet-practice">
          <h5>✏️ 말끝 수호대 실력 확인 미니 문제 (알맞은 말에 ○표 하세요)</h5>
          <ol>${practiceHtml}</ol>
        </div>
      </div>
    `;
  }

  function openStudySheet() {
    renderStudySheet();
    openModal(el.sheetModal);
  }

  function printStudySheet() {
    document.body.classList.add("printing-sheet");
    const cleanup = () => {
      document.body.classList.remove("printing-sheet");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setTimeout(cleanup, 1200);
  }

  el.menuStudySheet.addEventListener("click", () => {
    closeMoreMenu();
    openStudySheet();
  });
  el.btnSheetClose.addEventListener("click", () => closeModal(el.sheetModal));
  el.btnPrintSheet.addEventListener("click", printStudySheet);

  // ------------------------------------------------------------------------
  // 7. Serverless Progress Backup / Restore & Short Sync Code (#backupModal)
  // ------------------------------------------------------------------------
  function utf8ToBase64Url(str) {
    let binary = "";
    if (typeof TextEncoder !== "undefined") {
      const bytes = new TextEncoder().encode(str);
      bytes.forEach(b => { binary += String.fromCharCode(b); });
    } else {
      binary = unescape(encodeURIComponent(str));
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function base64UrlToUtf8(b64) {
    const padded = b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4);
    const binary = atob(padded);
    if (typeof TextDecoder !== "undefined") {
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    }
    return decodeURIComponent(escape(binary));
  }

  function generateSyncCode() {
    const compact = {
      c: state.currentNum,
      r: Array.from(state.readSet).sort((a, b) => a - b),
      b: Array.from(state.bookmarks).sort((a, b) => a - b),
      q: state.quizPassed,
      n: state.studentName,
      t: state.theme
    };
    return "OTA2-" + utf8ToBase64Url(JSON.stringify(compact));
  }

  function applyImportedData(data, isFullJson = false) {
    if (!data || typeof data !== "object") throw new Error("invalid");

    const readArr = isFullJson ? data.read : data.r;
    const bmArr = isFullJson ? data.bookmarks : data.b;
    const quizObj = isFullJson ? data.quizPassed : data.q;
    const nameStr = isFullJson ? data.studentName : data.n;
    const themeStr = isFullJson ? data.theme : data.t;
    const lastCut = isFullJson ? data.lastCut : data.c;

    if (Array.isArray(readArr)) {
      state.readSet.clear();
      readArr.forEach(n => {
        if (typeof n === "number" && n >= 1 && n <= TOTAL_CUTS) state.readSet.add(n);
      });
    }
    if (Array.isArray(bmArr)) {
      state.bookmarks.clear();
      bmArr.forEach(n => {
        if (typeof n === "number" && n >= 1 && n <= TOTAL_CUTS) state.bookmarks.add(n);
      });
    }
    if (quizObj && typeof quizObj === "object") {
      state.quizPassed = quizObj;
    }
    if (typeof nameStr === "string") state.studentName = nameStr;
    if (themeStr === "light" || themeStr === "sepia" || themeStr === "dark") state.theme = themeStr;

    if (isFullJson) {
      if (data.notes && typeof data.notes === "object") state.notes = data.notes;
      if (typeof data.brightness === "number") state.brightness = Math.max(55, Math.min(100, data.brightness));
      if (typeof data.blueLight === "boolean") state.blueLight = data.blueLight;
      if (data.imgQuality === "high" || data.imgQuality === "saver") state.imgQuality = data.imgQuality;
      if (typeof data.sfxEnabled === "boolean") state.sfxEnabled = data.sfxEnabled;
      if (typeof data.spreadMode === "boolean") state.spreadMode = data.spreadMode;
      if (typeof data.wtSeamless === "boolean") state.wtSeamless = data.wtSeamless;
      if (["narrow", "normal", "wide", "full"].includes(data.wtWidth)) state.wtWidth = data.wtWidth;
      if (typeof data.wtAutoAppend === "boolean") state.wtAutoAppend = data.wtAutoAppend;
    }

    syncReadingSettingControls();
    saveState();
    const targetCut = typeof lastCut === "number" && lastCut >= 1 && lastCut <= TOTAL_CUTS ? lastCut : state.currentNum;
    goToCut(targetCut);
  }

  function openBackupModal() {
    el.syncCodeArea.value = generateSyncCode();
    openModal(el.backupModal);
  }

  el.menuBackupOpen.addEventListener("click", () => {
    closeMoreMenu();
    openBackupModal();
  });
  el.btnBackupClose.addEventListener("click", () => closeModal(el.backupModal));

  el.btnCopySyncCode.addEventListener("click", () => {
    const code = generateSyncCode();
    el.syncCodeArea.value = code;
    const msg = "진도 동기화 코드를 복사했어요! 다른 기기에 붙여 넣어 보세요 📋";
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(() => showToast(msg)).catch(() => fallbackCopy(code, msg));
    } else {
      fallbackCopy(code, msg);
    }
  });

  el.btnApplySyncCode.addEventListener("click", () => {
    const raw = el.syncCodeArea.value.trim();
    if (!raw.startsWith("OTA2-")) {
      showToast("올바른 동기화 코드(OTA2-로 시작)가 아니에요!");
      return;
    }
    try {
      const jsonStr = base64UrlToUtf8(raw.slice(5));
      const parsed = JSON.parse(jsonStr);
      applyImportedData(parsed, false);
      closeModal(el.backupModal);
      showToast(`동기화 코드를 적용했어요! (읽음 ${state.readSet.size}컷 · 즐겨찾기 ${state.bookmarks.size}컷) ✨`);
    } catch (e) {
      showToast("코드 형식이 손상되었어요. 전체 코드를 다시 복사해 붙여 넣어 주세요.");
    }
  });

  el.btnExportJson.addEventListener("click", () => {
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      lastCut: state.currentNum,
      read: Array.from(state.readSet).sort((a, b) => a - b),
      bookmarks: Array.from(state.bookmarks).sort((a, b) => a - b),
      notes: state.notes,
      quizPassed: state.quizPassed,
      studentName: state.studentName,
      theme: state.theme,
      brightness: state.brightness,
      blueLight: state.blueLight,
      imgQuality: state.imgQuality,
      sfxEnabled: state.sfxEnabled,
      spreadMode: state.spreadMode,
      wtSeamless: state.wtSeamless,
      wtWidth: state.wtWidth,
      wtAutoAppend: state.wtAutoAppend
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const a = document.createElement("a");
    a.href = url;
    a.download = `ota-monster-backup-${ymd}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("학습 진도 백업 파일(.json)을 저장했어요! 💾");
  });

  el.inputImportJson.addEventListener("change", e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        applyImportedData(parsed, true);
        closeModal(el.backupModal);
        showToast(`백업 파일을 복원했어요! (읽음 ${state.readSet.size}컷 · 메모 ${Object.keys(state.notes).length}개)`);
      } catch (err) {
        showToast("백업 JSON 파일을 읽을 수 없어요. 올바른 백업 파일인지 확인해 주세요.");
      }
      el.inputImportJson.value = "";
    };
    reader.readAsText(file);
  });

  // ------------------------------------------------------------------------
  // 8. Classroom Speech-Bubble Cover Masks (#maskLayer & #btnDrawMaskTool)
  // ------------------------------------------------------------------------
  let maskCreating = false;
  let maskStart = null;
  let maskIdSeq = 1;

  function syncDrawToolUI() {
    const isMaskTool = state.drawActive && state.drawTool === "mask";
    el.btnDrawMaskTool.classList.toggle("active", isMaskTool);
    el.btnDrawMaskTool.setAttribute("aria-pressed", String(isMaskTool));
    el.maskLayer.classList.toggle("creating", isMaskTool);
    el.drawCanvas.style.pointerEvents = state.drawActive && state.drawTool === "pen" ? "auto" : "none";
    el.drawToolbar.querySelectorAll(".pen-swatch").forEach(s => {
      s.classList.toggle("active", !isMaskTool && s.dataset.pen === state.drawPen);
    });
  }

  function renderMasksForCurrentCut() {
    el.maskLayer.querySelectorAll(".mask-box").forEach(node => node.remove());
    const list = state.masksByCut[state.currentNum] || [];
    list.forEach((box, idx) => {
      const div = document.createElement("div");
      div.className = `mask-box${box.revealed ? " revealed" : ""}`;
      div.dataset.maskId = String(box.id);
      div.style.left = `${(box.x * 100).toFixed(2)}%`;
      div.style.top = `${(box.y * 100).toFixed(2)}%`;
      div.style.width = `${(box.w * 100).toFixed(2)}%`;
      div.style.height = `${(box.h * 100).toFixed(2)}%`;
      div.innerHTML = `<span>${box.revealed ? `✓ ${idx + 1}` : `? ${idx + 1}`}</span><button class="mask-box-del" type="button" data-mask-del="${box.id}" aria-label="가림막 삭제">×</button>`;
      el.maskLayer.appendChild(div);
    });
  }

  function undoMask() {
    const list = state.masksByCut[state.currentNum];
    if (!list || !list.length) return false;
    list.pop();
    if (!list.length) delete state.masksByCut[state.currentNum];
    renderMasksForCurrentCut();
    return true;
  }

  function clearMasksForCurrentCut() {
    delete state.masksByCut[state.currentNum];
    renderMasksForCurrentCut();
  }

  el.btnDrawMaskTool.addEventListener("click", () => {
    state.drawTool = state.drawTool === "mask" ? "pen" : "mask";
    syncDrawToolUI();
    if (state.drawTool === "mask") {
      showToast("드래그해 말풍선 가림막을 만드세요! 만든 상자를 클릭하면 정답이 공개돼요.");
    }
  });

  el.maskLayer.addEventListener("click", e => {
    const delBtn = e.target.closest("[data-mask-del]");
    if (delBtn) {
      e.stopPropagation();
      const id = parseInt(delBtn.dataset.maskDel, 10);
      const list = state.masksByCut[state.currentNum] || [];
      state.masksByCut[state.currentNum] = list.filter(b => b.id !== id);
      if (!state.masksByCut[state.currentNum].length) delete state.masksByCut[state.currentNum];
      renderMasksForCurrentCut();
      return;
    }
    const boxEl = e.target.closest(".mask-box");
    if (boxEl) {
      e.stopPropagation();
      const id = parseInt(boxEl.dataset.maskId, 10);
      const list = state.masksByCut[state.currentNum] || [];
      const found = list.find(b => b.id === id);
      if (found) {
        found.revealed = !found.revealed;
        renderMasksForCurrentCut();
      }
    }
  });

  function getMaskNormPos(e) {
    const rect = el.maskLayer.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)))
    };
  }

  el.maskLayer.addEventListener("pointerdown", e => {
    if (!state.drawActive || state.drawTool !== "mask") return;
    if (e.target.closest(".mask-box, .mask-box-del")) return;
    e.preventDefault();
    el.maskLayer.setPointerCapture(e.pointerId);
    maskCreating = true;
    maskStart = getMaskNormPos(e);
    el.maskPreviewRect.style.display = "block";
    el.maskPreviewRect.style.left = `${maskStart.x * 100}%`;
    el.maskPreviewRect.style.top = `${maskStart.y * 100}%`;
    el.maskPreviewRect.style.width = "0%";
    el.maskPreviewRect.style.height = "0%";
  });

  el.maskLayer.addEventListener("pointermove", e => {
    if (!maskCreating || !maskStart) return;
    e.preventDefault();
    const cur = getMaskNormPos(e);
    const x = Math.min(maskStart.x, cur.x);
    const y = Math.min(maskStart.y, cur.y);
    const w = Math.abs(cur.x - maskStart.x);
    const h = Math.abs(cur.y - maskStart.y);
    el.maskPreviewRect.style.left = `${x * 100}%`;
    el.maskPreviewRect.style.top = `${y * 100}%`;
    el.maskPreviewRect.style.width = `${w * 100}%`;
    el.maskPreviewRect.style.height = `${h * 100}%`;
  });

  const finishMaskDrag = e => {
    if (!maskCreating || !maskStart) return;
    maskCreating = false;
    el.maskPreviewRect.style.display = "none";
    const cur = getMaskNormPos(e);
    const x = Math.min(maskStart.x, cur.x);
    const y = Math.min(maskStart.y, cur.y);
    const w = Math.abs(cur.x - maskStart.x);
    const h = Math.abs(cur.y - maskStart.y);
    maskStart = null;
    if (w >= 0.035 && h >= 0.035) {
      if (!state.masksByCut[state.currentNum]) state.masksByCut[state.currentNum] = [];
      state.masksByCut[state.currentNum].push({ id: maskIdSeq++, x, y, w, h, revealed: false });
      renderMasksForCurrentCut();
    }
  };
  el.maskLayer.addEventListener("pointerup", finishMaskDrag);
  el.maskLayer.addEventListener("pointercancel", () => {
    maskCreating = false;
    maskStart = null;
    el.maskPreviewRect.style.display = "none";
  });

  // ------------------------------------------------------------------------
  // 9. Drawing + Mask PNG Snapshot Export (#btnDrawExport)
  // ------------------------------------------------------------------------
  function renderStrokesAndMasksToCtx(ctx, w, h) {
    state.drawStrokes.forEach(s => {
      if (!s.points || s.points.length < 2) return;
      const style = PEN_STYLES[s.pen] || PEN_STYLES.red;
      ctx.save();
      ctx.strokeStyle = style.color;
      ctx.lineWidth = style.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(s.points[0].x * w, s.points[0].y * h);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x * w, s.points[i].y * h);
      }
      ctx.stroke();
      ctx.restore();
    });

    const masks = state.masksByCut[state.currentNum] || [];
    masks.forEach((m, idx) => {
      ctx.save();
      ctx.fillStyle = m.revealed ? "rgba(16, 185, 129, 0.14)" : "rgba(30, 41, 59, 0.94)";
      ctx.strokeStyle = m.revealed ? "#059669" : "#F59E0B";
      ctx.lineWidth = 3;
      ctx.fillRect(m.x * w, m.y * h, m.w * w, m.h * h);
      ctx.strokeRect(m.x * w, m.y * h, m.w * w, m.h * h);
      ctx.fillStyle = m.revealed ? "#065F46" : "#FFFFFF";
      ctx.font = "800 18px 'Noto Sans KR', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(m.revealed ? `✓ ${idx + 1}` : `? ${idx + 1}`, (m.x + m.w / 2) * w, (m.y + m.h / 2) * h);
      ctx.restore();
    });
  }

  el.btnDrawExport.addEventListener("click", () => {
    const rect = el.imgFrame.getBoundingClientRect();
    const w = Math.max(600, Math.round(rect.width));
    const h = Math.max(420, Math.round(rect.height));
    const cut = getCutByNum(state.currentNum);
    const ep = getEpById(cut.ep);

    const buildCanvas = includeBgImg => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--surface-canvas").trim() || "#F8FAFC";
      ctx.fillRect(0, 0, w, h);

      if (includeBgImg) {
        const frameRect = el.imgFrame.getBoundingClientRect();
        [el.comicImg, state.spreadRightCutNum ? el.comicImg2 : null].filter(Boolean).forEach(img => {
          if (!img.complete || !img.naturalWidth || img.classList.contains("hidden")) return;
          const r = img.getBoundingClientRect();
          ctx.drawImage(img, r.left - frameRect.left, r.top - frameRect.top, r.width, r.height);
        });
      } else {
        ctx.fillStyle = "#1E293B";
        ctx.font = "900 20px 'Noto Sans KR', sans-serif";
        ctx.fillText(`오타 몬스터 ${ep.label} ${pad3(cut.num)}컷 · ${cut.title}`, 24, 38);
      }
      renderStrokesAndMasksToCtx(ctx, w, h);
      return c;
    };

    let dataUrl = null;
    let fallbackUsed = false;
    try {
      dataUrl = buildCanvas(true).toDataURL("image/png");
    } catch (e) {
      fallbackUsed = true;
      dataUrl = buildCanvas(false).toDataURL("image/png");
    }

    const a = document.createElement("a");
    a.download = `오타몬스터_${pad3(cut.num)}컷_판서.png`;
    a.href = dataUrl;
    a.click();
    showToast(fallbackUsed
      ? "판서·가림막 레이어 이미지를 저장했어요! 📷 (외부 이미지 보안 정책으로 판서만 저장)"
      : `${pad3(cut.num)}컷 판서 이미지를 저장했어요! 📷`);
  });

  // ------------------------------------------------------------------------
  // 10. Classroom 2-Team Scoreboard & Countdown Timer (#classGameBar)
  // ------------------------------------------------------------------------
  const teamScores = { a: 0, b: 0 };
  const teamAScoreEl = document.getElementById("teamAScore");
  const teamBScoreEl = document.getElementById("teamBScore");
  const timerDisplayEl = document.getElementById("classTimerDisplay");
  const timerPresetEl = document.getElementById("classTimerPreset");
  const btnTimerStart = document.getElementById("btnClassTimerStart");
  const btnTimerReset = document.getElementById("btnClassTimerReset");
  const btnScoreReset = document.getElementById("btnClassScoreReset");
  const btnGameClose = document.getElementById("btnClassGameClose");

  let classTimerSec = 15;
  let classTimerId = null;

  function renderClassTimer() {
    const mm = String(Math.floor(classTimerSec / 60)).padStart(2, "0");
    const ss = String(classTimerSec % 60).padStart(2, "0");
    timerDisplayEl.textContent = `${mm}:${ss}`;
    timerDisplayEl.classList.toggle("urgent", classTimerSec > 0 && classTimerSec <= 5);
  }

  function stopClassTimer() {
    if (classTimerId) {
      clearInterval(classTimerId);
      classTimerId = null;
    }
    btnTimerStart.textContent = "시작";
  }

  function toggleClassGameBar(forceVal) {
    const next = typeof forceVal === "boolean" ? forceVal : !el.classGameBar.classList.contains("show");
    el.classGameBar.classList.toggle("show", next);
    el.menuClassGame.classList.toggle("active-item", next);
    if (!next) stopClassTimer();
    requestAnimationFrame(() => {
      clampPan();
      applyTransform();
      resizeDrawCanvas(true);
    });
  }

  el.menuClassGame.addEventListener("click", () => {
    closeMoreMenu();
    toggleClassGameBar();
  });
  btnGameClose.addEventListener("click", () => toggleClassGameBar(false));

  el.classGameBar.addEventListener("click", e => {
    const btn = e.target.closest("[data-team][data-delta]");
    if (!btn) return;
    const team = btn.dataset.team;
    const delta = parseInt(btn.dataset.delta, 10) || 0;
    teamScores[team] = Math.max(0, (teamScores[team] || 0) + delta);
    teamAScoreEl.textContent = String(teamScores.a);
    teamBScoreEl.textContent = String(teamScores.b);
    if (delta > 0) playSfx("correct");
  });

  btnScoreReset.addEventListener("click", () => {
    teamScores.a = 0;
    teamScores.b = 0;
    teamAScoreEl.textContent = "0";
    teamBScoreEl.textContent = "0";
    showToast("팀 점수를 0점으로 초기화했어요");
  });

  timerPresetEl.addEventListener("change", () => {
    stopClassTimer();
    classTimerSec = parseInt(timerPresetEl.value, 10) || 15;
    renderClassTimer();
  });

  btnTimerReset.addEventListener("click", () => {
    stopClassTimer();
    classTimerSec = parseInt(timerPresetEl.value, 10) || 15;
    renderClassTimer();
  });

  btnTimerStart.addEventListener("click", () => {
    if (classTimerId) {
      stopClassTimer();
      return;
    }
    if (classTimerSec <= 0) {
      classTimerSec = parseInt(timerPresetEl.value, 10) || 15;
      renderClassTimer();
    }
    btnTimerStart.textContent = "일시정지";
    classTimerId = setInterval(() => {
      classTimerSec--;
      if (classTimerSec <= 0) {
        classTimerSec = 0;
        renderClassTimer();
        stopClassTimer();
        playSfx("timer");
        showToast("⏱ 퀴즈 제한 시간이 종료되었어요!");
        return;
      }
      renderClassTimer();
    }, 1000);
  });

  // ------------------------------------------------------------------------
  // 11. Speech-Bubble Magnifier Loupe (#loupeLens, L key & 450ms long-press)
  // ------------------------------------------------------------------------
  const LOUPE_ZOOM = 2.2;
  const LOUPE_RADIUS = 82;
  let longPressTimer = null;
  let longPressLoupeActive = false;
  let longPressConsumedAt = 0;
  let lpStartX = 0;
  let lpStartY = 0;

  function hideLoupeLens() {
    el.loupeLens.classList.remove("show");
  }

  function setLoupeMode(on, silent = false) {
    if (on && state.mode !== "slide") {
      if (!silent) showToast("말풍선 돋보기는 슬라이드 모드에서 사용할 수 있어요!");
      el.chkLoupeMode.checked = false;
      return;
    }
    state.loupeActive = Boolean(on);
    if (state.loupeActive && state.drawActive) setDrawMode(false);
    el.btnLoupeToggle.classList.toggle("active", state.loupeActive);
    el.btnLoupeToggle.setAttribute("aria-pressed", String(state.loupeActive));
    el.chkLoupeMode.checked = state.loupeActive;
    if (!state.loupeActive) hideLoupeLens();
    if (!silent) {
      showToast(state.loupeActive ? "말풍선 돋보기(2.2배)를 켰어요 🔍 만화 위에 커서를 올려 보세요!" : "말풍선 돋보기를 껐어요");
    }
  }

  function updateLoupeAt(clientX, clientY, isTouch = false) {
    const candidates = state.spreadRightCutNum ? [el.comicImg, el.comicImg2] : [el.comicImg];
    let targetImg = null;
    let imgRect = null;
    for (const img of candidates) {
      if (!img || img.classList.contains("hidden") || !img.src) continue;
      const r = img.getBoundingClientRect();
      if (r.width > 10 && r.height > 10 && clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        targetImg = img;
        imgRect = r;
        break;
      }
    }
    if (!targetImg || !imgRect) {
      hideLoupeLens();
      return;
    }

    const frameRect = el.imgFrame.getBoundingClientRect();
    const rx = clientX - imgRect.left;
    const ry = clientY - imgRect.top;
    const src = targetImg.currentSrc || targetImg.src;

    el.loupeLens.style.backgroundImage = `url("${src}")`;
    el.loupeLens.style.backgroundSize = `${(imgRect.width * LOUPE_ZOOM).toFixed(1)}px ${(imgRect.height * LOUPE_ZOOM).toFixed(1)}px`;
    el.loupeLens.style.backgroundPosition = `${(LOUPE_RADIUS - rx * LOUPE_ZOOM).toFixed(1)}px ${(LOUPE_RADIUS - ry * LOUPE_ZOOM).toFixed(1)}px`;

    const lensLeft = clientX - frameRect.left;
    const lensTop = clientY - frameRect.top - (isTouch ? 72 : 0);
    el.loupeLens.style.left = `${lensLeft.toFixed(1)}px`;
    el.loupeLens.style.top = `${Math.max(LOUPE_RADIUS, lensTop).toFixed(1)}px`;
    el.loupeLens.classList.add("show");
  }

  el.btnLoupeToggle.addEventListener("click", e => {
    blurIfMouseClick(e);
    setLoupeMode(!state.loupeActive);
  });
  el.chkLoupeMode.addEventListener("change", () => setLoupeMode(el.chkLoupeMode.checked));

  el.imgFrame.addEventListener("mousemove", e => {
    if (!state.loupeActive || state.drawActive || state.mode !== "slide") return;
    updateLoupeAt(e.clientX, e.clientY, false);
  });

  el.imgFrame.addEventListener("mouseleave", () => {
    if (state.loupeActive) hideLoupeLens();
  });

  // Mobile Loupe: active mode drag + 450ms long-press activation even when loupe is off
  el.imgFrame.addEventListener("touchstart", e => {
    if (state.drawActive || state.mode !== "slide") return;
    if (e.touches.length !== 1) {
      clearTimeout(longPressTimer);
      longPressLoupeActive = false;
      hideLoupeLens();
      return;
    }
    const t = e.touches[0];
    if (state.loupeActive) {
      updateLoupeAt(t.clientX, t.clientY, true);
      return;
    }
    if (state.zoom > 1.05 || (e.target && e.target.closest("button, a, .spread-pane-bar, .mask-box"))) return;
    lpStartX = t.clientX;
    lpStartY = t.clientY;
    clearTimeout(longPressTimer);
    longPressTimer = setTimeout(() => {
      longPressLoupeActive = true;
      longPressConsumedAt = Date.now();
      updateLoupeAt(lpStartX, lpStartY, true);
    }, 450);
  }, { passive: true });

  el.imgFrame.addEventListener("touchmove", e => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    if (state.loupeActive || longPressLoupeActive) {
      e.preventDefault();
      updateLoupeAt(t.clientX, t.clientY, true);
      return;
    }
    if (longPressTimer && (Math.abs(t.clientX - lpStartX) > 10 || Math.abs(t.clientY - lpStartY) > 10)) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  }, { passive: false });

  const endTouchLoupe = () => {
    clearTimeout(longPressTimer);
    longPressTimer = null;
    if (longPressLoupeActive) {
      longPressLoupeActive = false;
      longPressConsumedAt = Date.now();
      hideLoupeLens();
    } else if (state.loupeActive) {
      hideLoupeLens();
    }
  };
  el.imgFrame.addEventListener("touchend", endTouchLoupe, { passive: true });
  el.imgFrame.addEventListener("touchcancel", endTouchLoupe, { passive: true });

  // ------------------------------------------------------------------------
  // 12. Register Hooks on window.otaHooks for app.js
  // ------------------------------------------------------------------------
  window.otaHooks = {
    playSfx,
    setHomeOpen,
    toggleHomeView,
    openBestiary,
    openStudySheet,
    openBackupModal,
    getQuizTypeTabsHtml,
    bindQuizTypeTabs,
    startDictationSession,
    syncDrawToolUI,
    undoMask,
    clearMasksForCurrentCut,
    setLoupeMode,
    wasLongPressLoupe: () => Date.now() - longPressConsumedAt < 400,
    onCutChanged: (cutNum, changed) => {
      hideLoupeLens();
      if (changed && !state.drawPersistPerCut) {
        state.masksByCut = {};
      }
      renderMasksForCurrentCut();
      updateWebtoonDock();
    },
    onModeChanged: () => {
      hideLoupeLens();
      updateWebtoonDock();
    }
  };

  // Initial sync after app.js init()
  syncDrawToolUI();
  renderMasksForCurrentCut();
  updateWebtoonDock();
  renderClassTimer();
})();
