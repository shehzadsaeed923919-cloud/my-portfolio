(() => {
  /* =========================================================
   * 1. Smooth Scroll-Based Frame Animation (144 PNG frames)
   * ========================================================= */
  const FRAME_COUNT = 144;
  const FRAME_DIR = "frames";
  const FRAME_PREFIX = "frame_";
  const FRAME_EXT = ".png";
  const FRAME_PAD = 4;
  const CONCURRENCY = 6;
  const SMOOTHING_LAMBDA = 9;
  const MAX_SCROLL_VEIL = 0.18; // Keep background video motions bold & clearly visible

  const canvasStage = document.getElementById("canvasStage");
  const canvas = document.getElementById("frameCanvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  const scrollProgressBar = document.getElementById("scrollProgressBar");
  const scrollCue = document.getElementById("scrollCue");
  const rootStyle = document.documentElement.style;
  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  const frames = new Array(FRAME_COUNT).fill(null);
  const loaded = new Array(FRAME_COUNT).fill(false);

  let targetFrame = 0;
  let currentFrame = 0;
  let targetVeil = 0;
  let currentVeil = 0;
  let renderedFrameIndex = -1;
  let renderedFocusKey = -1;
  let lastTimestamp = 0;
  let rafId = null;

  let viewportWidth = 0;
  let viewportHeight = 0;
  let dpr = 1;

  function framePath(index) {
    const number = String(index + 1).padStart(FRAME_PAD, "0");
    return `${FRAME_DIR}/${FRAME_PREFIX}${number}${FRAME_EXT}`;
  }

  function getScrollProgress() {
    const doc = document.documentElement;
    const maxScroll = Math.max(doc.scrollHeight - window.innerHeight, 1);
    const scrollTop = window.scrollY || window.pageYOffset || doc.scrollTop || 0;
    return Math.min(Math.max(scrollTop / maxScroll, 0), 1);
  }

  function getHeroVeilTarget() {
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    const fadeStart = window.innerHeight * 0.3;
    const fadeEnd = window.innerHeight * 1.1;
    const t = Math.min(
      Math.max((scrollTop - fadeStart) / Math.max(fadeEnd - fadeStart, 1), 0),
      1
    );
    return t * MAX_SCROLL_VEIL;
  }

  function resizeCanvas() {
    const width = canvasStage.clientWidth || window.innerWidth;
    const height = canvasStage.clientHeight || window.innerHeight;
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);

    if (width === viewportWidth && height === viewportHeight && nextDpr === dpr) {
      return;
    }

    viewportWidth = width;
    viewportHeight = height;
    dpr = nextDpr;

    canvas.width = Math.max(1, Math.round(viewportWidth * dpr));
    canvas.height = Math.max(1, Math.round(viewportHeight * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    renderedFrameIndex = -1;
    drawFrame(Math.round(currentFrame));
  }

  function findNearestLoadedIndex(desiredIndex) {
    const clamped = Math.min(Math.max(desiredIndex, 0), FRAME_COUNT - 1);
    if (loaded[clamped]) return clamped;

    for (let offset = 1; offset < FRAME_COUNT; offset++) {
      const prev = clamped - offset;
      if (prev >= 0 && loaded[prev]) return prev;
      const next = clamped + offset;
      if (next < FRAME_COUNT && loaded[next]) return next;
    }

    return -1;
  }

  function drawFrame(desiredIndex) {
    const index = findNearestLoadedIndex(desiredIndex);
    if (index === -1) return;

    const img = frames[index];
    if (!img || !img.naturalWidth || !img.naturalHeight) return;

    const scale = Math.max(
      viewportWidth / img.naturalWidth,
      viewportHeight / img.naturalHeight
    );
    const drawWidth = img.naturalWidth * scale;
    const drawHeight = img.naturalHeight * scale;

    // Gentle bounded right shift on desktop hero keeps the portrait balanced beside left copy
    const progress = currentFrame / (FRAME_COUNT - 1);
    const maxShift = Math.min(Math.max((drawWidth - viewportWidth) * 0.5, 0), 95);
    const heroShift =
      viewportWidth > 760 ? (1 - Math.min(progress / 0.45, 1)) * maxShift : 0;
    const focusKey = Math.round(heroShift);
    if (index === renderedFrameIndex && focusKey === renderedFocusKey) return;

    const minX = viewportWidth - drawWidth;
    const centerX = (viewportWidth - drawWidth) * 0.5;
    const drawX = Math.max(minX, Math.min(0, centerX + heroShift));
    const drawY = (viewportHeight - drawHeight) * 0.5;

    ctx.fillStyle = "#161512";
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);
    ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);

    renderedFrameIndex = index;
    renderedFocusKey = focusKey;
  }

  function updateProgressUI(progress) {
    if (scrollProgressBar) {
      scrollProgressBar.style.width = `${(progress * 100).toFixed(2)}%`;
    }
    if (scrollCue) {
      scrollCue.classList.toggle("hidden", (window.scrollY || 0) > 80);
    }
  }

  function tick(timestamp) {
    if (!lastTimestamp) {
      lastTimestamp = timestamp;
    }

    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
    lastTimestamp = timestamp;

    if (reducedMotionQuery.matches) {
      currentFrame = targetFrame;
      currentVeil = targetVeil;
    } else {
      const alpha = 1 - Math.exp(-SMOOTHING_LAMBDA * dt);
      currentFrame += (targetFrame - currentFrame) * alpha;
      currentVeil += (targetVeil - currentVeil) * alpha;
    }

    if (Math.abs(targetFrame - currentFrame) < 0.02) currentFrame = targetFrame;
    if (Math.abs(targetVeil - currentVeil) < 0.002) currentVeil = targetVeil;

    rootStyle.setProperty("--scroll-veil", currentVeil.toFixed(3));
    drawFrame(Math.round(currentFrame));
    updateProgressUI(currentFrame / (FRAME_COUNT - 1));

    if (currentFrame !== targetFrame || currentVeil !== targetVeil) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      rafId = null;
      lastTimestamp = 0;
    }
  }

  function requestTick() {
    if (rafId === null) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function syncFromScroll(snapImmediate = false) {
    const progress = getScrollProgress();
    targetFrame = progress * (FRAME_COUNT - 1);
    targetVeil = getHeroVeilTarget();

    if (snapImmediate) {
      currentFrame = targetFrame;
      currentVeil = targetVeil;
      rootStyle.setProperty("--scroll-veil", currentVeil.toFixed(3));
      drawFrame(Math.round(currentFrame));
      updateProgressUI(progress);
      return;
    }

    requestTick();
  }

  function buildLoadOrder(priorityIndex) {
    const order = [];
    const seen = new Set();
    const add = (idx) => {
      if (idx >= 0 && idx < FRAME_COUNT && !seen.has(idx)) {
        seen.add(idx);
        order.push(idx);
      }
    };

    add(priorityIndex);
    add(0);
    add(FRAME_COUNT - 1);
    for (let i = 0; i < FRAME_COUNT; i += 8) add(i);
    for (let i = 0; i < FRAME_COUNT; i += 4) add(i);
    for (let i = 0; i < FRAME_COUNT; i += 2) add(i);
    for (let i = 0; i < FRAME_COUNT; i++) add(i);

    return order;
  }

  function loadSingleFrame(index) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";

      img.addEventListener(
        "load",
        () => {
          frames[index] = img;
          loaded[index] = true;

          if (typeof img.decode === "function") {
            img.decode().catch(() => {});
          }

          const desired = Math.round(currentFrame);
          if (
            renderedFrameIndex === -1 ||
            Math.abs(index - desired) < Math.abs(renderedFrameIndex - desired)
          ) {
            drawFrame(desired);
          }

          resolve();
        },
        { once: true }
      );

      img.addEventListener("error", () => resolve(), { once: true });
      img.src = framePath(index);
    });
  }

  function preloadFrames() {
    const queue = buildLoadOrder(Math.round(currentFrame));
    let cursor = 0;

    async function worker() {
      while (cursor < queue.length) {
        const nextIndex = queue[cursor++];
        await loadSingleFrame(nextIndex);
      }
    }

    for (let i = 0; i < CONCURRENCY; i++) {
      worker();
    }
  }

  /* =========================================================
   * 2. Sticky Header, Mobile Menu, Active Nav Link Tracking
   * ========================================================= */
  const siteHeader = document.getElementById("siteHeader");
  const navToggle = document.getElementById("navToggle");
  const mainNav = document.getElementById("mainNav");
  const navLinks = Array.from(document.querySelectorAll(".nav-link"));

  function updateHeaderState() {
    const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    siteHeader.classList.toggle("scrolled", scrollY > 36);
  }

  navToggle.addEventListener("click", () => {
    const open = mainNav.classList.toggle("open");
    navToggle.setAttribute("aria-expanded", String(open));
  });

  navLinks.forEach((link) => {
    link.addEventListener("click", () => {
      mainNav.classList.remove("open");
      navToggle.setAttribute("aria-expanded", "false");
    });
  });

  const sections = ["home", "work", "about", "testimonials", "contact"]
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  if ("IntersectionObserver" in window) {
    const navObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.id;
          navLinks.forEach((link) => {
            link.classList.toggle("active", link.dataset.section === id);
          });
        });
      },
      { rootMargin: "-38% 0px -48% 0px", threshold: 0 }
    );
    sections.forEach((sec) => navObserver.observe(sec));
  }

  /* =========================================================
   * 3. Scroll Reveal & Subtle Metric Counters
   * ========================================================= */
  const reveals = Array.from(document.querySelectorAll(".reveal"));
  if ("IntersectionObserver" in window && !reducedMotionQuery.matches) {
    const revealObserver = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -28px 0px" }
    );
    reveals.forEach((el) => revealObserver.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
  }

  function animateMetric(el) {
    const target = Number(el.dataset.count);
    const decimals = Number(el.dataset.decimals || 0);
    const suffix = el.dataset.suffix || "";
    const duration = 900;
    const start = performance.now();

    function frame(now) {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = target * eased;
      el.textContent = `${val.toFixed(decimals)}${suffix}`;
      if (t < 1) window.requestAnimationFrame(frame);
    }

    window.requestAnimationFrame(frame);
  }

  const metricEls = Array.from(document.querySelectorAll(".metric-value[data-count]"));
  if ("IntersectionObserver" in window && !reducedMotionQuery.matches) {
    const metricObserver = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            animateMetric(entry.target);
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.5 }
    );
    metricEls.forEach((el) => metricObserver.observe(el));
  }

  /* =========================================================
   * 4. Work Category Filtering
   * ========================================================= */
  const filterPills = Array.from(document.querySelectorAll(".filter-pill"));
  const workCards = Array.from(document.querySelectorAll(".work-card"));

  filterPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      const filter = pill.dataset.filter;
      filterPills.forEach((p) => {
        const isActive = p === pill;
        p.classList.toggle("active", isActive);
        p.setAttribute("aria-selected", String(isActive));
      });

      workCards.forEach((card) => {
        const match = filter === "all" || card.dataset.group === filter;
        card.classList.toggle("is-filtered-out", !match);
        if (match) card.classList.add("is-visible");
      });
    });
  });

  /* =========================================================
   * 5. Interactive Work Preview & Contact Modals
   * ========================================================= */
  const workModal = document.getElementById("workModal");
  const workModalImage = document.getElementById("workModalImage");
  const workModalCategory = document.getElementById("workModalCategory");
  const workModalTitle = document.getElementById("workModalTitle");
  const workModalDescription = document.getElementById("workModalDescription");
  const contactModal = document.getElementById("contactModal");
  const contactForm = document.getElementById("contactForm");
  const contactSuccess = document.getElementById("contactSuccess");
  const watchLatestBtn = document.getElementById("watchLatestBtn");

  function openModal(modal) {
    closeAllModals();
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeAllModals() {
    workModal.hidden = true;
    contactModal.hidden = true;
    document.body.style.overflow = "";
  }

  function openWorkCard(card) {
    workModalImage.src = card.dataset.image || "";
    workModalImage.alt = card.dataset.title || "";
    workModalCategory.textContent = card.dataset.category || "";
    workModalTitle.textContent = card.dataset.title || "";
    workModalDescription.textContent = card.dataset.description || "";
    openModal(workModal);
  }

  workCards.forEach((card) => {
    card.addEventListener("click", () => openWorkCard(card));
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openWorkCard(card);
      }
    });
  });

  if (watchLatestBtn && workCards.length > 0) {
    watchLatestBtn.addEventListener("click", (event) => {
      event.preventDefault();
      openWorkCard(workCards[0]);
    });
  }

  document.querySelectorAll("[data-open-contact]").forEach((trigger) => {
    trigger.addEventListener("click", () => {
      contactForm.hidden = false;
      contactSuccess.hidden = true;
      contactForm.reset();
      openModal(contactModal);
    });
  });

  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", closeAllModals);
  });

  [workModal, contactModal].forEach((modal) => {
    modal.addEventListener("click", (event) => {
      if (event.target === modal) closeAllModals();
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeAllModals();
  });

  contactForm.addEventListener("submit", (event) => {
    event.preventDefault();
    contactForm.hidden = true;
    contactSuccess.hidden = false;
  });

  /* =========================================================
   * 6. Boot & Listeners
   * ========================================================= */
  resizeCanvas();
  syncFromScroll(true);
  updateHeaderState();

  window.addEventListener(
    "scroll",
    () => {
      updateHeaderState();
      syncFromScroll(false);
    },
    { passive: true }
  );

  window.addEventListener(
    "resize",
    () => {
      resizeCanvas();
      syncFromScroll(true);
    },
    { passive: true }
  );

  window.addEventListener(
    "load",
    () => {
      resizeCanvas();
      syncFromScroll(true);
      updateHeaderState();
    },
    { passive: true }
  );

  window.addEventListener(
    "pageshow",
    () => {
      syncFromScroll(true);
      updateHeaderState();
    },
    { passive: true }
  );

  preloadFrames();
})();
