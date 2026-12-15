// אנימציות האתר - IBS: הופעה בגלילה, וכניסת הטקסט בקרוסלה של דף הבית.
// בלי JavaScript, או כשמוגדרת "הפחתת תנועה", כל התוכן פשוט מוצג כרגיל.
(function () {
    'use strict';

    if (!('IntersectionObserver' in window) || !Element.prototype.animate) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
    const SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
    const STAGGER = 110;
    // פרטים בתוך כרטיס שנכנסים רגע אחריו: אייקון, מספר שלב, תמונת סוכן
    const DETAILS = ':scope > i, .service-icon, .step-number';
    const SELECTOR = [
        '.section-title', '.section-header', '.why-us-card', '.service-card',
        '.about-text', '.faq-item', '.booking-container', '.check-banner',
        '.step-item', '.cta-section > *', '.team-intro-card', '.agent-card',
        '.value-item', '.news-card', '.live-feed-card', '.edu-section > div',
        '.calculator-section > div', '.policy-section', '.terms-section'
    ].join(',');

    function rise(el, delay) {
        el.animate([
            { opacity: 0, transform: 'translateY(36px) scale(0.97)', filter: 'blur(8px)' },
            { opacity: 1, transform: 'none', filter: 'blur(0)' }
        ], { duration: 900, delay: delay, easing: EASE, fill: 'backwards' });
    }

    function details(el, delay) {
        el.querySelectorAll(DETAILS).forEach(function (d) {
            d.animate(
                [{ opacity: 0, transform: 'scale(0.4) rotate(-20deg)' }, { opacity: 1, transform: 'none' }],
                { duration: 700, delay: delay + 280, easing: SPRING, fill: 'backwards' }
            );
        });
        el.querySelectorAll('.agent-photo-wrap img').forEach(function (img) {
            img.animate(
                [{ transform: 'scale(1.15)' }, { transform: 'none' }],
                { duration: 1400, delay: delay, easing: EASE, fill: 'backwards' }
            );
        });
        // הקו הצבעוני מתחת לכותרת נמתח מהמרכז
        if (el.classList.contains('section-title')) {
            try {
                el.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
                    duration: 800, delay: delay + 250, easing: EASE, fill: 'backwards', pseudoElement: '::after'
                });
            } catch (e) { /* דפדפן ישן: הקו פשוט מופיע */ }
        }
    }

    function reveal(el, delay) {
        observer.unobserve(el);
        if (!el.classList.contains('ibs-wait')) return;
        el.classList.remove('ibs-wait');
        if (delay === null) return;
        rise(el, delay);
        details(el, delay);
    }

    const observer = new IntersectionObserver(function (entries) {
        entries.filter(function (e) { return e.isIntersecting; })
            .forEach(function (e, i) { reveal(e.target, Math.min(i, 5) * STAGGER); });
    }, { rootMargin: '0px 0px -6% 0px' });

    // רק מה שמתחת למסך הראשון מוסתר, כדי שתוכן שכבר נראה לא יהבהב
    Array.from(document.querySelectorAll(SELECTOR))
        .filter(function (el) {
            return el.getBoundingClientRect().top > window.innerHeight &&
                !el.parentElement.closest(SELECTOR);
        })
        .forEach(function (el) {
            el.classList.add('ibs-wait');
            observer.observe(el);
        });

    // רשת ביטחון כשהגלילה נעצרת: מה שנשאר מעל המסך מוצג בלי אנימציה,
    // ומה שנמצא על המסך ועוד לא הופיע (למשל אחרי גלילה מהירה מאוד) מופיע עכשיו
    let scrollTimer;
    window.addEventListener('scroll', function () {
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(function () {
            let i = 0;
            document.querySelectorAll('.ibs-wait').forEach(function (el) {
                const box = el.getBoundingClientRect();
                if (box.bottom < 0) reveal(el, null);
                else if (box.top < window.innerHeight) reveal(el, Math.min(i++, 5) * STAGGER);
            });
        }, 150);
    }, { passive: true });

    // פס התקדמות הגלילה וצל הכותרת העליונה
    const bar = document.createElement('div');
    bar.className = 'ibs-progress';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);

    const header = document.querySelector('header');
    if (header) {
        const onScroll = function () { header.classList.toggle('ibs-scrolled', window.scrollY > 20); };
        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
    }

    // ניווט במקלדת: תוכן שקיבל פוקוס מוצג מיד
    document.addEventListener('focusin', function (e) {
        const el = e.target.closest('.ibs-wait');
        if (el) reveal(el, null);
    });

    // קרוסלת דף הבית: הטקסט נכנס בכל החלפת שקופית.
    // השקופית האחרונה במסילה היא עותק של הראשונה, ולכן שתיהן זזות יחד.
    const track = document.getElementById('hero-track');
    const dots = Array.from(document.querySelectorAll('.hero-dot'));
    if (track && dots.length) {
        let shown = 0;
        new MutationObserver(function () {
            const index = dots.findIndex(function (d) { return d.classList.contains('active'); });
            if (index < 0 || index === shown) return;
            shown = index;
            const slides = [track.children[index]];
            if (index === 0) slides.push(track.lastElementChild);
            slides.forEach(function (slide) {
                slide.querySelectorAll('.hero-content > *').forEach(function (el, i) {
                    rise(el, 250 + i * 130);
                });
            });
        }).observe(document.getElementById('hero-dots'), {
            subtree: true, attributes: true, attributeFilter: ['class']
        });
    }
})();
