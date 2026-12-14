/* ===== projects.js ===== */
(function (HB) {
  'use strict';

  let _initialized = false;
  let _renamingProjectId = null;
  let _renderGen = 0;
  let _lessonLoadHandler = null;

  const READY_LESSONS = [
    {
      id: 'lesson-harakat',
      url: 'lessons/harakat.html',
      sidebarKey: 'lessons.harakatTitle',
      titleAr: 'الحروف والحركات',
      titleEn: 'Arabic Letters & Harakat',
      descAr: 'الفتحة · الكسرة · الضمة · خطوة أكبر · المقارنة بين الحركات الثلاث',
      descEn: 'Fatha · Kasra · Damma · Progressive Chains · Comparison',
      sections: 5,
      cards: 280,
      accent: 'gold'
    },
    {
      id: 'lesson-madoud',
      url: 'lessons/madoud.html',
      sidebarKey: 'lessons.madoudTitle',
      titleAr: 'المدود',
      titleEn: 'Arabic Madd (Long Vowels)',
      descAr: 'المد بالألف · المد بالواو · المد بالياء · متشابهات ومقارنات وجمل المصحف',
      descEn: 'Madd Alif · Madd Waw · Madd Ya · Comparisons & Quranic Drills',
      sections: 18,
      cards: 540,
      accent: 'cobalt'
    },
    {
      id: 'lesson-sukoon',
      url: 'lessons/sukoon.html',
      sidebarKey: 'lessons.sukoonTitle',
      titleAr: 'السكون والقلقلة واللام القمرية',
      titleEn: 'Sukoon, Qalqalah & Lam Qamariyyah',
      descAr: 'تعريف السكون · تدريبات المقاطع · القلقلة · اللام القمرية · اختبارات تفاعلية',
      descEn: 'Sukoon Basics · Syllable Blending · Qalqalah · Lam Qamariyyah · Quizzes',
      slides: 33,
      kind: 'deck',
      accent: 'emerald'
    },
    {
      id: 'lesson-shaddah',
      url: 'lessons/shaddah.html',
      sidebarKey: 'lessons.shaddahTitle',
      titleAr: 'الشدّة والغنّة ومدّ العوض',
      titleEn: 'Shaddah, Ghunnah & Madd Al-Iwad',
      descAr: 'قاعدة الشدّة · الشدّة مع الحركات الثلاث · النون والميم المشدّدتان · مدّ العوض',
      descEn: 'Shaddah Rule · Fatha/Kasra/Damma · Noon & Meem Ghunnah · Madd Al-Iwad',
      slides: 21,
      kind: 'deck',
      accent: 'violet'
    },
    {
      id: 'lesson-tanween',
      url: 'lessons/tanween.html',
      sidebarKey: 'lessons.tanweenTitle',
      titleAr: 'التنوين والنون الساكنة',
      titleEn: 'Tanween & Noon Sakinah',
      descAr: 'تنوين الفتح والكسر والضم · النون الساكنة · الإظهار الحلقي · الإقلاب · نطق واختبارات',
      descEn: 'Fath, Kasr & Damm Tanween · Noon Sakinah · Izhar & Iqlab · Audio & Quizzes',
      slides: 49,
      kind: 'deck',
      accent: 'amber'
    },
    {
      id: 'lesson-hamzah-lam',
      url: 'lessons/hamzah-lam.html',
      sidebarKey: 'lessons.hamzahLamTitle',
      titleAr: 'همزة الوصل والقطع · اللام الشمسية والقمرية',
      titleEn: 'Hamzat Wasl & Qat · Solar & Lunar Lam',
      descAr: 'همزة الوصل والقطع · اللام الشمسية والقمرية · تظليل تفاعلي للحروف واختبارات',
      descEn: 'Hamzat Wasl & Qat · Lam Shamsiyyah & Qamariyyah · Letter Highlights & Quizzes',
      slides: 22,
      kind: 'deck',
      accent: 'rose'
    }
  ];

  function $(id) {
    return document.getElementById(id);
  }

  function t(key, vars) {
    if (HB.i18n && typeof HB.i18n.t === 'function') {
      return HB.i18n.t(key, vars);
    }
    return key;
  }

  function toast(message, type) {
    if (HB.ui && typeof HB.ui.toast === 'function') {
      HB.ui.toast(message, type || 'info');
    }
  }

  function refreshIcons() {
    if (HB.ui && typeof HB.ui.refreshIcons === 'function') {
      HB.ui.refreshIcons();
    }
  }

  function isOpen() {
    const modal = $('modal-projects');
    return Boolean(modal && !modal.classList.contains('hidden') && modal.getAttribute('aria-hidden') !== 'true');
  }

  function syncWorkspaceAfterProjectSwitch() {
    if (!HB.slides) return;
    if (typeof HB.slides.updateStageVisibility === 'function') {
      HB.slides.updateStageVisibility();
    }
    if (typeof HB.slides.renderFilmstrip === 'function') {
      HB.slides.renderFilmstrip();
    }
    if (typeof HB.slides.updateSlideCounters === 'function') {
      HB.slides.updateSlideCounters();
    }
    if (HB.state && HB.state.viewMode === 'board' && typeof HB.slides.renderBoardMode === 'function') {
      HB.slides.renderBoardMode();
    }
  }

  async function syncHeaderAndEmptyBtn() {
    const nameEl = $('active-project-name');
    const switcherBtn = $('btn-open-projects');
    const rawName = HB.state && typeof HB.state.activeProjectName === 'string'
      ? HB.state.activeProjectName.trim()
      : '';
    const displayName = rawName || t('projects.untitled');

    if (nameEl) {
      nameEl.textContent = displayName;
      nameEl.title = displayName;
    }
    if (switcherBtn) {
      switcherBtn.setAttribute('aria-label', displayName);
    }

    const emptyBtn = $('btn-open-projects-empty');
    if (!emptyBtn) return;

    if (!HB.storage || typeof HB.storage.listProjects !== 'function') {
      emptyBtn.classList.add('hidden');
      return;
    }

    try {
      const projects = await HB.storage.listProjects();
      const hasSaved = Array.isArray(projects) && projects.length > 0;
      emptyBtn.classList.toggle('hidden', !hasSaved);
    } catch (err) {
      console.warn('[HB.projects] Failed to check saved projects:', err);
      emptyBtn.classList.add('hidden');
    }
  }

  function resolveCoverUrl(proj) {
    if (!proj || typeof proj !== 'object') return '';
    if (typeof proj.coverDataUrl === 'string' && proj.coverDataUrl) return proj.coverDataUrl;
    if (typeof proj.thumbnailDataUrl === 'string' && proj.thumbnailDataUrl) return proj.thumbnailDataUrl;
    if (typeof proj.cover === 'string' && proj.cover) return proj.cover;
    if (Array.isArray(proj.slides) && proj.slides[0] && typeof proj.slides[0].imageDataUrl === 'string') {
      return proj.slides[0].imageDataUrl;
    }
    return '';
  }

  function resolveSlideCount(proj) {
    if (typeof proj.slideCount === 'number') return proj.slideCount;
    if (Array.isArray(proj.slides)) return proj.slides.length;
    return 0;
  }

  function resolveStepCount(proj) {
    if (typeof proj.stepCount === 'number') return proj.stepCount;
    if (Array.isArray(proj.slides)) {
      return proj.slides.reduce(function (sum, slide) {
        return sum + (slide && Array.isArray(slide.steps) ? slide.steps.length : 0);
      }, 0);
    }
    return 0;
  }

  async function handleOpenProject(proj) {
    if (!proj || !proj.id) return;
    if (!HB.storage || typeof HB.storage.openProject !== 'function') return;

    if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
      HB.timeline.stopReplayAndRestore();
    }
    if (HB.canvas && typeof HB.canvas.persistActiveSlide === 'function') {
      HB.canvas.persistActiveSlide();
    }

    await HB.storage.openProject(proj.id);
    closeModal();
    syncWorkspaceAfterProjectSwitch();
    await syncHeaderAndEmptyBtn();

    const openedName = (HB.state && HB.state.activeProjectName) || proj.name || t('projects.untitled');
    toast(t('projects.openedToast', { name: openedName }), 'success');
  }

  function buildProjectCard(proj, dtf) {
    const isActive = Boolean(HB.state && HB.state.activeProjectId && proj.id === HB.state.activeProjectId);
    const untitled = t('projects.untitled');
    const displayName = (proj.name && String(proj.name).trim()) || untitled;
    const isRenaming = _renamingProjectId === proj.id;

    const card = document.createElement('article');
    card.className = 'project-card' + (isActive ? ' is-active' : '');
    card.dataset.projectId = String(proj.id);

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'project-thumb-wrap';

    const coverUrl = resolveCoverUrl(proj);
    if (coverUrl) {
      const img = document.createElement('img');
      img.className = 'project-thumb';
      img.src = coverUrl;
      img.alt = displayName;
      img.loading = 'lazy';
      thumbWrap.appendChild(img);
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'project-thumb-placeholder';
      const logoImg = document.createElement('img');
      logoImg.src = 'assets/logo.png';
      logoImg.alt = 'HoodBoard';
      logoImg.width = 44;
      logoImg.height = 44;
      placeholder.appendChild(logoImg);
      thumbWrap.appendChild(placeholder);
    }

    if (isActive) {
      const activeBadge = document.createElement('span');
      activeBadge.className = 'project-active-badge';
      activeBadge.innerHTML = '<i data-lucide="check"></i>';
      const badgeLabel = document.createElement('span');
      badgeLabel.textContent = t('projects.activeBadge');
      activeBadge.appendChild(badgeLabel);
      thumbWrap.appendChild(activeBadge);
    }

    const body = document.createElement('div');
    body.className = 'project-card-body';

    if (isRenaming) {
      const renameRow = document.createElement('div');
      renameRow.className = 'project-rename-row';

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'project-rename-input';
      input.value = proj.name || '';
      input.setAttribute('aria-label', t('projects.rename'));

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'project-btn project-rename-save';
      saveBtn.title = t('confirm.ok');
      saveBtn.innerHTML = '<i data-lucide="check"></i>';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'project-btn project-rename-cancel';
      cancelBtn.title = t('confirm.cancel');
      cancelBtn.innerHTML = '<i data-lucide="x"></i>';

      const commitRename = async function () {
        const nextName = input.value.trim();
        _renamingProjectId = null;
        if (nextName && nextName !== (proj.name || '').trim()) {
          if (HB.storage && typeof HB.storage.renameProject === 'function') {
            await HB.storage.renameProject(proj.id, nextName);
            toast(t('projects.renamedToast'), 'success');
          }
        }
        await syncHeaderAndEmptyBtn();
        await renderProjectsGrid();
      };

      const cancelRename = function () {
        _renamingProjectId = null;
        renderProjectsGrid();
      };

      renameRow.addEventListener('click', function (e) {
        e.stopPropagation();
      });
      saveBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        commitRename();
      });
      cancelBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        cancelRename();
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          commitRename();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          cancelRename();
        }
      });

      renameRow.append(input, saveBtn, cancelBtn);
      body.appendChild(renameRow);

      setTimeout(function () {
        input.focus();
        input.select();
      }, 0);
    } else {
      const titleEl = document.createElement('div');
      titleEl.className = 'project-card-title';
      titleEl.textContent = displayName;
      titleEl.title = displayName;
      body.appendChild(titleEl);
    }

    const metaEl = document.createElement('div');
    metaEl.className = 'project-card-meta';
    const countsText = t('projects.meta', {
      slides: resolveSlideCount(proj),
      steps: resolveStepCount(proj)
    });
    const ts = proj.updatedAt || proj.createdAt;
    const dateText = ts ? dtf.format(new Date(ts)) : '';
    metaEl.textContent = dateText ? countsText + ' · ' + dateText : countsText;
    body.appendChild(metaEl);

    const actions = document.createElement('div');
    actions.className = 'project-card-actions';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'project-btn project-open-btn';
    openBtn.innerHTML = '<i data-lucide="folder-open"></i>';
    const openLabel = document.createElement('span');
    openLabel.textContent = t('projects.openBtn');
    openBtn.appendChild(openLabel);
    openBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      handleOpenProject(proj);
    });

    const rightGroup = document.createElement('div');
    rightGroup.className = 'project-card-actions-group';

    const renameBtn = document.createElement('button');
    renameBtn.type = 'button';
    renameBtn.className = 'project-btn project-rename-btn';
    renameBtn.title = t('projects.rename');
    renameBtn.setAttribute('aria-label', t('projects.rename'));
    renameBtn.innerHTML = '<i data-lucide="edit-2"></i>';
    renameBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      _renamingProjectId = proj.id;
      renderProjectsGrid();
    });

    const dupBtn = document.createElement('button');
    dupBtn.type = 'button';
    dupBtn.className = 'project-btn project-dup-btn';
    dupBtn.title = t('projects.duplicate');
    dupBtn.setAttribute('aria-label', t('projects.duplicate'));
    dupBtn.innerHTML = '<i data-lucide="copy"></i>';
    dupBtn.addEventListener('click', async function (e) {
      e.stopPropagation();
      if (!HB.storage || typeof HB.storage.duplicateProject !== 'function') return;
      dupBtn.disabled = true;
      try {
        await HB.storage.duplicateProject(proj.id);
        toast(t('projects.duplicatedToast'), 'success');
        await syncHeaderAndEmptyBtn();
        await renderProjectsGrid();
      } finally {
        dupBtn.disabled = false;
      }
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'project-btn project-delete-btn';
    delBtn.title = t('projects.delete');
    delBtn.setAttribute('aria-label', t('projects.delete'));
    delBtn.innerHTML = '<i data-lucide="trash-2"></i>';
    delBtn.addEventListener('click', async function (e) {
      e.stopPropagation();
      if (!HB.storage || typeof HB.storage.deleteProject !== 'function') return;

      let confirmed = true;
      if (HB.ui && typeof HB.ui.confirm === 'function') {
        confirmed = await HB.ui.confirm({
          title: t('projects.confirmDeleteTitle'),
          message: t('projects.confirmDeleteMsg', { name: displayName }),
          confirmText: t('projects.delete'),
          danger: true
        });
      }
      if (!confirmed) return;

      delBtn.disabled = true;
      try {
        await HB.storage.deleteProject(proj.id);
        syncWorkspaceAfterProjectSwitch();
        await syncHeaderAndEmptyBtn();
        await renderProjectsGrid();
        toast(t('projects.deletedToast'), 'info');
      } finally {
        delBtn.disabled = false;
      }
    });

    rightGroup.append(renameBtn, dupBtn, delBtn);
    actions.append(openBtn, rightGroup);
    body.appendChild(actions);

    card.append(thumbWrap, body);

    card.addEventListener('click', function () {
      if (_renamingProjectId === proj.id) return;
      handleOpenProject(proj);
    });

    return card;
  }

  async function renderProjectsGrid() {
    const grid = $('projects-grid');
    if (!grid) return;

    const gen = ++_renderGen;
    const lang = HB.state && HB.state.lang === 'en' ? 'en' : 'ar';

    let projects = [];
    if (HB.storage && typeof HB.storage.listProjects === 'function') {
      try {
        projects = await HB.storage.listProjects();
      } catch (err) {
        console.warn('[HB.projects] listProjects failed:', err);
        projects = [];
      }
    }

    if (gen !== _renderGen) return;

    grid.innerHTML = '';

    const searchInput = $('input-project-search');
    const query = searchInput ? searchInput.value.trim().toLowerCase() : '';
    const untitledLower = t('projects.untitled').toLowerCase();

    const filtered = (Array.isArray(projects) ? projects : []).filter(function (proj) {
      if (!query) return true;
      const name = String(proj && proj.name ? proj.name : '').toLowerCase();
      return name.indexOf(query) !== -1 || (!name && untitledLower.indexOf(query) !== -1);
    });

    if (!projects || projects.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'projects-empty';
      empty.innerHTML = '<i data-lucide="folder-kanban"></i>';
      const p = document.createElement('p');
      p.textContent = t('projects.empty');
      empty.appendChild(p);
      grid.appendChild(empty);
      refreshIcons();
      return;
    }

    if (filtered.length === 0) {
      const noMatch = document.createElement('div');
      noMatch.className = 'projects-empty';
      noMatch.innerHTML = '<i data-lucide="search-x"></i>';
      const p = document.createElement('p');
      p.textContent = t('projects.noMatches');
      noMatch.appendChild(p);
      grid.appendChild(noMatch);
      refreshIcons();
      return;
    }

    const dtf = new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'ar-SA', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });

    filtered.forEach(function (proj) {
      grid.appendChild(buildProjectCard(proj, dtf));
    });

    refreshIcons();
  }

  function renderFeaturedLessons() {
    const section = $('featured-lessons-section');
    const grid = $('featured-lessons-grid');
    if (!grid) return;

    const lang = HB.state && HB.state.lang === 'en' ? 'en' : 'ar';
    const searchInput = $('input-project-search');
    const query = searchInput ? searchInput.value.trim().toLowerCase() : '';

    const filtered = READY_LESSONS.filter(function (lesson) {
      if (!query) return true;
      const haystack = [
        lesson.titleAr,
        lesson.titleEn,
        lesson.descAr,
        lesson.descEn
      ].join(' ').toLowerCase();
      return haystack.indexOf(query) !== -1;
    });

    grid.innerHTML = '';

    if (section) {
      section.classList.toggle('hidden', filtered.length === 0);
    }

    if (filtered.length === 0) return;

    const deckTags = t('projects.deckTags')
      .split('·')
      .map(function (part) { return part.trim(); })
      .filter(Boolean);
    const lessonTags = t('projects.lessonTags')
      .split('·')
      .map(function (part) { return part.trim(); })
      .filter(Boolean);

    filtered.forEach(function (lesson) {
      const langTitle = lang === 'en' ? lesson.titleEn : lesson.titleAr;
      const desc = lang === 'en' ? lesson.descEn : lesson.descAr;
      const isDeck = lesson.kind === 'deck';
      const tags = isDeck ? deckTags : lessonTags;

      const card = document.createElement('article');
      card.className = 'lesson-featured-card';
      card.dataset.lessonId = lesson.id;
      card.dataset.accent = lesson.accent || 'gold';

      const banner = document.createElement('div');
      banner.className = 'lesson-featured-banner';

      const badge = document.createElement('span');
      badge.className = 'lesson-featured-badge';
      badge.innerHTML = '<i data-lucide="sparkles"></i>';
      const badgeText = document.createElement('span');
      badgeText.textContent = t('projects.interactiveBadge');
      badge.appendChild(badgeText);

      const metaPill = document.createElement('span');
      metaPill.className = 'lesson-featured-meta-pill';
      metaPill.textContent = isDeck
        ? t('projects.deckMeta', { slides: lesson.slides })
        : t('projects.lessonMeta', {
          sections: lesson.sections,
          cards: lesson.cards
        });

      banner.append(badge, metaPill);

      const body = document.createElement('div');
      body.className = 'lesson-featured-body';

      const titleEl = document.createElement('h3');
      titleEl.className = 'lesson-featured-title';
      titleEl.textContent = langTitle;

      const descEl = document.createElement('p');
      descEl.className = 'lesson-featured-desc';
      descEl.textContent = desc;

      const tagsRow = document.createElement('div');
      tagsRow.className = 'lesson-featured-tags';
      tags.forEach(function (tagLabel) {
        const tag = document.createElement('span');
        tag.className = 'lesson-feature-tag';
        tag.textContent = tagLabel;
        tagsRow.appendChild(tag);
      });

      const footer = document.createElement('div');
      footer.className = 'lesson-featured-footer';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'hb-btn hb-btn-primary lesson-featured-open-btn';
      openBtn.innerHTML = '<i data-lucide="play"></i>';
      const openLabel = document.createElement('span');
      openLabel.textContent = t('projects.openLessonBtn');
      openBtn.appendChild(openLabel);

      openBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        openLesson(lesson);
      });

      footer.appendChild(openBtn);
      body.append(titleEl, descEl, tagsRow, footer);
      card.append(banner, body);

      card.addEventListener('click', function () {
        openLesson(lesson);
      });

      grid.appendChild(card);
    });

    refreshIcons();
  }

  function renderFilmstripLessons() {
    const container = $('filmstrip-lessons-list');
    if (!container) return;

    const lang = HB.state && HB.state.lang === 'en' ? 'en' : 'ar';
    container.innerHTML = '';

    READY_LESSONS.forEach(function (lesson) {
      const btn = document.createElement('button');
      btn.id = 'sidebar-' + lesson.id;
      btn.className = 'filmstrip-lesson-btn';
      btn.type = 'button';
      btn.dataset.lessonId = lesson.id;

      const label = lesson.sidebarKey
        ? t(lesson.sidebarKey)
        : (lang === 'en' ? lesson.titleEn : lesson.titleAr);
      btn.title = label;

      const dot = document.createElement('span');
      dot.className = 'filmstrip-lesson-dot is-' + (lesson.accent || 'gold');

      const titleSpan = document.createElement('span');
      titleSpan.className = 'filmstrip-lesson-title';
      if (lesson.sidebarKey) {
        titleSpan.setAttribute('data-i18n', lesson.sidebarKey);
      }
      titleSpan.textContent = label;

      const arrow = document.createElement('i');
      arrow.setAttribute('data-lucide', 'arrow-up-left');
      arrow.className = 'filmstrip-lesson-arrow';

      btn.append(dot, titleSpan, arrow);
      btn.addEventListener('click', function () {
        openLesson(lesson);
      });

      container.appendChild(btn);
    });

    refreshIcons();
  }

  function postThemeToLessonIframe(iframe) {
    if (!iframe || !iframe.contentWindow) return;
    const theme = HB.state && HB.state.theme === 'light' ? 'light' : 'dark';
    try {
      iframe.contentWindow.postMessage({ type: 'hb:set-theme', theme: theme }, '*');
    } catch (err) {
      console.warn('[HB.projects] Failed to post theme to lesson iframe:', err);
    }
  }

  async function openLesson(lesson) {
    const target = typeof lesson === 'string'
      ? READY_LESSONS.find(function (item) { return item.id === lesson; })
      : lesson;
    if (!target || !target.url) return;

    closeModal();

    if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
      HB.timeline.stopReplayAndRestore();
    }
    if (HB.canvas && typeof HB.canvas.persistActiveSlide === 'function') {
      HB.canvas.persistActiveSlide();
    }
    if (HB.storage && typeof HB.storage.saveWorkspace === 'function') {
      try {
        await HB.storage.saveWorkspace();
      } catch (err) {
        console.warn('[HB.projects] Pre-lesson saveWorkspace failed:', err);
      }
    }

    const stage = $('lesson-stage');
    const iframe = $('lesson-iframe');
    if (!stage || !iframe) return;

    if (_lessonLoadHandler) {
      iframe.removeEventListener('load', _lessonLoadHandler);
      _lessonLoadHandler = null;
    }

    _lessonLoadHandler = function () {
      postThemeToLessonIframe(iframe);
    };
    iframe.addEventListener('load', _lessonLoadHandler, { once: true });

    iframe.src = target.url;
    stage.classList.remove('hidden');
    stage.setAttribute('aria-hidden', 'false');
  }

  function closeLesson() {
    const stage = $('lesson-stage');
    const iframe = $('lesson-iframe');

    if (iframe) {
      if (_lessonLoadHandler) {
        iframe.removeEventListener('load', _lessonLoadHandler);
        _lessonLoadHandler = null;
      }
      iframe.src = 'about:blank';
    }

    if (stage) {
      stage.classList.add('hidden');
      stage.setAttribute('aria-hidden', 'true');
    }

    if (HB.bus && typeof HB.bus.emit === 'function') {
      HB.bus.emit('view:changed');
    }
  }

  async function openModal() {
    const modal = $('modal-projects');
    if (!modal) return;

    _renamingProjectId = null;

    if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
      HB.timeline.stopReplayAndRestore();
    }
    if (HB.canvas && typeof HB.canvas.persistActiveSlide === 'function') {
      HB.canvas.persistActiveSlide();
    }
    if (HB.storage && typeof HB.storage.saveWorkspace === 'function') {
      try {
        await HB.storage.saveWorkspace();
      } catch (err) {
        console.warn('[HB.projects] Pre-open saveWorkspace failed:', err);
      }
    }

    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    const modalBody = modal.querySelector('.modal-body');
    if (modalBody) modalBody.scrollTop = 0;

    renderFeaturedLessons();
    await renderProjectsGrid();
  }

  function closeModal() {
    const modal = $('modal-projects');
    if (!modal) return;

    _renamingProjectId = null;
    _renderGen++;
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
  }

  function init() {
    if (_initialized) return;
    _initialized = true;

    const btnOpenHeader = $('btn-open-projects');
    if (btnOpenHeader) {
      btnOpenHeader.addEventListener('click', function () {
        openModal();
      });
    }

    const btnOpenEmpty = $('btn-open-projects-empty');
    if (btnOpenEmpty) {
      btnOpenEmpty.addEventListener('click', function () {
        openModal();
      });
    }

    const btnOpenLessonsEmpty = $('btn-open-lessons-empty');
    if (btnOpenLessonsEmpty) {
      btnOpenLessonsEmpty.addEventListener('click', function () {
        openModal();
      });
    }

    const btnClose = $('btn-projects-close');
    if (btnClose) {
      btnClose.addEventListener('click', function () {
        closeModal();
      });
    }

    const modal = $('modal-projects');
    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) {
          closeModal();
        }
      });
    }

    const btnNew = $('btn-new-project');
    if (btnNew) {
      btnNew.addEventListener('click', async function () {
        if (!HB.storage || typeof HB.storage.createNewProject !== 'function') return;
        btnNew.disabled = true;
        try {
          if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
            HB.timeline.stopReplayAndRestore();
          }
          if (HB.canvas && typeof HB.canvas.persistActiveSlide === 'function') {
            HB.canvas.persistActiveSlide();
          }
          await HB.storage.createNewProject();
          closeModal();
          syncWorkspaceAfterProjectSwitch();
          await syncHeaderAndEmptyBtn();
          toast(t('projects.createdToast'), 'success');
        } finally {
          btnNew.disabled = false;
        }
      });
    }

    const searchInput = $('input-project-search');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        if (isOpen()) {
          renderFeaturedLessons();
          renderProjectsGrid();
        }
      });
    }

    renderFilmstripLessons();

    window.addEventListener('message', function (e) {
      if (e.data && e.data.type === 'hb:close-lesson') {
        closeLesson();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !isOpen()) return;
      const confirmModal = $('modal-confirm');
      if (confirmModal && !confirmModal.classList.contains('hidden')) return;
      if (e.target && e.target.classList && e.target.classList.contains('project-rename-input')) return;
      closeModal();
    });

    if (HB.bus && typeof HB.bus.on === 'function') {
      HB.bus.on('project:changed', function () {
        syncHeaderAndEmptyBtn();
      });
      HB.bus.on('slides:updated', function () {
        syncHeaderAndEmptyBtn();
      });
      HB.bus.on('lang:changed', function () {
        syncHeaderAndEmptyBtn();
        renderFilmstripLessons();
        if (isOpen()) {
          renderFeaturedLessons();
          renderProjectsGrid();
        }
      });
      HB.bus.on('theme:changed', function () {
        const stage = $('lesson-stage');
        const iframe = $('lesson-iframe');
        if (stage && !stage.classList.contains('hidden') && iframe) {
          postThemeToLessonIframe(iframe);
        }
      });
    }

    syncHeaderAndEmptyBtn();
  }

  HB.projects = {
    init: init,
    openModal: openModal,
    closeModal: closeModal,
    openLesson: openLesson,
    closeLesson: closeLesson,
    renderFeaturedLessons: renderFeaturedLessons,
    renderFilmstripLessons: renderFilmstripLessons,
    renderProjectsGrid: renderProjectsGrid,
    syncHeaderAndEmptyBtn: syncHeaderAndEmptyBtn
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      setTimeout(function () {
        if (!_initialized) init();
      }, 50);
    });
  } else {
    setTimeout(function () {
      if (!_initialized) init();
    }, 50);
  }
})(window.HB);
