/* ==========================================================================
   오타 몬스터 우리말 학습만화 뷰어 (100컷) - Modular Features (Wave 3 ~ 5)
   Web Audio SFX, Korean TTS, Offline Cache Manager, Webtoon Floating Dock,
   Bookcase Home View, 11-Monster Bestiary, Magic Pencil Dictation + Wrong-Answer
   Focus Queue, Full/Per-Episode Printable Study Sheet, Backup/Sync (+Drawings),
   Persistent Speech-Bubble Masks, Adjustable Spotlight, Drawing PNG Export,
   Persistent 2-Team Scoreboard + 5s Timer + Random Picker, Magnifier Loupe
   ========================================================================== */

(function initOtaFeatures() {
  // ------------------------------------------------------------------------
  // 1. Web Audio SFX Engine (0KB synthesized chimes, default OFF) + Korean TTS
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
      } else if (kind === "tick") {
        playTone(ctx, 720, 0, 0.07, "sine", 0.08);
      } else if (kind === "timer") {
        playTone(ctx, 880, 0, 0.16, "sine", 0.15);
        playTone(ctx, 880, 0.22, 0.16, "sine", 0.15);
        playTone(ctx, 1174.66, 0.44, 0.38, "sine", 0.16);
      }
    } catch (e) {}
  }

  let activeTtsBtn = null;
  let activeTtsToken = 0;

  function resetActiveTtsBtn() {
    if (!activeTtsBtn) return;
    if (activeTtsBtn.dataset.ttsOrigText) {
      activeTtsBtn.textContent = activeTtsBtn.dataset.ttsOrigText;
    }
    activeTtsBtn.classList.remove("speaking");
    activeTtsBtn.setAttribute("aria-pressed", "false");
    activeTtsBtn = null;
  }

  function stopSpeech() {
    activeTtsToken++;
    resetActiveTtsBtn();
    try {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    } catch (e) {}
  }

  function speakKorean(text, rate = null, btnEl = null) {
    if (!text) return;
    if (btnEl && activeTtsBtn === btnEl) {
      stopSpeech();
      return;
    }
    if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      showToast("이 브라우저에서는 음성 읽어주기를 지원하지 않아요.");
      return;
    }
    try {
      stopSpeech();
      const token = activeTtsToken;
      const effectiveRate = typeof rate === "number" && Number.isFinite(rate)
        ? rate
        : (typeof state.ttsRate === "number" ? state.ttsRate : 0.96);
      const utter = new SpeechSynthesisUtterance(String(text));
      utter.lang = "ko-KR";
      utter.rate = Math.max(0.6, Math.min(1.4, effectiveRate));
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const koVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith("ko"));
      if (koVoice) utter.voice = koVoice;

      if (btnEl) {
        if (!btnEl.dataset.ttsOrigText) btnEl.dataset.ttsOrigText = btnEl.textContent;
        activeTtsBtn = btnEl;
        btnEl.classList.add("speaking");
        btnEl.setAttribute("aria-pressed", "true");
        btnEl.textContent = "⏹ 정지";
      }

      const cleanup = () => {
        if (token === activeTtsToken) resetActiveTtsBtn();
      };
      utter.onend = cleanup;
      utter.onerror = cleanup;
      window.speechSynthesis.speak(utter);
    } catch (e) {
      resetActiveTtsBtn();
      showToast("음성을 재생하지 못했어요.");
    }
  }

  // ------------------------------------------------------------------------
  // 2. Offline Full-Book Cache Manager (Dedicated MEDIA_CACHE synced with sw.js)
  // ------------------------------------------------------------------------
  const MEDIA_CACHE = "ota-monster-cuts-v1";
  let offlineBulkRunning = false;
  let offlineBulkAbort = false;

  function canUseOfflineCache() {
    return typeof caches !== "undefined" && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1");
  }

  async function openMediaCache() {
    return caches.open(MEDIA_CACHE);
  }

  async function refreshOfflineCacheStatus() {
    if (!el.offlineCacheStatus) return;
    if (!canUseOfflineCache()) {
      el.offlineCacheStatus.textContent = "단일 파일 모드";
      if (el.offlineProgressFill) el.offlineProgressFill.style.width = "0%";
      if (el.btnOfflineCacheAll) el.btnOfflineCacheAll.style.display = "none";
      if (el.btnOfflineCacheClear) el.btnOfflineCacheClear.style.display = "none";
      return;
    }
    try {
      const cache = await openMediaCache();
      const reqs = await cache.keys();
      const cachedNums = new Set();
      reqs.forEach(r => {
        const m = r.url.match(/\/cuts\/(\d{3})\.webp(?:$|\?)/);
        if (m) cachedNums.add(parseInt(m[1], 10));
      });
      const count = cachedNums.size;
      const pct = Math.round((count / TOTAL_CUTS) * 100);
      el.offlineCacheStatus.textContent = `저장됨 ${count} / ${TOTAL_CUTS}컷`;
      if (el.offlineProgressFill) el.offlineProgressFill.style.width = `${pct}%`;
    } catch (e) {
      el.offlineCacheStatus.textContent = "오프라인 대기";
    }
  }

  async function cacheCutNumbers(cutNums, label) {
    if (!canUseOfflineCache()) {
      // Standalone file:// fallback: preload images into browser memory
      let loaded = 0;
      cutNums.forEach(num => {
        const img = new Image();
        img.onload = () => {
          loaded++;
          if (loaded === cutNums.length) showToast(`⚡ ${label} (${cutNums.length}컷) 미리 불러오기 완료!`);
        };
        img.src = getOrderedImageCandidates(getCutByNum(num).id, null, false)[0].url;
      });
      showToast(`⚡ ${label} (${cutNums.length}컷) 이미지를 미리 불러오는 중...`);
      return;
    }

    const cache = await openMediaCache();
    let done = 0;
    let failed = 0;
    let cursor = 0;
    const total = cutNums.length;

    const worker = async () => {
      while (cursor < total && !offlineBulkAbort) {
        const num = cutNums[cursor++];
        const urls = [
          new URL(`cuts/${pad3(num)}.webp`, location.href).href,
          new URL(`cuts/small/${pad3(num)}.webp`, location.href).href
        ];
        try {
          for (const url of urls) {
            const existing = await cache.match(url, { ignoreSearch: true });
            if (!existing) {
              const res = await fetch(url);
              if (res && res.ok) await cache.put(url, res.clone());
            }
          }
        } catch (e) {
          failed++;
        }
        done++;
        if (el.offlineCacheStatus) {
          el.offlineCacheStatus.textContent = `저장 중 ${done} / ${total}컷...`;
        }
        if (el.offlineProgressFill && total === TOTAL_CUTS) {
          el.offlineProgressFill.style.width = `${Math.round((done / TOTAL_CUTS) * 100)}%`;
        }
      }
    };

    const workers = [];
    for (let i = 0; i < Math.min(6, total); i++) workers.push(worker());
    await Promise.all(workers);

    await refreshOfflineCacheStatus();
    if (offlineBulkAbort) {
      showToast("오프라인 전체 저장을 중지했어요");
    } else if (failed > 0) {
      showToast(`${label} 저장 완료 (일부 ${failed}컷 실패 — 네트워크 확인 후 다시 시도해 주세요)`);
    } else {
      showToast(`📥 ${label} (${total}컷) 오프라인 저장 완료! 앱이 업데이트돼도 유지돼요.`);
    }
  }

  async function cacheCurrentEpisodeOffline() {
    if (offlineBulkRunning) {
      showToast("이미 전체 오프라인 저장이 진행 중이에요!");
      return;
    }
    const ep = getEpById(getCutByNum(state.currentNum).ep);
    const nums = CUTS.filter(c => c.ep === ep.id).map(c => c.num);
    offlineBulkAbort = false;
    await cacheCutNumbers(nums, ep.label);
  }

  if (el.btnOfflineCacheAll) {
    el.btnOfflineCacheAll.addEventListener("click", async () => {
      if (offlineBulkRunning) {
        offlineBulkAbort = true;
        el.btnOfflineCacheAll.textContent = "📥 전체 100컷 (14MB)";
        return;
      }
      offlineBulkRunning = true;
      offlineBulkAbort = false;
      el.btnOfflineCacheAll.textContent = "⏹ 저장 중지";
      try {
        const allNums = CUTS.map(c => c.num);
        await cacheCutNumbers(allNums, "전체 100컷");
      } finally {
        offlineBulkRunning = false;
        offlineBulkAbort = false;
        el.btnOfflineCacheAll.textContent = "📥 전체 100컷 (14MB)";
      }
    });
  }

  if (el.btnOfflineCacheClear) {
    el.btnOfflineCacheClear.addEventListener("click", () => {
      if (!canUseOfflineCache()) return;
      if (offlineBulkRunning) {
        offlineBulkAbort = true;
        return;
      }
      handleTwoStepConfirm(el.btnOfflineCacheClear, "⚠️ 한 번 더 눌러 오프라인 캐시 비우기 확인", async () => {
        try {
          const cache = await openMediaCache();
          const reqs = await cache.keys();
          let removed = 0;
          for (const r of reqs) {
            await cache.delete(r);
            removed++;
          }
          await refreshOfflineCacheStatus();
          showToast(removed > 0 ? "오프라인 컷 캐시를 깨끗하게 비웠어요 🗑" : "비울 오프라인 컷 캐시가 없어요");
        } catch (e) {
          showToast("캐시를 비우지 못했어요");
        }
      });
    });
  }

  // ------------------------------------------------------------------------
  // 3. Webtoon Floating Navigation Dock (#wtFloatDock)
  // ------------------------------------------------------------------------
  function updateWebtoonDock() {
    if (!el.wtFloatDock) return;
    const cut = getCutByNum(state.currentNum);
    const ep = getEpById(cut.ep);
    el.wtDockLabel.textContent = `${ep.label} · ${pad3(cut.num)}컷`;
    el.btnWtDockPrev.disabled = ep.id <= 1;
    el.btnWtDockNext.disabled = ep.id >= EPISODES.length;

    const shouldShow = state.mode === "webtoon" && !state.homeOpen && !state.immersive && el.webtoonView.scrollTop > 220;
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
  // 4. Visual Bookcase / Cover Home View (#homeView)
  // ------------------------------------------------------------------------
  function getActiveStreakCount() {
    const st = state.studyStreak || {};
    const today = getLocalDateKey(0);
    const yesterday = getLocalDateKey(-1);
    if (st.lastDate === today || st.lastDate === yesterday) {
      return Math.max(0, st.count || 0);
    }
    return 0;
  }

  function diagnoseWeakEpisodes() {
    const choiceWrongs = state.wrongQuizzes && Array.isArray(state.wrongQuizzes.choice) ? state.wrongQuizzes.choice : [];
    const dictWrongs = state.wrongQuizzes && Array.isArray(state.wrongQuizzes.dictation) ? state.wrongQuizzes.dictation : [];
    const scored = EPISODES.map(ep => {
      const total = ep.end - ep.start + 1;
      let readInEp = 0;
      for (let n = ep.start; n <= ep.end; n++) if (state.readSet.has(n)) readInEp++;
      const qRec = state.quizPassed[ep.id];
      const quizClear = Boolean(qRec && qRec.best >= qRec.total);
      const wrongCount = choiceWrongs.filter(w => w.startsWith(`${ep.id}:`)).length
        + dictWrongs.filter(w => w.startsWith(`${ep.id}:`)).length;
      let score = 0;
      let reason = "";
      if (wrongCount > 0) {
        score += 100 + wrongCount * 10;
        reason = `오답 ${wrongCount}문항`;
      } else if (!quizClear && readInEp > 0) {
        score += 40 + readInEp;
        reason = "읽음 · 퀴즈 미완료";
      } else if (!quizClear) {
        score += 20;
        reason = "미정화";
      } else if (readInEp < total) {
        score += 10;
        reason = `미독 ${total - readInEp}컷`;
      }
      return { ep, wrongCount, quizClear, readInEp, total, score, reason };
    });
    return scored.filter(x => x.score > 0).sort((a, b) => b.score - a.score || a.ep.id - b.ep.id).slice(0, 3);
  }

  function renderHomeView() {
    const readCount = state.readSet.size;
    const pct = Math.round((readCount / TOTAL_CUTS) * 100);
    const clearedQuizCount = EPISODES.filter(ep => {
      const rec = state.quizPassed[ep.id];
      return rec && rec.best >= rec.total;
    }).length;
    const todayKey = getLocalDateKey(0);
    const streakDays = getActiveStreakCount();
    const dailyDone = Boolean(state.studyStreak && state.studyStreak.dailyDoneDate === todayKey);
    const totalFlashCards = EPISODES.reduce((sum, ep) => sum + (ep.comparisons ? ep.comparisons.length : 0), 0);
    const masteredFlashCount = Array.isArray(state.flashMastered) ? state.flashMastered.length : 0;
    const weakList = diagnoseWeakEpisodes();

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

    const weakChipsHtml = weakList.length
      ? weakList.map(w => `
          <button class="weak-ep-chip ${w.wrongCount > 0 ? "has-wrong" : ""}" type="button" data-home-weak-ep="${w.ep.id}">
            <span>${w.ep.label} · ${escapeHtml(w.ep.shortTopic)}</span>
            <span style="opacity:0.8;font-size:11px;">(${escapeHtml(w.reason)})</span>
          </button>`).join("")
      : `<button class="weak-ep-chip" type="button" id="btnHomeAllStrongQuiz">🏆 전 단원 탄탄! 종합 퀴즈 도전</button>`;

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
              <span class="home-stat-pill streak-pill" id="homeStreakPill">🔥 연속 ${streakDays}일 학습</span>
              <span class="home-stat-pill">📖 읽음 ${readCount} / ${TOTAL_CUTS}컷 (${pct}%)</span>
              <span class="home-stat-pill">✨ 몬스터 정화 ${clearedQuizCount} / ${EPISODES.length}화</span>
              <span class="home-stat-pill">🃏 암기 ${masteredFlashCount} / ${totalFlashCards}장</span>
              <span class="home-stat-pill">★ 즐겨찾기 ${state.bookmarks.size}컷</span>
            </div>
            <div class="home-hero-actions">
              <button class="nav-btn-mobile" id="btnHomeContinue" type="button">
                ▶ 이어보기 (${continueEp.label} ${pad3(continueNum)}컷)
              </button>
              <button class="nav-btn-mobile secondary" id="btnHomeStartFirst" type="button">📖 1컷부터 읽기</button>
              <button class="nav-btn-mobile mint" id="btnHomeOpenBestiary" type="button">👾 몬스터 도감</button>
              <button class="nav-btn-mobile secondary" id="btnHomeOpenFlash" type="button">🃏 암기 카드</button>
              <button class="nav-btn-mobile secondary" id="btnHomeOpenSheet" type="button">📄 요약 학습지</button>
              <button class="nav-btn-mobile secondary" id="btnHomeCopyReport" type="button">📋 학습 요약 복사</button>
            </div>
          </div>
        </section>

        <section class="home-mission-grid" aria-label="오늘의 워밍업과 약점 단원 복습">
          <div class="home-mission-card ${dailyDone ? "is-done" : ""}">
            <div class="home-mission-head">
              <h3 class="home-mission-title">⚡ 오늘의 3문제 워밍업</h3>
              <span class="home-mission-badge ${dailyDone ? "done" : ""}">${dailyDone ? "✅ 오늘 완료" : "매일 새 문제 3문항"}</span>
            </div>
            <p class="home-mission-desc">
              ${dailyDone
                ? `오늘의 맞춤법 워밍업을 완료했어요! 연속 학습 ${streakDays}일째를 이어가고 있어요.`
                : "하루 1분! 오늘 날짜로 엄선된 3가지 단원 맞춤법 문제를 풀고 연속 학습 도전을 이어가 보세요."}
            </p>
            <div>
              <button class="nav-btn-mobile ${dailyDone ? "secondary" : "mint"}" id="btnHomeDailyWarmup" type="button">
                ${dailyDone ? "↻ 오늘의 3문제 다시 풀기" : "⚡ 오늘의 3문제 시작"}
              </button>
            </div>
          </div>

          <div class="home-mission-card">
            <div class="home-mission-head">
              <h3 class="home-mission-title">🎯 약점 단원 자동 진단</h3>
              <span class="home-mission-badge">${weakList.length ? `추천 ${weakList.length}개 단원` : "완벽 달성!"}</span>
            </div>
            <p class="home-mission-desc">
              ${weakList.length
                ? "오답이 있거나 아직 정화하지 못한 단원을 자동으로 골랐어요. 누르면 바로 정화 퀴즈로 이동해요."
                : "11개 단원을 모두 정화하고 오답도 깨끗하게 비웠어요! 전체 종합 테스트로 실력을 뽐내 보세요."}
            </p>
            <div class="home-weak-chips" id="homeWeakChips">
              ${weakChipsHtml}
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
    document.getElementById("btnHomeOpenFlash").addEventListener("click", () => openFlashcards("all"));
    document.getElementById("btnHomeOpenSheet").addEventListener("click", openStudySheet);
    const homeReportBtn = document.getElementById("btnHomeCopyReport");
    if (homeReportBtn) {
      homeReportBtn.addEventListener("click", () => {
        if (typeof copyLearningSummaryReport === "function") copyLearningSummaryReport();
      });
    }
    document.getElementById("btnHomeCloseBack").addEventListener("click", () => setHomeOpen(false));
    document.getElementById("btnHomeDailyWarmup").addEventListener("click", () => {
      state.quizType = "choice";
      openQuizModal("daily");
    });

    const weakChipsWrap = document.getElementById("homeWeakChips");
    if (weakChipsWrap) {
      weakChipsWrap.addEventListener("click", e => {
        const chip = e.target.closest("[data-home-weak-ep]");
        if (chip) {
          openQuizModal(`ep-${parseInt(chip.dataset.homeWeakEp, 10)}`);
          return;
        }
        if (e.target.closest("#btnHomeAllStrongQuiz")) {
          openQuizModal("all");
        }
      });
    }

    document.getElementById("homeBookcaseGrid").addEventListener("click", e => {
      const card = e.target.closest("[data-home-ep]");
      if (!card) return;
      const ep = getEpById(parseInt(card.dataset.homeEp, 10));
      setHomeOpen(false, { silent: true });
      goToCut(ep.start, { closeMobileSidebar: true });
    });
  }

  function setHomeOpen(on, opts = {}) {
    const wasOpen = state.homeOpen;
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
      if (wasOpen && !opts.silent && el.brandHome && typeof el.brandHome.focus === "function") {
        el.brandHome.focus();
      }
    }
    el.menuHomeView.classList.toggle("active-item", state.homeOpen);
    updateWebtoonDock();
    if (typeof updateFullscreenUI === "function") updateFullscreenUI();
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
  // 5. 오타 몬스터 11종 도감 (#bestiaryModal, shortcut C)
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

    const totalWrong = (state.wrongQuizzes.choice || []).length + (state.wrongQuizzes.dictation || []).length;
    el.bestiaryBody.innerHTML = `
      <div class="bestiary-summary">
        <div style="font-size:13.5px;font-weight:800;color:var(--ink);">
          도감 수집 현황: <strong style="color:var(--primary);">발견 ${seenCount} / ${EPISODES.length}</strong> · <strong style="color:var(--mint);">정화 완료 ${purifiedCount} / ${EPISODES.length}</strong>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${totalWrong > 0 ? `<button class="nav-btn-mobile secondary" id="btnBestiaryWrongQuiz" type="button">🎯 오답 복습 (${totalWrong})</button>` : ""}
          <button class="nav-btn-mobile mint" id="btnBestiaryAllQuiz" type="button">🏆 전체 11종 종합 정화 도전</button>
        </div>
      </div>
      <div class="bestiary-grid" id="bestiaryGrid">${cardsHtml}</div>
    `;

    const wrongBtn = document.getElementById("btnBestiaryWrongQuiz");
    if (wrongBtn) {
      wrongBtn.addEventListener("click", () => {
        state.quizType = (state.wrongQuizzes.choice || []).length > 0 ? "choice" : "dictation";
        openQuizModal("wrong");
      });
    }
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
  // 6. '마법 연필' 직접 입력 받아쓰기 퀴즈 모드 (+ TTS & 오답 집중 복습)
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
    const cWrong = (state.wrongQuizzes.choice || []).length;
    const dWrong = (state.wrongQuizzes.dictation || []).length;
    return `<div class="quiz-type-tabs" id="quizTypeTabs" role="tablist" aria-label="퀴즈 유형 선택">
      <button class="quiz-type-btn ${isChoice ? "active" : ""}" type="button" data-quiz-type="choice" role="tab" aria-selected="${isChoice}">⚡ 객관식 정화${cWrong ? ` (오답 ${cWrong})` : ""}</button>
      <button class="quiz-type-btn ${!isChoice ? "active" : ""}" type="button" data-quiz-type="dictation" role="tab" aria-selected="${!isChoice}">✏️ 마법 연필 받아쓰기${dWrong ? ` (오답 ${dWrong})` : ""}</button>
    </div>`;
  }

  function bindQuizTypeTabs(modeKey) {
    const tabs = document.getElementById("quizTypeTabs");
    if (!tabs) return;
    tabs.addEventListener("click", e => {
      const btn = e.target.closest("[data-quiz-type]");
      if (!btn || btn.dataset.quizType === state.quizType) return;
      state.quizType = btn.dataset.quizType;
      updateQuizModeOptions();
      startQuizSession(modeKey);
    });
  }

  let dictationSession = null;

  function startDictationSession(modeKey) {
    updateQuizModeOptions();
    el.quizModeSelect.value = modeKey;
    stopSpeech();
    let items = [];
    let title = "";
    let recordKey = modeKey;

    if (modeKey === "daily") {
      const todayKey = getLocalDateKey(0);
      title = "⚡ 오늘의 3문제 받아쓰기 워밍업";
      recordKey = "daily";
      const seeded = getDailySeededIndices(todayKey, EPISODES.length, 3);
      items = seeded.indices.map(epIdx => {
        const ep = EPISODES[epIdx];
        const list = ep.dictations || [];
        const pickIdx = (seeded.seed + ep.id) % Math.max(1, list.length);
        const pick = list[pickIdx] || list[0];
        if (!pick) return null;
        return { ...pick, epLabel: `${ep.label} · ${ep.shortTopic}`, epId: ep.id, wrongId: `${ep.id}:${pickIdx}` };
      }).filter(Boolean);
    } else if (modeKey === "wrong") {
      title = "🎯 마법 연필 받아쓰기 오답 집중 복습";
      recordKey = "wrong";
      items = (state.wrongQuizzes.dictation || []).map(wid => {
        const [epStr, idxStr] = wid.split(":");
        const ep = EP_MAP.get(parseInt(epStr, 10));
        const dIdx = parseInt(idxStr, 10);
        if (!ep || !ep.dictations || !ep.dictations[dIdx]) return null;
        return { ...ep.dictations[dIdx], epLabel: `${ep.label} · ${ep.shortTopic}`, epId: ep.id, wrongId: wid };
      }).filter(Boolean);
    } else if (modeKey === "all") {
      title = "✏️ 전체 11화 마법 연필 종합 받아쓰기";
      items = EPISODES.map(ep => {
        const list = ep.dictations || [];
        const pickIdx = Math.floor(Math.random() * list.length);
        const pick = list[pickIdx] || list[0];
        if (!pick) return null;
        return { ...pick, epLabel: `${ep.label} · ${ep.shortTopic}`, epId: ep.id, wrongId: `${ep.id}:${pickIdx}` };
      }).filter(Boolean);
    } else {
      const epId = parseInt(modeKey.replace("ep-", ""), 10) || 1;
      const ep = getEpById(epId);
      recordKey = ep.id;
      title = `${ep.label} · 마법 연필 받아쓰기`;
      items = (ep.dictations || []).map((d, idx) => ({ ...d, epLabel: `${ep.label} · ${ep.topic}`, epId: ep.id, wrongId: `${ep.id}:${idx}` }));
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
    stopSpeech();
    const tabsHtml = getQuizTypeTabsHtml();

    if (s.modeKey === "wrong" && s.items.length === 0) {
      el.quizBody.innerHTML = `${tabsHtml}
        <div class="quiz-result-box">
          <div style="font-size:44px;margin-bottom:4px;">✏️✨</div>
          <div class="quiz-result-msg">틀린 받아쓰기 문제가 하나도 없어요!</div>
          <p style="margin:0 0 16px;font-size:13px;color:var(--ink-muted);font-weight:600;">
            전체 11화 종합 받아쓰기에 도전해 볼까요?
          </p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            <button class="nav-btn-mobile" type="button" id="btnEmptyDictAll">✏️ 전체 11화 받아쓰기</button>
            <button class="nav-btn-mobile secondary" type="button" id="btnEmptyDictChoice">⚡ 객관식 오답 보기</button>
          </div>
        </div>
      `;
      bindQuizTypeTabs(s.modeKey);
      document.getElementById("btnEmptyDictAll").addEventListener("click", () => startDictationSession("all"));
      document.getElementById("btnEmptyDictChoice").addEventListener("click", () => {
        state.quizType = "choice";
        startQuizSession("wrong");
      });
      return;
    }

    if (s.index >= s.items.length) {
      const perfect = s.score === s.items.length;
      if (s.recordKey === "daily") {
        touchStudyStreak();
        state.studyStreak.dailyDoneDate = getLocalDateKey(0);
        saveState({ preserveLastCut: state.resumePending });
        updateQuizModeOptions();
        if (state.homeOpen) renderHomeView();
      } else if (perfect && typeof s.recordKey === "number") {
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
      const remainWrong = (state.wrongQuizzes.dictation || []).length;

      el.quizBody.innerHTML = `${tabsHtml}
        <div class="quiz-result-box">
          <div style="font-size:44px;margin-bottom:4px;">${perfect ? "✏️✨🎉" : "📝"}</div>
          <div style="font-size:13px;font-weight:800;color:var(--ink-muted);">${escapeHtml(s.title)}</div>
          <div class="quiz-result-score">${s.score} / ${s.items.length}</div>
          <div class="quiz-result-msg">
            ${s.recordKey === "daily"
              ? `오늘의 3문제 받아쓰기 워밍업 완료! 🔥 연속 ${getActiveStreakCount()}일 학습 중이에요!`
              : s.recordKey === "wrong"
              ? (perfect ? "받아쓰기 오답을 모두 완벽하게 정복했어요! 🎓" : `맞힌 문장은 오답함에서 졸업했어요! 남은 오답 ${remainWrong}문항을 다시 써 볼까요?`)
              : (perfect
                ? "마법 연필 완벽 성공! 직접 써서 오타 몬스터를 정화했어요! ★"
                : "아주 잘했어요! 틀린 표현은 오답 복습함에 자동 저장되었어요.")}
          </div>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            <button class="nav-btn-mobile secondary" type="button" id="btnDictRetry">다시 쓰기</button>
            ${remainWrong > 0 && s.recordKey !== "wrong" ? `<button class="nav-btn-mobile" type="button" id="btnDictGoWrong">🎯 오답 ${remainWrong}문항 복습</button>` : ""}
            ${typeof s.recordKey === "number" ? `<button class="nav-btn-mobile secondary" type="button" id="btnDictTip">핵심 비법 보기</button>` : ""}
            ${nextEpId ? `<button class="nav-btn-mobile" type="button" id="btnDictNextEp">${nextEpId}화 받아쓰기 →</button>` : `<button class="nav-btn-mobile mint" type="button" id="btnDictCert">🏅 수호대 임명장 보기</button>`}
          </div>
        </div>
      `;

      bindQuizTypeTabs(s.modeKey);
      document.getElementById("btnDictRetry").addEventListener("click", () => startDictationSession(s.modeKey));
      const wrongBtn = document.getElementById("btnDictGoWrong");
      if (wrongBtn) wrongBtn.addEventListener("click", () => startDictationSession("wrong"));
      const tipBtn = document.getElementById("btnDictTip");
      if (tipBtn) tipBtn.addEventListener("click", () => openStudyTipModal(s.recordKey));
      const nextBtn = document.getElementById("btnDictNextEp");
      if (nextBtn) nextBtn.addEventListener("click", () => startDictationSession(`ep-${nextEpId}`));
      const certBtn = document.getElementById("btnDictCert");
      if (certBtn) certBtn.addEventListener("click", () => openCertModal());
      return;
    }

    const item = s.items[s.index];
    const epObj = getEpById(item.epId || parseInt(String(item.wrongId || "1").split(":")[0], 10) || 1);
    const pct = Math.round((s.index / s.items.length) * 100);
    const primaryAnswer = item.answers[0];
    const spokenSentence = `${item.before}${primaryAnswer}${item.after}`.trim();
    const hintText = `초성 힌트: ${getKoreanInitials(primaryAnswer)} (${primaryAnswer.length}글자)`;
    const wrongCnt = (state.wrongQuizzes.dictation || []).length;
    const wrongBannerHtml = s.modeKey !== "wrong" && wrongCnt > 0
      ? `<div class="wrong-review-banner">
          <span>🎯 틀린 받아쓰기 ${wrongCnt}문항이 오답 복습함에 있어요</span>
          <button class="icon-btn compact active" type="button" id="btnDictQuickWrong">오답만 다시 쓰기</button>
        </div>`
      : "";

    el.quizBody.innerHTML = `${tabsHtml}${wrongBannerHtml}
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
        <div class="dictation-tts-row">
          <button class="tts-btn" id="btnDictSpeak" type="button" title="바른 문장 소리 내어 듣기">🔊 문장 듣기</button>
          <button class="tts-btn" id="btnDictSpeakSlow" type="button" title="천천히 또박또박 듣기">🐢 천천히 듣기</button>
        </div>
      </div>
      <div class="dictation-input-row">
        <input type="text" class="dictation-input" id="dictationInput" aria-label="바른 우리말 표현 입력" autocomplete="off" spellcheck="false" placeholder="바른 표현을 직접 입력하고 Enter...">
        <button class="nav-btn-mobile" id="btnDictationSubmit" type="button" style="height:44px;padding:0 18px;">정화!</button>
      </div>
      <div class="dictation-hint-row">
        <span id="dictationHintText">${s.hintShown ? escapeHtml(hintText) : "어려우면 초성 힌트를 눌러 볼 수 있어요."}</span>
        <button class="icon-btn compact" id="btnDictationHint" type="button">💡 초성 힌트</button>
      </div>
      <div class="quiz-feedback" id="dictationFeedback"></div>
      <div class="quiz-post-actions">
        <button class="nav-btn-mobile secondary quiz-tip-jump-btn" id="btnDictTipJump" type="button">
          📖 비법 만화 ${pad3(epObj.tipCut)}컷 보기
        </button>
        <button class="nav-btn-mobile" id="btnDictationNext" type="button" style="display:none;margin-left:auto;">
          ${s.index + 1 === s.items.length ? "결과 보기 →" : "다음 문제 →"}
        </button>
      </div>
    `;

    bindQuizTypeTabs(s.modeKey);
    const quickWrong = document.getElementById("btnDictQuickWrong");
    if (quickWrong) quickWrong.addEventListener("click", () => startDictationSession("wrong"));

    const dictSpeakBtn = document.getElementById("btnDictSpeak");
    const dictSpeakSlowBtn = document.getElementById("btnDictSpeakSlow");
    dictSpeakBtn.addEventListener("click", () => speakKorean(spokenSentence, null, dictSpeakBtn));
    dictSpeakSlowBtn.addEventListener("click", () => {
      const slowRate = Math.max(0.62, (typeof state.ttsRate === "number" ? state.ttsRate : 0.96) * 0.78);
      speakKorean(spokenSentence, slowRate, dictSpeakSlowBtn);
    });

    const inputEl = document.getElementById("dictationInput");
    const submitBtn = document.getElementById("btnDictationSubmit");
    const hintBtn = document.getElementById("btnDictationHint");
    const hintTextEl = document.getElementById("dictationHintText");
    const feedbackEl = document.getElementById("dictationFeedback");
    const tipJumpBtn = document.getElementById("btnDictTipJump");
    const nextBtn = document.getElementById("btnDictationNext");
    s.advancing = false;

    if (tipJumpBtn) {
      tipJumpBtn.addEventListener("click", () => {
        closeModal(el.quizModal);
        goToCut(epObj.tipCut);
        showToast(`${epObj.label} 비법 만화 ${pad3(epObj.tipCut)}컷으로 이동했어요 📖`);
      });
    }

    setTimeout(() => inputEl.focus(), 30);

    hintBtn.addEventListener("click", () => {
      s.hintShown = true;
      hintTextEl.textContent = hintText;
      hintTextEl.style.color = "var(--primary)";
      inputEl.focus();
    });

    const submitAnswer = () => {
      if (s.answered) {
        if (!s.advancing) nextBtn.click();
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
      recordQuizWrongState("dictation", item.wrongId, isCorrect);
      playSfx(isCorrect ? "correct" : "wrong");

      inputEl.disabled = true;
      submitBtn.disabled = true;
      hintBtn.disabled = true;
      feedbackEl.className = `quiz-feedback show ${isCorrect ? "is-good" : "is-bad"}`;
      feedbackEl.textContent = isCorrect
        ? `⭕ 정답 (‘${primaryAnswer}’)! ${item.explain}`
        : `❌ 정답은 ‘${primaryAnswer}’이에요! ${item.explain}`;
      if (tipJumpBtn) tipJumpBtn.style.display = "inline-flex";
      nextBtn.style.display = "inline-flex";
      requestAnimationFrame(() => {
        if (document.contains(nextBtn)) nextBtn.focus();
      });
    };

    submitBtn.addEventListener("click", submitAnswer);
    inputEl.addEventListener("keydown", e => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.altKey && e.key.toLowerCase() === "r") {
        e.preventDefault();
        speakKorean(spokenSentence, null, dictSpeakBtn);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        submitAnswer();
      }
    });

    nextBtn.addEventListener("click", () => {
      if (s.advancing) return;
      s.advancing = true;
      nextBtn.disabled = true;
      if (typeof suppressModalBackdropClose === "function") suppressModalBackdropClose(480);
      s.index++;
      s.answered = false;
      s.hintShown = false;
      renderDictationStep();
    });
  }

  // ------------------------------------------------------------------------
  // 7. 11화 맞춤법 핵심 요약 · 화별 1장 집중 · 오답 집중 학습지 인쇄
  // ------------------------------------------------------------------------
  let sheetMode = "student"; // "student" | "teacher"
  let sheetScope = "all"; // "all" | "wrong" | "ep-1".."ep-11"

  function getWrongSheetCounts() {
    const c = (state.wrongQuizzes && Array.isArray(state.wrongQuizzes.choice)) ? state.wrongQuizzes.choice.length : 0;
    const d = (state.wrongQuizzes && Array.isArray(state.wrongQuizzes.dictation)) ? state.wrongQuizzes.dictation.length : 0;
    return { choiceCount: c, dictCount: d, total: c + d };
  }

  function populateSheetScopeSelect() {
    if (!el.sheetScopeSelect) return;
    const { total } = getWrongSheetCounts();
    const opts = [`<option value="all">전체 11화 총정리</option>`];
    if (total > 0 || sheetScope === "wrong") {
      opts.push(`<option value="wrong">🎯 내 오답 집중 학습지 (${total}문항)</option>`);
    }
    EPISODES.forEach(ep => {
      opts.push(`<option value="ep-${ep.id}">${ep.label} · ${escapeHtml(ep.shortTopic)} (1장 집중)</option>`);
    });
    el.sheetScopeSelect.innerHTML = opts.join("");
    if (sheetScope === "wrong" && total === 0 && !el.sheetScopeSelect.querySelector('option[value="wrong"]')) {
      sheetScope = "all";
    }
    el.sheetScopeSelect.value = sheetScope;
  }
  populateSheetScopeSelect();

  function renderStudySheet() {
    populateSheetScopeSelect();
    const todayStr = new Date().toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
    const studentLine = state.studentName.trim() || "________________";
    const isTeacher = sheetMode === "teacher";

    if (el.sheetScopeSelect) el.sheetScopeSelect.value = sheetScope;

    if (el.sheetModeGroup) {
      el.sheetModeGroup.querySelectorAll("[data-sheet-mode]").forEach(btn => {
        const active = btn.dataset.sheetMode === sheetMode;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-selected", String(active));
      });
    }

    if (sheetScope === "wrong") {
      const choiceItems = (state.wrongQuizzes.choice || []).map(wid => {
        const [epStr, idxStr] = wid.split(":");
        const ep = EP_MAP.get(parseInt(epStr, 10));
        const q = ep && ep.quizzes && ep.quizzes[parseInt(idxStr, 10)];
        return q ? { ep, q } : null;
      }).filter(Boolean);

      const dictItems = (state.wrongQuizzes.dictation || []).map(wid => {
        const [epStr, idxStr] = wid.split(":");
        const ep = EP_MAP.get(parseInt(epStr, 10));
        const d = ep && ep.dictations && ep.dictations[parseInt(idxStr, 10)];
        return d ? { ep, d } : null;
      }).filter(Boolean);

      const totalWrong = choiceItems.length + dictItems.length;
      if (totalWrong === 0) {
        el.sheetBody.innerHTML = `
          <div class="study-sheet-paper" id="studySheetPaper" style="text-align:center;padding:34px 20px;">
            <div style="font-size:38px;margin-bottom:8px;">🎉✨</div>
            <h4 style="margin:0 0 8px;font-family:var(--font-display);font-size:20px;color:#1E3A8A;">오답 노트가 깨끗하게 비어 있어요!</h4>
            <p style="margin:0 0 16px;font-size:13px;color:#4B5563;font-weight:600;">퀴즈에서 틀린 문제가 생기면 이곳에서 자동으로 나만의 오답 집중 학습지를 인쇄할 수 있어요.</p>
            <button class="nav-btn-mobile" type="button" id="btnSheetBackToAll">전체 11화 총정리 보기</button>
          </div>
        `;
        const backBtn = document.getElementById("btnSheetBackToAll");
        if (backBtn) backBtn.addEventListener("click", () => { sheetScope = "all"; renderStudySheet(); });
        return;
      }

      const epSet = Array.from(new Set([...choiceItems.map(x => x.ep.label), ...dictItems.map(x => x.ep.label)]));
      const choiceSectionHtml = choiceItems.length
        ? `<div class="sheet-practice">
            <h5>✏️ 1. 객관식 오답 다시 풀기 (알맞은 말에 ○표 하세요)</h5>
            <ol>${choiceItems.map(({ ep, q }) =>
              `<li><strong>[${ep.label}]</strong> ${escapeHtml(q.q)} &nbsp;[ ${q.choices.map(escapeHtml).join(" / ")} ]</li>`
            ).join("")}</ol>
          </div>`
        : "";

      const dictSectionHtml = dictItems.length
        ? `<div class="sheet-practice">
            <h5>✍️ ${choiceItems.length ? "2" : "1"}. 마법 연필 받아쓰기 오답 다시 쓰기</h5>
            <ol>${dictItems.map(({ ep, d }) =>
              `<li><strong>[${ep.label}]</strong> ${escapeHtml(d.before)}<span style="color:#DC2626;text-decoration:underline wavy #DC2626;font-weight:800;">${escapeHtml(d.wrong)}</span>${escapeHtml(d.after)} &nbsp;→&nbsp; <span class="sheet-write-line"></span></li>`
            ).join("")}</ol>
          </div>`
        : "";

      const teacherAnswerHtml = isTeacher
        ? `<div class="sheet-answer-key" id="sheetAnswerKey">
            <h5>✅ 교사용 오답 정답 및 해설 (총 ${totalWrong}문항)</h5>
            <ol>
              ${choiceItems.map(({ ep, q }) =>
                `<li>[고르기 · ${ep.label}] <strong>${escapeHtml(q.choices[q.answer])}</strong> — ${escapeHtml(q.explain)}</li>`
              ).join("")}
              ${dictItems.map(({ ep, d }) =>
                `<li>[받아쓰기 · ${ep.label}] <strong>${escapeHtml(d.answers[0])}</strong> — ${escapeHtml(d.explain)}</li>`
              ).join("")}
            </ol>
          </div>`
        : "";

      el.sheetBody.innerHTML = `
        <div class="study-sheet-paper" id="studySheetPaper">
          <div class="sheet-header">
            <h4>오타 몬스터 내 오답 집중 복습 학습지 (${totalWrong}문항${isTeacher ? " · 교사용" : ""})</h4>
            <p>날짜: ${escapeHtml(todayStr)} &nbsp;&nbsp;|&nbsp;&nbsp; ${isTeacher ? "교사용 (정답·해설 포함)" : `학년·반 / 이름: ${escapeHtml(studentLine)}`}</p>
          </div>

          <div class="sheet-ep-banner">
            <div class="sheet-ep-banner-kicker">🎯 맞춤 오답 클리닉 · 출제 단원: ${escapeHtml(epSet.join(", "))}</div>
            <div class="sheet-ep-banner-rule">틀렸던 ${totalWrong}문항만 집중 복습해서 오타 몬스터를 완전히 정화해 보세요!</div>
          </div>

          ${choiceSectionHtml}
          ${dictSectionHtml}
          ${teacherAnswerHtml}
        </div>
      `;
      return;
    }

    if (sheetScope !== "all") {
      const epId = parseInt(sheetScope.replace("ep-", ""), 10) || 1;
      const ep = getEpById(epId);
      const compRowsHtml = ep.comparisons.map(c => `<tr>
        <td style="font-weight:900;white-space:nowrap;">${escapeHtml(c.word)}</td>
        <td>${escapeHtml(c.meaning)}</td>
        <td><div class="sheet-good">✓ ${escapeHtml(c.good)}</div><div class="sheet-bad">✕ ${escapeHtml(c.bad)}</div></td>
      </tr>`).join("");

      const choiceItems = ep.quizzes || [];
      const dictItems = ep.dictations || [];

      const choiceHtml = choiceItems.map(q =>
        `<li>${escapeHtml(q.q)} &nbsp;[ ${q.choices.map(escapeHtml).join(" / ")} ]</li>`
      ).join("");

      const dictHtml = dictItems.map(d =>
        `<li>${escapeHtml(d.before)}<span style="color:#DC2626;text-decoration:underline wavy #DC2626;font-weight:800;">${escapeHtml(d.wrong)}</span>${escapeHtml(d.after)} &nbsp;→&nbsp; <span class="sheet-write-line"></span></li>`
      ).join("");

      const teacherAnswerHtml = isTeacher
        ? `<div class="sheet-answer-key" id="sheetAnswerKey">
            <h5>✅ 교사용 정답 및 해설 (${ep.label} · 총 ${choiceItems.length + dictItems.length}문항)</h5>
            <ol>
              ${choiceItems.map(q =>
                `<li>[고르기] <strong>${escapeHtml(q.choices[q.answer])}</strong> — ${escapeHtml(q.explain)}</li>`
              ).join("")}
              ${dictItems.map(d =>
                `<li>[받아쓰기] <strong>${escapeHtml(d.answers[0])}</strong> — ${escapeHtml(d.explain)}</li>`
              ).join("")}
            </ol>
          </div>`
        : "";

      el.sheetBody.innerHTML = `
        <div class="study-sheet-paper" id="studySheetPaper">
          <div class="sheet-header">
            <h4>오타 몬스터 ${ep.label} 단원 집중 학습지 · ${escapeHtml(ep.shortTopic)}${isTeacher ? " (교사용)" : ""}</h4>
            <p>날짜: ${escapeHtml(todayStr)} &nbsp;&nbsp;|&nbsp;&nbsp; ${isTeacher ? "교사용 (정답·해설 포함)" : `학년·반 / 이름: ${escapeHtml(studentLine)}`}</p>
          </div>

          <div class="sheet-ep-banner">
            <div class="sheet-ep-banner-kicker">${ep.label} · 👾 ${escapeHtml(ep.monster)} 격파 핵심 비법</div>
            <div class="sheet-ep-banner-rule">${escapeHtml(ep.ruleBadge)}</div>
            <p class="sheet-ep-banner-summary">${escapeHtml(ep.summary)}</p>
          </div>

          <table class="sheet-table">
            <thead>
              <tr>
                <th>핵심 표현</th>
                <th>뜻과 구별 방법</th>
                <th>바른 표현 (✓) / 틀린 표현 (✕)</th>
              </tr>
            </thead>
            <tbody>
              ${compRowsHtml}
            </tbody>
          </table>

          <div class="sheet-practice">
            <h5>✏️ 1. 알맞은 말 고르기 (알맞은 표현에 ○표 하세요)</h5>
            <ol>${choiceHtml}</ol>
          </div>

          <div class="sheet-practice">
            <h5>✍️ 2. 마법 연필 바르게 고쳐 쓰기 (밑줄 친 오타를 바르게 써 보세요)</h5>
            <ol>${dictHtml}</ol>
          </div>

          ${teacherAnswerHtml}
        </div>
      `;
      return;
    }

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
    const practiceItems = practiceEps.map(epId => {
      const ep = getEpById(epId);
      return { ep, q: ep.quizzes[0] };
    });

    const practiceHtml = practiceItems.map(({ q }) =>
      `<li>${escapeHtml(q.q)} &nbsp;[ ${q.choices.map(escapeHtml).join(" / ")} ]</li>`
    ).join("");

    const teacherAnswerHtml = isTeacher
      ? `<div class="sheet-answer-key" id="sheetAnswerKey">
          <h5>✅ 교사용 정답 및 해설</h5>
          <ol>
            ${practiceItems.map(({ ep, q }) =>
              `<li><strong>${escapeHtml(q.choices[q.answer])}</strong> (${ep.label}) — ${escapeHtml(q.explain)}</li>`
            ).join("")}
          </ol>
        </div>`
      : "";

    el.sheetBody.innerHTML = `
      <div class="study-sheet-paper" id="studySheetPaper">
        <div class="sheet-header">
          <h4>오타 몬스터 우리말 맞춤법 핵심 요약 학습지 (11화 총정리${isTeacher ? " · 교사용" : ""})</h4>
          <p>날짜: ${escapeHtml(todayStr)} &nbsp;&nbsp;|&nbsp;&nbsp; ${isTeacher ? "교사용 (정답·해설 포함)" : `학년·반 / 이름: ${escapeHtml(studentLine)}`}</p>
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
        ${teacherAnswerHtml}
      </div>
    `;
  }

  function openStudySheet(scopeOverride) {
    if (typeof scopeOverride === "string" && scopeOverride) {
      sheetScope = scopeOverride;
    }
    renderStudySheet();
    openModal(el.sheetModal);
  }

  function printStudySheet() {
    document.body.classList.add("printing-sheet");
    window.print();
    setTimeout(() => document.body.classList.remove("printing-sheet"), 1200);
  }

  // Ctrl+P safety: auto-toggle printing-sheet whenever #sheetModal is open so Ctrl+P never prints blank
  window.addEventListener("beforeprint", () => {
    if (el.sheetModal && el.sheetModal.classList.contains("show")) {
      document.body.classList.add("printing-sheet");
    } else {
      document.body.classList.remove("printing-sheet");
    }
  });
  window.addEventListener("afterprint", () => {
    document.body.classList.remove("printing-sheet");
  });

  if (el.sheetScopeSelect) {
    el.sheetScopeSelect.addEventListener("change", () => {
      sheetScope = el.sheetScopeSelect.value || "all";
      renderStudySheet();
    });
  }

  if (el.sheetModeGroup) {
    el.sheetModeGroup.addEventListener("click", e => {
      const btn = e.target.closest("[data-sheet-mode]");
      if (!btn || btn.dataset.sheetMode === sheetMode) return;
      sheetMode = btn.dataset.sheetMode;
      renderStudySheet();
    });
  }

  el.menuStudySheet.addEventListener("click", () => {
    closeMoreMenu();
    openStudySheet();
  });
  el.btnSheetClose.addEventListener("click", () => closeModal(el.sheetModal));
  el.btnPrintSheet.addEventListener("click", printStudySheet);

  // ------------------------------------------------------------------------
  // 8. Serverless Progress Backup / Restore & Short Sync Code (#backupModal)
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
      w: state.wrongQuizzes,
      n: state.studentName,
      t: state.theme
    };
    if (state.studyStreak && (state.studyStreak.count > 0 || state.studyStreak.lastDate || state.studyStreak.dailyDoneDate)) {
      compact.s = {
        c: Math.max(0, Math.floor(state.studyStreak.count || 0)),
        l: String(state.studyStreak.lastDate || "").slice(0, 16),
        d: String(state.studyStreak.dailyDoneDate || "").slice(0, 16)
      };
    }
    if (Array.isArray(state.flashMastered) && state.flashMastered.length > 0) {
      compact.f = state.flashMastered.slice();
    }
    if (state.uiFontSize && state.uiFontSize !== "normal") {
      compact.u = state.uiFontSize;
    }
    if (typeof state.ttsRate === "number" && Math.abs(state.ttsRate - 0.96) > 0.02) {
      compact.v = Number(state.ttsRate.toFixed(2));
    }
    return "OTA2-" + utf8ToBase64Url(JSON.stringify(compact));
  }

  function isPlainObject(v) {
    return Boolean(v) && typeof v === "object" && !Array.isArray(v);
  }

  function validateImportPayload(data, isFullJson = false) {
    if (!isPlainObject(data)) {
      throw new Error("백업 데이터 형식이 올바르지 않아요.");
    }
    if (isFullJson && data.version !== undefined) {
      if (typeof data.version !== "number" || !Number.isFinite(data.version) || data.version < 1 || data.version > 2) {
        throw new Error("지원하지 않는 백업 버전이에요. (지원 버전: v1~v2)");
      }
    }

    const recognizedKeys = isFullJson
      ? ["version", "lastCut", "read", "bookmarks", "notes", "quizPassed", "wrongQuizzes", "studyStreak", "flashMastered", "masksByCut", "drawByCut", "classGame", "studentName", "theme", "uiFontSize", "ttsRate", "brightness", "blueLight", "sfxEnabled", "spreadMode", "wtSeamless", "wtWidth", "wtAutoAppend", "skipIntro"]
      : ["c", "r", "b", "q", "w", "n", "t", "s", "f", "u", "v"];
    const hasRecognized = recognizedKeys.some(k => Object.prototype.hasOwnProperty.call(data, k));
    if (!hasRecognized) {
      throw new Error("오타 몬스터 학습만화 백업 데이터가 아니에요.");
    }

    const readArr = isFullJson ? data.read : data.r;
    const bmArr = isFullJson ? data.bookmarks : data.b;
    const quizObj = isFullJson ? data.quizPassed : data.q;
    const wrongObj = isFullJson ? data.wrongQuizzes : data.w;
    const nameStr = isFullJson ? data.studentName : data.n;
    const themeStr = isFullJson ? data.theme : data.t;
    const lastCut = isFullJson ? data.lastCut : data.c;
    const streakObj = isFullJson ? data.studyStreak : data.s;
    const flashArr = isFullJson ? data.flashMastered : data.f;
    const uiFontStr = isFullJson ? data.uiFontSize : data.u;
    const ttsRateVal = isFullJson ? data.ttsRate : data.v;

    const patch = {};

    if (readArr !== undefined) {
      if (!Array.isArray(readArr)) throw new Error("읽음 기록(read) 형식이 손상되었어요.");
      const cleanRead = new Set();
      readArr.forEach(n => {
        const num = typeof n === "number" ? Math.floor(n) : NaN;
        if (Number.isInteger(num) && num >= 1 && num <= TOTAL_CUTS) cleanRead.add(num);
      });
      patch.read = Array.from(cleanRead).sort((a, b) => a - b);
    }

    if (bmArr !== undefined) {
      if (!Array.isArray(bmArr)) throw new Error("즐겨찾기(bookmarks) 형식이 손상되었어요.");
      const cleanBm = new Set();
      bmArr.forEach(n => {
        const num = typeof n === "number" ? Math.floor(n) : NaN;
        if (Number.isInteger(num) && num >= 1 && num <= TOTAL_CUTS) cleanBm.add(num);
      });
      patch.bookmarks = Array.from(cleanBm).sort((a, b) => a - b);
    }

    if (quizObj !== undefined) {
      if (!isPlainObject(quizObj)) throw new Error("퀴즈 기록(quizPassed) 형식이 손상되었어요.");
      const cleanQuiz = {};
      Object.entries(quizObj).forEach(([k, v]) => {
        if (!isPlainObject(v)) return;
        const total = typeof v.total === "number" && v.total > 0 ? Math.min(100, Math.floor(v.total)) : 0;
        const best = typeof v.best === "number" && v.best >= 0 ? Math.min(total || 100, Math.floor(v.best)) : 0;
        if (total > 0) cleanQuiz[k] = { best, total };
      });
      patch.quizPassed = cleanQuiz;
    }

    if (wrongObj !== undefined) {
      if (!isPlainObject(wrongObj)) throw new Error("오답 기록(wrongQuizzes) 형식이 손상되었어요.");
      patch.wrongQuizzes = {
        choice: Array.isArray(wrongObj.choice) ? Array.from(new Set(wrongObj.choice.filter(x => typeof x === "string" && x.length <= 20))) : [],
        dictation: Array.isArray(wrongObj.dictation) ? Array.from(new Set(wrongObj.dictation.filter(x => typeof x === "string" && x.length <= 20))) : []
      };
    }

    if (nameStr !== undefined) {
      if (typeof nameStr !== "string") throw new Error("학생 이름(studentName) 형식이 손상되었어요.");
      patch.studentName = nameStr.replace(/\s+/g, " ").trim().slice(0, 24);
    }

    if (themeStr !== undefined && (themeStr === "light" || themeStr === "sepia" || themeStr === "dark")) {
      patch.theme = themeStr;
    }

    if (typeof lastCut === "number" && Number.isFinite(lastCut) && lastCut >= 1 && lastCut <= TOTAL_CUTS) {
      patch.lastCut = Math.floor(lastCut);
    }

    if (streakObj !== undefined) {
      if (!isPlainObject(streakObj)) throw new Error("학습 연속 기록 형식이 손상되었어요.");
      const rawCount = isFullJson ? streakObj.count : (streakObj.count !== undefined ? streakObj.count : streakObj.c);
      const rawLast = isFullJson ? streakObj.lastDate : (streakObj.lastDate !== undefined ? streakObj.lastDate : streakObj.l);
      const rawDaily = isFullJson ? streakObj.dailyDoneDate : (streakObj.dailyDoneDate !== undefined ? streakObj.dailyDoneDate : streakObj.d);
      patch.studyStreak = {
        count: typeof rawCount === "number" && Number.isFinite(rawCount) && rawCount >= 0 ? Math.floor(rawCount) : 0,
        lastDate: typeof rawLast === "string" ? rawLast.slice(0, 16) : "",
        dailyDoneDate: typeof rawDaily === "string" ? rawDaily.slice(0, 16) : ""
      };
    }

    if (flashArr !== undefined) {
      if (!Array.isArray(flashArr)) throw new Error("암기 카드 기록 형식이 손상되었어요.");
      patch.flashMastered = Array.from(new Set(flashArr.filter(x => typeof x === "string" && x.length <= 20)));
    }

    if (uiFontStr === "normal" || uiFontStr === "large") patch.uiFontSize = uiFontStr;
    if (typeof ttsRateVal === "number" && Number.isFinite(ttsRateVal)) patch.ttsRate = Math.max(0.6, Math.min(1.4, ttsRateVal));

    if (isFullJson) {
      if (data.notes !== undefined) {
        if (!isPlainObject(data.notes)) throw new Error("컷 메모(notes) 형식이 손상되었어요.");
        const cleanNotes = {};
        Object.entries(data.notes).forEach(([k, v]) => {
          const cutNum = parseInt(k, 10);
          if (cutNum >= 1 && cutNum <= TOTAL_CUTS && typeof v === "string") {
            const trimmed = v.trim().slice(0, 200);
            if (trimmed) cleanNotes[cutNum] = trimmed;
          }
        });
        patch.notes = cleanNotes;
      }

      if (data.masksByCut !== undefined) {
        if (!isPlainObject(data.masksByCut)) throw new Error("가림막 기록 형식이 손상되었어요.");
        patch.masksByCut = data.masksByCut;
      }

      if (data.drawByCut !== undefined) {
        if (!isPlainObject(data.drawByCut)) throw new Error("판서 기록 형식이 손상되었어요.");
        patch.drawByCut = data.drawByCut;
      }

      if (data.classGame !== undefined) {
        if (!isPlainObject(data.classGame)) throw new Error("학급 점수판 형식이 손상되었어요.");
        const cg = { ...state.classGame };
        if (typeof data.classGame.teamAName === "string") cg.teamAName = data.classGame.teamAName.replace(/\s+/g, " ").trim().slice(0, 10) || "청팀";
        if (typeof data.classGame.teamBName === "string") cg.teamBName = data.classGame.teamBName.replace(/\s+/g, " ").trim().slice(0, 10) || "백팀";
        if (typeof data.classGame.scoreA === "number" && Number.isFinite(data.classGame.scoreA)) cg.scoreA = Math.max(0, Math.floor(data.classGame.scoreA));
        if (typeof data.classGame.scoreB === "number" && Number.isFinite(data.classGame.scoreB)) cg.scoreB = Math.max(0, Math.floor(data.classGame.scoreB));
        if (typeof data.classGame.timerPreset === "number" && Number.isFinite(data.classGame.timerPreset)) cg.timerPreset = Math.max(5, Math.min(300, Math.round(data.classGame.timerPreset)));
        if (typeof data.classGame.bigTimer === "boolean") cg.bigTimer = data.classGame.bigTimer;
        if (typeof data.classGame.pickerMax === "number" && Number.isFinite(data.classGame.pickerMax)) cg.pickerMax = Math.max(2, Math.min(60, Math.round(data.classGame.pickerMax)));
        patch.classGame = cg;
      }

      if (typeof data.brightness === "number" && Number.isFinite(data.brightness)) patch.brightness = Math.max(55, Math.min(100, data.brightness));
      if (typeof data.blueLight === "boolean") patch.blueLight = data.blueLight;
      if (typeof data.sfxEnabled === "boolean") patch.sfxEnabled = data.sfxEnabled;
      if (typeof data.spreadMode === "boolean") patch.spreadMode = data.spreadMode;
      if (typeof data.wtSeamless === "boolean") patch.wtSeamless = data.wtSeamless;
      if (["narrow", "normal", "wide", "full"].includes(data.wtWidth)) patch.wtWidth = data.wtWidth;
      if (typeof data.wtAutoAppend === "boolean") patch.wtAutoAppend = data.wtAutoAppend;
      if (typeof data.skipIntro === "boolean") patch.skipIntro = data.skipIntro;
    }

    return patch;
  }

  function applyImportedData(data, isFullJson = false) {
    // Validate and sanitize completely BEFORE mutating any state (atomic rollback guarantee)
    const patch = validateImportPayload(data, isFullJson);

    if (patch.read !== undefined) state.readSet = new Set(patch.read);
    if (patch.bookmarks !== undefined) state.bookmarks = new Set(patch.bookmarks);
    if (patch.quizPassed !== undefined) state.quizPassed = patch.quizPassed;
    if (patch.wrongQuizzes !== undefined) state.wrongQuizzes = patch.wrongQuizzes;
    if (patch.studentName !== undefined) state.studentName = patch.studentName;
    if (patch.theme !== undefined) state.theme = patch.theme;
    if (patch.studyStreak !== undefined) state.studyStreak = patch.studyStreak;
    if (patch.flashMastered !== undefined) state.flashMastered = patch.flashMastered;
    if (patch.uiFontSize !== undefined) state.uiFontSize = patch.uiFontSize;
    if (patch.ttsRate !== undefined) state.ttsRate = patch.ttsRate;

    if (isFullJson) {
      if (patch.notes !== undefined) state.notes = patch.notes;
      if (patch.masksByCut !== undefined) {
        state.masksByCut = patch.masksByCut;
        syncMaskIdSeq();
      }
      if (patch.drawByCut !== undefined) state.drawByCut = patch.drawByCut;
      if (patch.classGame !== undefined) {
        state.classGame = patch.classGame;
        syncClassGameUI();
      }
      if (patch.brightness !== undefined) state.brightness = patch.brightness;
      if (patch.blueLight !== undefined) state.blueLight = patch.blueLight;
      if (patch.sfxEnabled !== undefined) state.sfxEnabled = patch.sfxEnabled;
      if (patch.spreadMode !== undefined) state.spreadMode = patch.spreadMode;
      if (patch.wtSeamless !== undefined) state.wtSeamless = patch.wtSeamless;
      if (patch.wtWidth !== undefined) state.wtWidth = patch.wtWidth;
      if (patch.wtAutoAppend !== undefined) state.wtAutoAppend = patch.wtAutoAppend;
      if (patch.skipIntro !== undefined) state.skipIntro = patch.skipIntro;
    }

    syncReadingSettingControls();
    updateQuizModeOptions();
    saveState();
    const targetCut = typeof patch.lastCut === "number" ? patch.lastCut : state.currentNum;
    if (state.mode === "webtoon" && typeof invalidateWebtoonView === "function") {
      invalidateWebtoonView();
    }
    goToCut(targetCut);
    if (state.mode === "webtoon" && typeof applyWebtoonComfortUI === "function") {
      applyWebtoonComfortUI();
    }
    if (state.homeOpen) renderHomeView();
    const annKey = getAnnotationKey();
    state.drawStrokes = (state.drawByCut[annKey] || []).slice();
    redrawStrokes();
    renderMasksForCurrentCut();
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
    copyTextToClipboard(code, "진도 동기화 코드를 복사했어요! 다른 기기에 붙여 넣어 보세요 📋");
  });

  let syncApplying = false;
  el.btnApplySyncCode.addEventListener("click", () => {
    if (syncApplying) return;
    const raw = el.syncCodeArea.value.trim();
    if (!raw.startsWith("OTA2-")) {
      showToast("올바른 동기화 코드(OTA2-로 시작)가 아니에요!");
      return;
    }
    syncApplying = true;
    el.btnApplySyncCode.disabled = true;
    try {
      const jsonStr = base64UrlToUtf8(raw.slice(5));
      const parsed = JSON.parse(jsonStr);
      applyImportedData(parsed, false);
      closeModal(el.backupModal);
      showToast(`동기화 코드를 적용했어요! (읽음 ${state.readSet.size}컷 · 즐겨찾기 ${state.bookmarks.size}컷) ✨`);
    } catch (e) {
      showToast(e && e.message && /[가-힣]/.test(e.message)
        ? `${e.message} 기존 기록은 그대로 유지했어요.`
        : "코드 형식이 손상되었어요. 기존 기록은 그대로 유지했어요.");
    } finally {
      setTimeout(() => {
        syncApplying = false;
        el.btnApplySyncCode.disabled = false;
      }, 300);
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
      wrongQuizzes: state.wrongQuizzes,
      studyStreak: state.studyStreak,
      flashMastered: state.flashMastered,
      masksByCut: state.masksByCut,
      drawByCut: compactDrawByCutForStorage(state.drawByCut),
      classGame: state.classGame,
      studentName: state.studentName,
      theme: state.theme,
      uiFontSize: state.uiFontSize,
      ttsRate: state.ttsRate,
      brightness: state.brightness,
      blueLight: state.blueLight,
      sfxEnabled: state.sfxEnabled,
      spreadMode: state.spreadMode,
      wtSeamless: state.wtSeamless,
      wtWidth: state.wtWidth,
      wtAutoAppend: state.wtAutoAppend,
      skipIntro: state.skipIntro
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
    if (file.size > 2 * 1024 * 1024) {
      showToast("파일 크기가 너무 커요(2MB 이하). 기존 기록은 그대로 유지했어요.");
      el.inputImportJson.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        applyImportedData(parsed, true);
        closeModal(el.backupModal);
        showToast(`백업 파일을 복원했어요! (읽음 ${state.readSet.size}컷 · 메모 ${Object.keys(state.notes).length}개)`);
      } catch (err) {
        const reason = err && err.message && /[가-힣]/.test(err.message)
          ? `${err.message} 기존 기록은 안전하게 보존했어요.`
          : "백업 JSON 파일을 읽을 수 없어요. 기존 기록은 안전하게 보존했어요.";
        showToast(reason, { duration: 3600 });
      }
      el.inputImportJson.value = "";
    };
    reader.onerror = () => {
      showToast("파일을 읽는 중 오류가 발생했어요. 기존 기록은 그대로 유지했어요.");
      el.inputImportJson.value = "";
    };
    reader.readAsText(file);
  });

  // ------------------------------------------------------------------------
  // 9. Persistent Speech-Bubble Cover Masks & Classroom Spotlight
  // ------------------------------------------------------------------------
  let maskCreating = false;
  let maskStart = null;
  let maskIdSeq = 1;
  const SPOT_SIZES = [
    { px: 90, label: "작게" },
    { px: 140, label: "보통" },
    { px: 210, label: "크게" }
  ];
  let spotRadiusPx = 140;

  function applySpotRadius(px) {
    spotRadiusPx = Math.max(70, Math.min(260, Math.round(px)));
    if (el.spotlightOverlay) {
      el.spotlightOverlay.style.setProperty("--sr", `${spotRadiusPx}px`);
    }
    if (el.btnDrawSpotSize) {
      const exact = SPOT_SIZES.find(s => s.px === spotRadiusPx);
      const label = exact ? exact.label : (spotRadiusPx < 115 ? "작게" : spotRadiusPx > 175 ? "크게" : "보통");
      el.btnDrawSpotSize.textContent = `크기: ${label}`;
    }
  }
  applySpotRadius(spotRadiusPx);

  function syncMaskIdSeq() {
    let maxId = 0;
    Object.values(state.masksByCut || {}).forEach(list => {
      if (!Array.isArray(list)) return;
      list.forEach(b => {
        if (b && typeof b.id === "number" && b.id > maxId) maxId = b.id;
      });
    });
    maskIdSeq = maxId + 1;
  }
  syncMaskIdSeq();

  function updateMaskToggleAllBtn() {
    if (!el.btnDrawMaskToggleAll) return;
    const list = state.masksByCut[getAnnotationKey()] || [];
    const show = Boolean(state.drawActive && list.length > 0);
    el.btnDrawMaskToggleAll.style.display = show ? "inline-flex" : "none";
    if (show) {
      const allRevealed = list.every(b => b.revealed);
      el.btnDrawMaskToggleAll.textContent = allRevealed ? "🙈 모두 가리기" : "👁 모두 공개";
      el.btnDrawMaskToggleAll.classList.toggle("active", allRevealed);
    }
  }

  function syncDrawToolUI() {
    const isMaskTool = state.drawActive && state.drawTool === "mask";
    const isSpotTool = state.drawActive && state.drawTool === "spotlight";
    const isEraserTool = state.drawActive && state.drawTool === "eraser";
    const isPenTool = state.drawActive && state.drawTool === "pen";
    const isCanvasTool = isPenTool || isEraserTool;

    el.btnDrawMaskTool.classList.toggle("active", isMaskTool);
    el.btnDrawMaskTool.setAttribute("aria-pressed", String(isMaskTool));
    if (el.btnDrawEraser) {
      el.btnDrawEraser.classList.toggle("active", isEraserTool);
      el.btnDrawEraser.setAttribute("aria-pressed", String(isEraserTool));
    }
    if (el.btnDrawLineMode) {
      const lineOn = Boolean(isPenTool && state.drawStraight);
      el.btnDrawLineMode.classList.toggle("active", lineOn);
      el.btnDrawLineMode.setAttribute("aria-pressed", String(lineOn));
    }
    if (el.btnDrawSpotlight) {
      el.btnDrawSpotlight.classList.toggle("active", isSpotTool);
      el.btnDrawSpotlight.setAttribute("aria-pressed", String(isSpotTool));
    }
    if (el.btnDrawSpotSize) {
      el.btnDrawSpotSize.style.display = isSpotTool ? "inline-flex" : "none";
    }
    el.maskLayer.classList.toggle("creating", isMaskTool);
    if (el.spotlightOverlay) {
      el.spotlightOverlay.classList.toggle("active", isSpotTool);
    }
    el.drawCanvas.style.pointerEvents = isCanvasTool ? "auto" : "none";
    el.drawCanvas.classList.toggle("eraser-cursor", isEraserTool);
    el.drawToolbar.querySelectorAll(".pen-swatch").forEach(s => {
      s.classList.toggle("active", isPenTool && s.dataset.pen === state.drawPen);
    });
    updateMaskToggleAllBtn();
  }

  function renderMasksForCurrentCut() {
    el.maskLayer.querySelectorAll(".mask-box").forEach(node => node.remove());
    const key = getAnnotationKey();
    const list = state.masksByCut[key] || [];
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
    updateMaskToggleAllBtn();
  }

  function undoMask() {
    const key = getAnnotationKey();
    const list = state.masksByCut[key];
    if (!list || !list.length) return false;
    list.pop();
    if (!list.length) delete state.masksByCut[key];
    saveState({ preserveLastCut: state.resumePending });
    renderMasksForCurrentCut();
    return true;
  }

  function clearMasksForCurrentCut() {
    delete state.masksByCut[getAnnotationKey()];
    saveState({ preserveLastCut: state.resumePending });
    renderMasksForCurrentCut();
  }

  el.btnDrawMaskTool.addEventListener("click", () => {
    state.drawTool = state.drawTool === "mask" ? "pen" : "mask";
    syncDrawToolUI();
    if (state.drawTool === "mask") {
      showToast("드래그해 말풍선 가림막을 만드세요! 만든 상자를 클릭하면 정답이 공개돼요.");
    }
  });

  if (el.btnDrawMaskToggleAll) {
    el.btnDrawMaskToggleAll.addEventListener("click", () => {
      const key = getAnnotationKey();
      const list = state.masksByCut[key];
      if (!list || !list.length) return;
      const nextReveal = !list.every(b => b.revealed);
      list.forEach(b => { b.revealed = nextReveal; });
      saveState({ preserveLastCut: state.resumePending });
      renderMasksForCurrentCut();
      if (nextReveal) playSfx("correct");
      showToast(nextReveal ? "이 컷의 가림막을 한 번에 모두 공개했어요!" : "이 컷의 가림막을 모두 다시 가렸어요");
    });
  }

  if (el.btnDrawSpotlight) {
    el.btnDrawSpotlight.addEventListener("click", () => {
      state.drawTool = state.drawTool === "spotlight" ? "pen" : "spotlight";
      syncDrawToolUI();
      if (state.drawTool === "spotlight") {
        showToast("🔦 말풍선 집중 조명을 켰어요! 마우스 휠이나 크기 버튼으로 조명 넓이를 조절할 수 있어요.");
      }
    });
  }

  if (el.btnDrawSpotSize) {
    el.btnDrawSpotSize.addEventListener("click", () => {
      const idx = SPOT_SIZES.findIndex(s => s.px === spotRadiusPx);
      const next = SPOT_SIZES[(idx >= 0 ? idx + 1 : 2) % SPOT_SIZES.length];
      applySpotRadius(next.px);
    });
  }

  if (el.spotlightOverlay) {
    const updateSpotlightPos = e => {
      const rect = el.spotlightOverlay.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      const py = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
      el.spotlightOverlay.style.setProperty("--sx", `${px.toFixed(1)}%`);
      el.spotlightOverlay.style.setProperty("--sy", `${py.toFixed(1)}%`);
    };
    el.spotlightOverlay.addEventListener("pointermove", updateSpotlightPos);
    el.spotlightOverlay.addEventListener("pointerdown", e => {
      e.preventDefault();
      try { el.spotlightOverlay.setPointerCapture(e.pointerId); } catch (err) {}
      updateSpotlightPos(e);
    });
    el.spotlightOverlay.addEventListener("wheel", e => {
      if (!state.drawActive || state.drawTool !== "spotlight") return;
      e.preventDefault();
      applySpotRadius(spotRadiusPx + (e.deltaY < 0 ? 14 : -14));
    }, { passive: false });
  }

  el.maskLayer.addEventListener("click", e => {
    const key = getAnnotationKey();
    const delBtn = e.target.closest("[data-mask-del]");
    if (delBtn) {
      e.stopPropagation();
      const id = parseInt(delBtn.dataset.maskDel, 10);
      const list = state.masksByCut[key] || [];
      state.masksByCut[key] = list.filter(b => b.id !== id);
      if (!state.masksByCut[key].length) delete state.masksByCut[key];
      saveState({ preserveLastCut: state.resumePending });
      renderMasksForCurrentCut();
      return;
    }
    const boxEl = e.target.closest(".mask-box");
    if (boxEl) {
      e.stopPropagation();
      const id = parseInt(boxEl.dataset.maskId, 10);
      const list = state.masksByCut[key] || [];
      const found = list.find(b => b.id === id);
      if (found) {
        found.revealed = !found.revealed;
        saveState({ preserveLastCut: state.resumePending });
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
      const key = getAnnotationKey();
      if (!state.masksByCut[key]) state.masksByCut[key] = [];
      state.masksByCut[key].push({
        id: maskIdSeq++,
        x: Math.round(x * 1000) / 1000,
        y: Math.round(y * 1000) / 1000,
        w: Math.round(w * 1000) / 1000,
        h: Math.round(h * 1000) / 1000,
        revealed: false
      });
      saveState({ preserveLastCut: state.resumePending });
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
  // 10. Drawing + Mask PNG Snapshot Export (#btnDrawExport)
  // ------------------------------------------------------------------------
  function renderStrokesAndMasksToCtx(ctx, w, h) {
    drawStrokesToCtx(ctx, state.drawStrokes, w, h);

    const masks = state.masksByCut[getAnnotationKey()] || [];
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
        ctx.save();
        ctx.translate(w / 2 + state.panX, h / 2 + state.panY);
        ctx.scale(state.zoom, state.zoom);
        ctx.translate(-w / 2, -h / 2);
        renderStrokesAndMasksToCtx(ctx, w, h);
        ctx.restore();
      } else {
        ctx.fillStyle = "#1E293B";
        ctx.font = "900 20px 'Noto Sans KR', sans-serif";
        ctx.fillText(`오타 몬스터 ${ep.label} ${pad3(cut.num)}컷 · ${cut.title}`, 24, 38);
        renderStrokesAndMasksToCtx(ctx, w, h);
      }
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
  // 11. Persistent Classroom 2-Team Scoreboard & Big 5s Countdown Timer
  // ------------------------------------------------------------------------
  const teamANameEl = document.getElementById("teamAName");
  const teamBNameEl = document.getElementById("teamBName");
  const teamAScoreEl = document.getElementById("teamAScore");
  const teamBScoreEl = document.getElementById("teamBScore");
  const timerDisplayEl = document.getElementById("classTimerDisplay");
  const timerPresetEl = document.getElementById("classTimerPreset");
  const btnTimerStart = document.getElementById("btnClassTimerStart");
  const btnTimerReset = document.getElementById("btnClassTimerReset");
  const btnScoreReset = document.getElementById("btnClassScoreReset");
  const btnGameClose = document.getElementById("btnClassGameClose");

  let classTimerSec = state.classGame.timerPreset || 15;
  let classTimerId = null;
  let bigPopupHideTimer = null;

  function hideBigTimerPopup() {
    clearTimeout(bigPopupHideTimer);
    if (!el.timerBigPopup) return;
    el.timerBigPopup.classList.remove("show", "ended");
    el.timerBigPopup.setAttribute("aria-hidden", "true");
  }

  function showBigTimerPopup(text, isEnded = false) {
    if (!el.timerBigPopup || !state.classGame.bigTimer) return;
    clearTimeout(bigPopupHideTimer);
    el.timerBigPopup.textContent = text;
    el.timerBigPopup.classList.remove("show", "ended");
    void el.timerBigPopup.offsetWidth;
    el.timerBigPopup.classList.add("show");
    if (isEnded) el.timerBigPopup.classList.add("ended");
    el.timerBigPopup.setAttribute("aria-hidden", "false");
    if (isEnded) {
      bigPopupHideTimer = setTimeout(hideBigTimerPopup, 1600);
    }
  }

  function renderClassTimer() {
    const mm = String(Math.floor(classTimerSec / 60)).padStart(2, "0");
    const ss = String(classTimerSec % 60).padStart(2, "0");
    timerDisplayEl.textContent = `${mm}:${ss}`;
    timerDisplayEl.classList.toggle("urgent", classTimerSec > 0 && classTimerSec <= 5);
  }

  function syncClassGameUI() {
    teamANameEl.value = state.classGame.teamAName || "청팀";
    teamBNameEl.value = state.classGame.teamBName || "백팀";
    teamAScoreEl.textContent = String(state.classGame.scoreA || 0);
    teamBScoreEl.textContent = String(state.classGame.scoreB || 0);
    timerPresetEl.value = String(state.classGame.timerPreset || 15);
    if (el.btnClassBigTimer) {
      el.btnClassBigTimer.classList.toggle("active", Boolean(state.classGame.bigTimer));
      el.btnClassBigTimer.setAttribute("aria-pressed", String(Boolean(state.classGame.bigTimer)));
    }
    if (!classTimerId) {
      classTimerSec = state.classGame.timerPreset || 15;
      renderClassTimer();
    }
  }

  function stopClassTimer(clearPopup = true) {
    if (classTimerId) {
      clearInterval(classTimerId);
      classTimerId = null;
    }
    state.timerRunning = false;
    if (typeof syncWakeLock === "function") syncWakeLock();
    btnTimerStart.textContent = "시작";
    if (clearPopup) hideBigTimerPopup();
  }

  function toggleClassGameBar(forceVal) {
    const next = typeof forceVal === "boolean" ? forceVal : !el.classGameBar.classList.contains("show");
    el.classGameBar.classList.toggle("show", next);
    el.menuClassGame.classList.toggle("active-item", next);
    if (!next) stopClassTimer(true);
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

  teamANameEl.addEventListener("input", () => {
    state.classGame.teamAName = teamANameEl.value.slice(0, 10);
    saveState({ preserveLastCut: state.resumePending });
  });
  teamANameEl.addEventListener("blur", () => {
    const cleaned = teamANameEl.value.replace(/\s+/g, " ").trim().slice(0, 10) || "청팀";
    teamANameEl.value = cleaned;
    state.classGame.teamAName = cleaned;
    saveState({ preserveLastCut: state.resumePending });
  });
  teamBNameEl.addEventListener("input", () => {
    state.classGame.teamBName = teamBNameEl.value.slice(0, 10);
    saveState({ preserveLastCut: state.resumePending });
  });
  teamBNameEl.addEventListener("blur", () => {
    const cleaned = teamBNameEl.value.replace(/\s+/g, " ").trim().slice(0, 10) || "백팀";
    teamBNameEl.value = cleaned;
    state.classGame.teamBName = cleaned;
    saveState({ preserveLastCut: state.resumePending });
  });

  el.classGameBar.addEventListener("click", e => {
    const btn = e.target.closest("[data-team][data-delta]");
    if (!btn) return;
    const team = btn.dataset.team;
    const delta = parseInt(btn.dataset.delta, 10) || 0;
    if (team === "a") {
      state.classGame.scoreA = Math.max(0, (state.classGame.scoreA || 0) + delta);
    } else {
      state.classGame.scoreB = Math.max(0, (state.classGame.scoreB || 0) + delta);
    }
    syncClassGameUI();
    saveState({ preserveLastCut: state.resumePending });
    if (delta > 0) playSfx("correct");
  });

  btnScoreReset.addEventListener("click", () => {
    state.classGame.scoreA = 0;
    state.classGame.scoreB = 0;
    syncClassGameUI();
    saveState({ preserveLastCut: state.resumePending });
    showToast("팀 점수를 0점으로 초기화했어요");
  });

  if (el.btnClassBigTimer) {
    el.btnClassBigTimer.addEventListener("click", () => {
      state.classGame.bigTimer = !state.classGame.bigTimer;
      syncClassGameUI();
      if (!state.classGame.bigTimer) hideBigTimerPopup();
      saveState({ preserveLastCut: state.resumePending });
      showToast(state.classGame.bigTimer ? "마지막 5초 대형 카운트다운을 켰어요" : "대형 카운트다운을 껐어요");
    });
  }

  timerPresetEl.addEventListener("change", () => {
    stopClassTimer(true);
    state.classGame.timerPreset = parseInt(timerPresetEl.value, 10) || 15;
    classTimerSec = state.classGame.timerPreset;
    renderClassTimer();
    saveState({ preserveLastCut: state.resumePending });
  });

  btnTimerReset.addEventListener("click", () => {
    stopClassTimer(true);
    classTimerSec = state.classGame.timerPreset || parseInt(timerPresetEl.value, 10) || 15;
    renderClassTimer();
  });

  btnTimerStart.addEventListener("click", () => {
    if (classTimerId) {
      stopClassTimer(true);
      return;
    }
    if (classTimerSec <= 0) {
      classTimerSec = state.classGame.timerPreset || parseInt(timerPresetEl.value, 10) || 15;
      renderClassTimer();
    }
    state.timerRunning = true;
    if (typeof syncWakeLock === "function") syncWakeLock();
    btnTimerStart.textContent = "일시정지";
    if (classTimerSec <= 5 && classTimerSec > 0) showBigTimerPopup(String(classTimerSec), false);
    classTimerId = setInterval(() => {
      classTimerSec--;
      if (classTimerSec <= 0) {
        classTimerSec = 0;
        renderClassTimer();
        stopClassTimer(false);
        showBigTimerPopup("시간 종료!", true);
        playSfx("timer");
        showToast("⏱ 퀴즈 제한 시간이 종료되었어요!");
        return;
      }
      renderClassTimer();
      if (classTimerSec <= 5) {
        showBigTimerPopup(String(classTimerSec), false);
        playSfx("tick");
      }
    }, 1000);
  });

  // ------------------------------------------------------------------------
  // 11b. Classroom Random Student Picker Modal (#pickerModal)
  // ------------------------------------------------------------------------
  let pickedNumbers = [];
  let pickerRollTimer = null;

  function renderPickerHistory() {
    if (!el.pickerHistoryList) return;
    if (!pickedNumbers.length) {
      el.pickerHistoryList.innerHTML = `<span style="font-size:12px;color:var(--ink-subtle);font-weight:700;">아직 뽑힌 번호가 없어요.</span>`;
      return;
    }
    el.pickerHistoryList.innerHTML = pickedNumbers.map((num, idx) =>
      `<span class="picker-pill${idx === pickedNumbers.length - 1 ? " latest" : ""}">${num}번</span>`
    ).join("");
  }

  function stopPickerRoll() {
    if (pickerRollTimer) {
      clearInterval(pickerRollTimer);
      pickerRollTimer = null;
    }
    if (el.pickerResultDisplay) el.pickerResultDisplay.classList.remove("rolling");
    if (el.btnPickerRoll) el.btnPickerRoll.disabled = false;
  }

  function resetPickerState(msg = "버튼을 눌러 발표할 학생 번호를 뽑아 보세요!") {
    stopPickerRoll();
    pickedNumbers = [];
    if (el.pickerMaxNum) el.pickerMaxNum.value = String(state.classGame.pickerMax || 28);
    if (el.pickerResultDisplay) el.pickerResultDisplay.textContent = "?";
    if (el.pickerSubLabel) el.pickerSubLabel.textContent = msg;
    renderPickerHistory();
  }

  function openPickerModal() {
    if (el.pickerMaxNum) el.pickerMaxNum.value = String(state.classGame.pickerMax || 28);
    renderPickerHistory();
    openModal(el.pickerModal);
  }

  if (el.btnClassPicker) {
    el.btnClassPicker.addEventListener("click", openPickerModal);
  }
  if (el.btnPickerClose) {
    el.btnPickerClose.addEventListener("click", () => {
      stopPickerRoll();
      closeModal(el.pickerModal);
    });
  }
  if (el.pickerMaxNum) {
    el.pickerMaxNum.addEventListener("change", () => {
      const val = Math.max(2, Math.min(60, parseInt(el.pickerMaxNum.value, 10) || 28));
      el.pickerMaxNum.value = String(val);
      state.classGame.pickerMax = val;
      pickedNumbers = pickedNumbers.filter(n => n <= val);
      saveState({ preserveLastCut: state.resumePending });
      renderPickerHistory();
    });
  }
  if (el.btnPickerReset) {
    el.btnPickerReset.addEventListener("click", () => {
      resetPickerState("기록을 초기화했어요! 다시 뽑아 보세요.");
      showToast("발표자 뽑기 기록을 초기화했어요");
    });
  }
  if (el.btnPickerRoll) {
    el.btnPickerRoll.addEventListener("click", () => {
      if (pickerRollTimer) return;
      const max = Math.max(2, Math.min(60, parseInt(el.pickerMaxNum.value, 10) || 28));
      el.pickerMaxNum.value = String(max);
      if (state.classGame.pickerMax !== max) {
        state.classGame.pickerMax = max;
        saveState({ preserveLastCut: state.resumePending });
      }
      const noRepeat = el.chkPickerNoRepeat ? el.chkPickerNoRepeat.checked : true;
      const pool = [];
      for (let i = 1; i <= max; i++) {
        if (!noRepeat || !pickedNumbers.includes(i)) pool.push(i);
      }
      if (!pool.length) {
        showToast("모든 번호를 다 뽑았어요! ‘기록 초기화’를 눌러 새로 시작해 보세요.");
        return;
      }

      const finalNum = pool[Math.floor(Math.random() * pool.length)];
      const finishPick = () => {
        stopPickerRoll();
        pickedNumbers.push(finalNum);
        el.pickerResultDisplay.textContent = `${finalNum}번`;
        const remain = noRepeat ? Math.max(0, max - pickedNumbers.length) : max;
        el.pickerSubLabel.textContent = noRepeat
          ? `🎉 ${finalNum}번 학생 발표 당첨! (남은 인원 ${remain}명)`
          : `🎉 ${finalNum}번 학생 발표 당첨!`;
        playSfx("fanfare");
        renderPickerHistory();
      };

      const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (prefersReduced) {
        finishPick();
        return;
      }

      el.btnPickerRoll.disabled = true;
      el.pickerResultDisplay.classList.add("rolling");
      el.pickerSubLabel.textContent = "두근두근... 발표할 번호를 뽑는 중!";
      let ticks = 0;
      pickerRollTimer = setInterval(() => {
        ticks++;
        const preview = pool[Math.floor(Math.random() * pool.length)];
        el.pickerResultDisplay.textContent = `${preview}번`;
        playSfx("tick");
        if (ticks >= 6) finishPick();
      }, 60);
    });
  }
  renderPickerHistory();

  // ------------------------------------------------------------------------
  // 12. Speech-Bubble Magnifier Loupe (#loupeLens, L key & 450ms long-press)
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
  // 12b. 11-Episode Flip Flashcards Study Mode (#flashModal, shortcut K)
  // ------------------------------------------------------------------------
  let flashSession = null;
  let flashOnlyUnmastered = false;

  function getMasteredSet() {
    if (!Array.isArray(state.flashMastered)) state.flashMastered = [];
    return new Set(state.flashMastered);
  }

  function setCardMastered(cardKey, isMastered) {
    const set = getMasteredSet();
    const had = set.has(cardKey);
    if (isMastered && !had) {
      set.add(cardKey);
      state.flashMastered = Array.from(set);
      touchStudyStreak();
      saveState({ preserveLastCut: state.resumePending });
      if (state.homeOpen) renderHomeView();
    } else if (!isMastered && had) {
      set.delete(cardKey);
      state.flashMastered = Array.from(set);
      saveState({ preserveLastCut: state.resumePending });
      if (state.homeOpen) renderHomeView();
    }
  }

  function populateFlashEpSelect() {
    if (!el.flashEpSelect) return;
    const totalCards = EPISODES.reduce((sum, ep) => sum + (ep.comparisons ? ep.comparisons.length : 0), 0);
    el.flashEpSelect.innerHTML = [
      `<option value="all">전체 11화 (${totalCards}장)</option>`,
      ...EPISODES.map(ep => `<option value="ep-${ep.id}">${ep.label} · ${escapeHtml(ep.shortTopic)}</option>`)
    ].join("");
  }
  populateFlashEpSelect();

  function buildFlashCards(scope, shuffle = false, onlyUnmastered = false) {
    const eps = scope === "all"
      ? EPISODES
      : [getEpById(parseInt(String(scope).replace("ep-", ""), 10) || 1)];
    const masteredSet = getMasteredSet();
    const cards = [];
    eps.forEach(ep => {
      (ep.comparisons || []).forEach((comp, compIdx) => {
        const key = `${ep.id}:${compIdx}`;
        if (onlyUnmastered && masteredSet.has(key)) return;
        cards.push({
          key,
          epId: ep.id,
          epLabel: ep.label,
          shortTopic: ep.shortTopic,
          monster: ep.monster,
          ruleBadge: ep.ruleBadge,
          word: comp.word,
          meaning: comp.meaning,
          good: comp.good,
          bad: comp.bad
        });
      });
    });
    if (shuffle) {
      for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
      }
    }
    return cards;
  }

  function getScopeFlashStats(scope) {
    const allInScope = buildFlashCards(scope, false, false);
    const masteredSet = getMasteredSet();
    const masteredInScope = allInScope.filter(c => masteredSet.has(c.key)).length;
    return { total: allInScope.length, mastered: masteredInScope, keys: allInScope.map(c => c.key) };
  }

  function startFlashSession(scope = "all", opts = {}) {
    stopSpeech();
    if (typeof opts.onlyUnmastered === "boolean") {
      flashOnlyUnmastered = opts.onlyUnmastered;
    }
    const cards = Array.isArray(opts.customCards)
      ? opts.customCards.slice()
      : buildFlashCards(scope, Boolean(opts.shuffle), flashOnlyUnmastered);
    flashSession = {
      scope,
      cards,
      index: 0,
      flipped: false,
      knownCount: 0,
      retryCards: []
    };
    if (el.flashEpSelect && el.flashEpSelect.querySelector(`option[value="${scope}"]`)) {
      el.flashEpSelect.value = scope;
    }
    renderFlashStep();
  }

  function renderFlashStep() {
    if (!el.flashBody || !flashSession) return;
    stopSpeech();
    const s = flashSession;
    const stats = getScopeFlashStats(s.scope);

    if (s.cards.length === 0) {
      el.flashBody.innerHTML = `
        <div class="quiz-result-box">
          <div style="font-size:44px;margin-bottom:4px;">🏆🃏✨</div>
          <div class="quiz-result-score">${stats.mastered} / ${stats.total}</div>
          <div class="quiz-result-msg">이 범위의 모든 암기 카드를 이미 완벽하게 외웠어요!</div>
          <p style="margin:0 0 16px;font-size:13px;color:var(--ink-muted);font-weight:600;">
            전체 카드를 다시 복습하거나 암기 기록을 초기화해 처음부터 도전할 수 있어요.
          </p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            <button class="nav-btn-mobile" type="button" id="btnFlashShowAll">🃏 전체 카드 보기</button>
            <button class="nav-btn-mobile secondary" type="button" id="btnFlashClearScopeMastered">↻ 암기 기록 초기화</button>
            <button class="nav-btn-mobile mint" type="button" id="btnFlashEmptyToQuiz">⚡ 정화 퀴즈 도전</button>
          </div>
        </div>
      `;
      document.getElementById("btnFlashShowAll").addEventListener("click", () => {
        startFlashSession(s.scope, { onlyUnmastered: false, shuffle: false });
      });
      document.getElementById("btnFlashClearScopeMastered").addEventListener("click", () => {
        const keySet = new Set(stats.keys);
        state.flashMastered = (state.flashMastered || []).filter(k => !keySet.has(k));
        saveState({ preserveLastCut: state.resumePending });
        if (state.homeOpen) renderHomeView();
        startFlashSession(s.scope, { onlyUnmastered: true, shuffle: false });
        showToast("이 범위의 암기 완료 기록을 초기화했어요");
      });
      document.getElementById("btnFlashEmptyToQuiz").addEventListener("click", () => {
        openQuizModal(s.scope === "all" ? "all" : s.scope);
      });
      return;
    }

    if (s.index >= s.cards.length) {
      const retryLen = s.retryCards.length;
      const allKnown = retryLen === 0;
      playSfx(allKnown ? "fanfare" : "correct");
      el.flashBody.innerHTML = `
        <div class="quiz-result-box">
          <div style="font-size:44px;margin-bottom:4px;">${allKnown ? "🃏✨🏆" : "🃏💪"}</div>
          <div class="quiz-result-score">${s.knownCount} / ${s.cards.length}</div>
          <div style="margin-bottom:10px;"><span class="flash-mastered-pill">✓ 누적 암기 완료 ${stats.mastered} / ${stats.total}장</span></div>
          <div class="quiz-result-msg">
            ${allKnown
              ? "모든 맞춤법 암기 카드를 완벽하게 외웠어요! 이제 정화 퀴즈에 도전해 볼까요?"
              : `헷갈린 카드 ${retryLen}장만 다시 모아 빠르게 복습해 보세요!`}
          </div>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            ${retryLen > 0 ? `<button class="nav-btn-mobile" type="button" id="btnFlashRetryDeck">↻ 다시 볼래요 ${retryLen}장 복습</button>` : ""}
            <button class="nav-btn-mobile secondary" type="button" id="btnFlashRestart">🔀 전체 다시 섞기</button>
            <button class="nav-btn-mobile mint" type="button" id="btnFlashToQuiz">⚡ 정화 퀴즈 도전</button>
          </div>
        </div>
      `;
      const retryDeckBtn = document.getElementById("btnFlashRetryDeck");
      if (retryDeckBtn) {
        retryDeckBtn.addEventListener("click", () => startFlashSession(s.scope, { customCards: s.retryCards }));
      }
      document.getElementById("btnFlashRestart").addEventListener("click", () => startFlashSession(s.scope, { onlyUnmastered: false, shuffle: true }));
      document.getElementById("btnFlashToQuiz").addEventListener("click", () => {
        openQuizModal(s.scope === "all" ? "all" : s.scope);
      });
      return;
    }

    const card = s.cards[s.index];
    const isCardMastered = getMasteredSet().has(card.key);
    const pct = Math.round((s.index / s.cards.length) * 100);
    const faceHtml = s.flipped
      ? `<span class="quiz-ep-chip">${card.epLabel} · ${escapeHtml(card.word)}${isCardMastered ? " · ✓ 암기됨" : ""}</span>
         <div class="flash-back-rule">💡 ${escapeHtml(card.ruleBadge)}</div>
         <p class="flash-back-meaning">${escapeHtml(card.meaning)}</p>
         <div class="flash-back-examples">
           <div class="tip-ex good">✓ ${escapeHtml(card.good)}</div>
           <div class="tip-ex bad">✕ ${escapeHtml(card.bad)}</div>
         </div>
         <button class="tts-btn" type="button" id="btnFlashSpeak" title="바른 예문 음성으로 듣기">🔊 바른 예문 듣기</button>`
      : `<span class="quiz-ep-chip">${card.epLabel} · ${escapeHtml(card.shortTopic)}${isCardMastered ? " · ✓ 암기됨" : ""}</span>
         <div class="flash-card-word">${escapeHtml(card.word)}</div>
         <div style="font-size:13px;font-weight:800;color:var(--ink-muted);">👾 ${escapeHtml(card.monster)}</div>
         <div class="flash-card-hint">탭·클릭 또는 <strong>Space</strong>로 뒤집기 · 모바일 좌/우 스와이프 분류</div>`;

    el.flashBody.innerHTML = `
      <div class="flash-top-row">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span>카드 ${s.index + 1} / ${s.cards.length}</span>
          <span class="flash-mastered-pill" id="flashMasteredCount">암기 ${stats.mastered}/${stats.total}</span>
        </div>
        <div class="flash-top-controls">
          <button class="icon-btn compact ${flashOnlyUnmastered ? "active" : ""}" type="button" id="btnFlashFilterUnmastered" aria-pressed="${flashOnlyUnmastered}" title="아직 외우지 못한 카드만 모아 보기">🎯 미암기만</button>
          <button class="icon-btn compact" type="button" id="btnFlashShuffle">🔀 섞기</button>
          ${stats.mastered > 0 ? `<button class="icon-btn compact" type="button" id="btnFlashResetMastered" title="이 범위의 암기 기록 초기화">초기화</button>` : ""}
        </div>
      </div>
      <div class="quiz-bar"><div class="quiz-bar-fill" style="width:${pct}%"></div></div>
      <div class="flash-card ${s.flipped ? "flipped" : ""}" id="flashCardBtn" role="button" tabindex="0" aria-pressed="${s.flipped}">
        <span class="flash-swipe-badge right" aria-hidden="true">✓ 외웠어요!</span>
        <span class="flash-swipe-badge left" aria-hidden="true">↻ 다시 보기</span>
        ${faceHtml}
      </div>
      <div class="flash-actions-row">
        <button class="nav-btn-mobile secondary" type="button" id="btnFlashRetry" style="flex:1;min-width:130px;">↻ 다시 볼래요 (1)</button>
        <button class="nav-btn-mobile mint" type="button" id="btnFlashKnown" style="flex:1;min-width:130px;">✓ 외웠어요! (2)</button>
      </div>
    `;

    const cardEl = document.getElementById("flashCardBtn");
    let swipePointerId = null;
    let swipeStartX = 0;
    let swipeStartY = 0;
    let swipeDx = 0;
    let swipeActive = false;
    let suppressNextClick = false;

    const resetSwipeVisual = () => {
      cardEl.classList.remove("swiping", "swiping-left", "swiping-right");
      cardEl.style.transform = "";
    };

    cardEl.addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (e.target.closest("#btnFlashSpeak")) return;
      swipePointerId = e.pointerId;
      swipeStartX = e.clientX;
      swipeStartY = e.clientY;
      swipeDx = 0;
      swipeActive = false;
    });

    cardEl.addEventListener("pointermove", e => {
      if (swipePointerId === null || e.pointerId !== swipePointerId) return;
      const dx = e.clientX - swipeStartX;
      const dy = e.clientY - swipeStartY;
      if (!swipeActive) {
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          swipeActive = true;
          cardEl.classList.add("swiping");
          try { cardEl.setPointerCapture(e.pointerId); } catch (err) {}
        } else {
          return;
        }
      }
      swipeDx = dx;
      const clamped = Math.max(-130, Math.min(130, dx));
      cardEl.style.transform = `translateX(${clamped}px) rotate(${(clamped * 0.03).toFixed(2)}deg)`;
      cardEl.classList.toggle("swiping-right", dx > 28);
      cardEl.classList.toggle("swiping-left", dx < -28);
    });

    const finishSwipe = e => {
      if (swipePointerId === null || (e && e.pointerId !== swipePointerId)) return;
      const dx = swipeDx;
      const wasActive = swipeActive;
      swipePointerId = null;
      swipeActive = false;
      swipeDx = 0;
      resetSwipeVisual();
      if (!wasActive) return;
      if (dx >= 55) {
        suppressNextClick = true;
        const knownBtn = document.getElementById("btnFlashKnown");
        if (knownBtn) knownBtn.click();
      } else if (dx <= -55) {
        suppressNextClick = true;
        const retryBtn = document.getElementById("btnFlashRetry");
        if (retryBtn) retryBtn.click();
      }
    };
    cardEl.addEventListener("pointerup", finishSwipe);
    cardEl.addEventListener("pointercancel", () => {
      swipePointerId = null;
      swipeActive = false;
      swipeDx = 0;
      resetSwipeVisual();
    });

    cardEl.addEventListener("click", e => {
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }
      if (e.target.closest("#btnFlashSpeak")) return;
      s.flipped = !s.flipped;
      renderFlashStep();
    });

    const speakBtn = document.getElementById("btnFlashSpeak");
    if (speakBtn) {
      speakBtn.addEventListener("click", e => {
        e.stopPropagation();
        const cleanGood = card.good.replace(/\([^)]*\)/g, "").trim();
        speakKorean(cleanGood, null, speakBtn);
      });
    }

    document.getElementById("btnFlashFilterUnmastered").addEventListener("click", () => {
      flashOnlyUnmastered = !flashOnlyUnmastered;
      startFlashSession(s.scope, { onlyUnmastered: flashOnlyUnmastered, shuffle: false });
      showToast(flashOnlyUnmastered ? "🎯 아직 못 외운 카드만 모아 보여드려요" : "🃏 전체 암기 카드를 표시해요");
    });

    document.getElementById("btnFlashShuffle").addEventListener("click", () => {
      startFlashSession(s.scope, { shuffle: true });
      showToast("암기 카드를 무작위로 섞었어요 🔀");
    });

    const resetMasteredBtn = document.getElementById("btnFlashResetMastered");
    if (resetMasteredBtn) {
      resetMasteredBtn.addEventListener("click", () => {
        const keySet = new Set(stats.keys);
        state.flashMastered = (state.flashMastered || []).filter(k => !keySet.has(k));
        saveState({ preserveLastCut: state.resumePending });
        if (state.homeOpen) renderHomeView();
        startFlashSession(s.scope, { shuffle: false });
        showToast("이 범위의 암기 완료 기록을 초기화했어요");
      });
    }

    document.getElementById("btnFlashRetry").addEventListener("click", () => {
      if (typeof suppressModalBackdropClose === "function") suppressModalBackdropClose(480);
      setCardMastered(card.key, false);
      s.retryCards.push(card);
      s.index++;
      s.flipped = false;
      renderFlashStep();
    });

    document.getElementById("btnFlashKnown").addEventListener("click", () => {
      if (typeof suppressModalBackdropClose === "function") suppressModalBackdropClose(480);
      setCardMastered(card.key, true);
      s.knownCount++;
      playSfx("correct");
      s.index++;
      s.flipped = false;
      renderFlashStep();
    });

    if (el.flashModal && el.flashModal.classList.contains("show")) {
      setTimeout(() => cardEl.focus(), 20);
    }
  }

  function openFlashcards(scopeOverride) {
    const scope = typeof scopeOverride === "string" && scopeOverride ? scopeOverride : "all";
    startFlashSession(scope, { shuffle: false });
    openModal(el.flashModal);
    setTimeout(() => {
      const cardEl = document.getElementById("flashCardBtn");
      if (cardEl) cardEl.focus();
      else if (el.btnFlashClose) el.btnFlashClose.focus();
    }, 30);
  }

  function handleFlashKey(e) {
    if (!flashSession || flashSession.index >= flashSession.cards.length) return false;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      flashSession.flipped = !flashSession.flipped;
      renderFlashStep();
      return true;
    }
    if (e.key === "1") {
      const btn = document.getElementById("btnFlashRetry");
      if (btn) { e.preventDefault(); btn.click(); return true; }
    }
    if (e.key === "2") {
      const btn = document.getElementById("btnFlashKnown");
      if (btn) { e.preventDefault(); btn.click(); return true; }
    }
    return false;
  }

  if (el.menuFlashcards) {
    el.menuFlashcards.addEventListener("click", () => {
      closeMoreMenu();
      openFlashcards("all");
    });
  }
  if (el.btnFlashClose) {
    el.btnFlashClose.addEventListener("click", () => closeModal(el.flashModal));
  }
  if (el.btnFlashShareLink) {
    el.btnFlashShareLink.addEventListener("click", () => {
      const scope = (el.flashEpSelect && el.flashEpSelect.value) || "all";
      if (scope.startsWith("ep-")) {
        const epId = parseInt(scope.replace("ep-", ""), 10) || 1;
        copyUrlWithHash(`#ep=${epId}&action=flashcards`, `🔗 ${epId}화 암기 카드 과제 링크를 복사했어요!`);
      } else {
        copyUrlWithHash("#action=flashcards", "🔗 전체 11화 암기 카드 과제 링크를 복사했어요!");
      }
    });
  }
  if (el.flashEpSelect) {
    el.flashEpSelect.addEventListener("change", () => {
      startFlashSession(el.flashEpSelect.value || "all", { shuffle: false });
    });
  }

  // ------------------------------------------------------------------------
  // 13. Register Hooks on window.otaHooks for core viewer
  // ------------------------------------------------------------------------
  window.otaHooks = {
    playSfx,
    speakKorean,
    stopSpeech,
    refreshOfflineCacheStatus,
    cacheCurrentEpisodeOffline,
    renderHomeView,
    setHomeOpen,
    toggleHomeView,
    openBestiary,
    openFlashcards,
    handleFlashKey,
    openStudySheet,
    openBackupModal,
    validateImportPayload,
    applyImportedData,
    getQuizTypeTabsHtml,
    bindQuizTypeTabs,
    startDictationSession,
    syncDrawToolUI,
    renderMasksForCurrentCut,
    undoMask,
    clearMasksForCurrentCut,
    setLoupeMode,
    wasLongPressLoupe: () => Date.now() - longPressConsumedAt < 400,
    onStateRestored: () => {
      syncMaskIdSeq();
      syncClassGameUI();
      renderMasksForCurrentCut();
    },
    onClassroomReset: () => {
      stopClassTimer(true);
      resetPickerState();
      syncMaskIdSeq();
      syncClassGameUI();
      renderMasksForCurrentCut();
    },
    onCutChanged: (cutNum, changed) => {
      hideLoupeLens();
      if (changed && !state.drawPersistPerCut) {
        state.masksByCut = {};
        saveState({ preserveLastCut: state.resumePending });
      }
      renderMasksForCurrentCut();
      updateWebtoonDock();
    },
    onModeChanged: () => {
      hideLoupeLens();
      updateWebtoonDock();
    }
  };

  // Initial sync after core viewer init()
  syncDrawToolUI();
  syncClassGameUI();
  renderMasksForCurrentCut();
  updateWebtoonDock();
  refreshOfflineCacheStatus();
})();
