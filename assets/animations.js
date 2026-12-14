// אנימציות האתר - IBS: הופעה בגלילה, וכניסת הטקסט בקרוסלה של דף הבית.
// בלי JavaScript, או כשמוגדרת "הפחתת תנועה", כל התוכן פשוט מוצג כרגיל.
(function () {
    'use strict';

    if (!('IntersectionObserver' in window) || !Element.prototype.animate) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
    const STAGGER = 90;
    const SELECTOR = [
        '.section-title', '.section-header', '.why-us-card', '.service-card',
        '.about-text', '.faq-item', '.booking-container', '.check-banner',
        '.step-item', '.cta-section > *', '.team-intro-card', '.agent-card',
        '.value-item', '.news-card', '.live-feed-card', '.edu-section > div',
        '.calculator-section > div', '.policy-section', '.terms-section'
    ].join(',');

    function rise(el, delay) {
        el.animate(
            [{ opacity: 0, transform: 'translateY(28px)' }, { opacity: 1, transform: 'none' }],
            { duration: 650, delay: delay, easing: EASE, fill: 'backwards' }
        );
    }

    function reveal(el, delay) {
        observer.unobserve(el);
        if (!el.classList.contains('ibs-wait')) return;
        el.classList.remove('ibs-wait');
        if (delay !== null) rise(el, delay);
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

    // גלילה מהירה או קפיצה לעוגן: מה שכבר נשאר מעל המסך מוצג בלי אנימציה
    let scrollTimer;
    window.addEventListener('scroll', function () {
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(function () {
            document.querySelectorAll('.ibs-wait').forEach(function (el) {
                if (el.getBoundingClientRect().bottom < 0) reveal(el, null);
            });
        }, 120);
    }, { passive: true });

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
                    rise(el, 200 + i * 110);
                });
            });
        }).observe(document.getElementById('hero-dots'), {
            subtree: true, attributes: true, attributeFilter: ['class']
        });
    }
})();
