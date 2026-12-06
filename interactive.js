/**
 * Interactive layer for the profile page: scroll progress, active nav link,
 * count-up stats, areas-of-care tabs and the expandable, filterable
 * experience timeline. The page stays fully readable without this file.
 */
(() => {
    'use strict';

    const HEADER_OFFSET = 120;
    const COUNT_DURATION_MS = 1200;

    document.documentElement.classList.add('js');

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /** Scroll progress bar and active nav link, updated once per frame. */
    function initScrollTracking() {
        const bar = document.querySelector('.scroll-progress');
        const links = Array.from(document.querySelectorAll('.nav-link[href^="#"]'));
        // Every section counts, so a section without a nav link clears the highlight.
        const sections = Array.from(document.querySelectorAll('main section[id]'));
        let ticking = false;

        function update() {
            ticking = false;
            const scrollable = document.documentElement.scrollHeight - window.innerHeight;
            const progress = scrollable > 0 ? Math.min(window.scrollY / scrollable, 1) : 0;
            if (bar) bar.style.transform = `scaleX(${progress})`;

            const current = sections
                .filter(section => section.getBoundingClientRect().top <= HEADER_OFFSET)
                .pop();
            const currentHref = current ? `#${current.id}` : null;

            links.forEach(link => {
                const isActive = link.getAttribute('href') === currentHref;
                link.classList.toggle('active', isActive);
                if (isActive) link.setAttribute('aria-current', 'true');
                else link.removeAttribute('aria-current');
            });
        }

        function requestUpdate() {
            if (ticking) return;
            ticking = true;
            window.requestAnimationFrame(update);
        }

        window.addEventListener('scroll', requestUpdate, { passive: true });
        window.addEventListener('resize', requestUpdate);
        update();
    }

    /** Animate one stat from 0 to its data-count value. */
    function runCount(el) {
        const target = Number(el.dataset.count);
        const suffix = el.dataset.suffix || '';
        if (!Number.isFinite(target)) return;

        const start = performance.now();

        function frame(now) {
            const t = Math.min((now - start) / COUNT_DURATION_MS, 1);
            const eased = 1 - Math.pow(1 - t, 3);
            el.textContent = `${Math.round(target * eased)}${suffix}`;
            if (t < 1) window.requestAnimationFrame(frame);
        }

        window.requestAnimationFrame(frame);
    }

    /** Count stats up the first time they scroll into view. */
    function initCountUp() {
        const stats = document.querySelectorAll('.stat-number[data-count]');
        if (!stats.length || reduceMotion || !('IntersectionObserver' in window)) return;

        const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                observer.unobserve(entry.target);
                runCount(entry.target);
            });
        }, { threshold: 0.6 });

        stats.forEach(stat => observer.observe(stat));
    }

    /** Areas-of-care tabs with arrow-key navigation. */
    function initCareTabs() {
        const tabs = Array.from(document.querySelectorAll('.care-tab'));
        if (!tabs.length) return;

        function select(tab, moveFocus) {
            tabs.forEach(other => {
                const selected = other === tab;
                const panel = document.getElementById(other.getAttribute('aria-controls'));
                other.setAttribute('aria-selected', String(selected));
                other.tabIndex = selected ? 0 : -1;
                if (!panel) return;
                panel.hidden = !selected;
                panel.classList.toggle('is-entering', selected);
            });
            if (moveFocus) tab.focus();
        }

        function onKeydown(event) {
            const index = tabs.indexOf(event.currentTarget);
            const targets = {
                ArrowRight: tabs[(index + 1) % tabs.length],
                ArrowLeft: tabs[(index - 1 + tabs.length) % tabs.length],
                Home: tabs[0],
                End: tabs[tabs.length - 1]
            };
            const next = targets[event.key];
            if (!next) return;
            event.preventDefault();
            select(next, true);
        }

        tabs.forEach(tab => {
            tab.addEventListener('click', () => select(tab, false));
            tab.addEventListener('keydown', onKeydown);
        });

        select(tabs.find(tab => tab.getAttribute('aria-selected') === 'true') || tabs[0], false);
    }

    /** Open or close one experience card. */
    function setOpen(item, open) {
        const toggle = item.querySelector('.xp-toggle');
        item.classList.toggle('is-open', open);
        if (toggle) toggle.setAttribute('aria-expanded', String(open));
    }

    /** Expandable cards plus the expand-all control. */
    function initExperienceToggles(items) {
        const expandAll = document.getElementById('xpExpandAll');

        function allVisibleOpen() {
            const visible = items.filter(item => !item.hidden);
            return visible.length > 0 && visible.every(item => item.classList.contains('is-open'));
        }

        // The label alone carries the state; a pressed state would contradict it.
        function syncExpandAll() {
            if (!expandAll) return;
            expandAll.textContent = allVisibleOpen() ? 'Collapse all' : 'Expand all';
        }

        items.forEach(item => {
            setOpen(item, item.hasAttribute('data-open'));
            const toggle = item.querySelector('.xp-toggle');
            if (!toggle) return;
            toggle.addEventListener('click', () => {
                setOpen(item, !item.classList.contains('is-open'));
                syncExpandAll();
            });
        });

        if (expandAll) {
            expandAll.addEventListener('click', () => {
                const open = !allVisibleOpen();
                items.filter(item => !item.hidden).forEach(item => setOpen(item, open));
                syncExpandAll();
            });
        }

        syncExpandAll();
        return syncExpandAll;
    }

    /** Filter chips: show only roles tagged with the chosen focus area. */
    function initExperienceFilters(items, onChange) {
        const chips = Array.from(document.querySelectorAll('.xp-chip'));
        const status = document.getElementById('xpStatus');
        const empty = document.getElementById('xpEmpty');
        if (!chips.length) return;

        function apply(filter) {
            let shown = 0;
            items.forEach(item => {
                const tags = (item.dataset.tags || '').split(/\s+/);
                const match = filter === 'all' || tags.includes(filter);
                item.hidden = !match;
                if (match) {
                    shown += 1;
                    item.classList.add('visible');
                }
            });

            chips.forEach(chip => {
                chip.setAttribute('aria-pressed', String(chip.dataset.filter === filter));
            });
            if (status) status.textContent = `Showing ${shown} of ${items.length} roles`;
            if (empty) empty.hidden = shown > 0;
            onChange();
        }

        chips.forEach(chip => {
            chip.addEventListener('click', () => apply(chip.dataset.filter));
        });

        if (status) status.textContent = `Showing ${items.length} of ${items.length} roles`;
    }

    function initExperience() {
        const items = Array.from(document.querySelectorAll('.xp-item'));
        if (!items.length) return;
        const syncExpandAll = initExperienceToggles(items);
        initExperienceFilters(items, syncExpandAll);
    }

    initScrollTracking();
    initCountUp();
    initCareTabs();
    initExperience();
})();
