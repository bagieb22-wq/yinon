// דירוג ומספר ביקורות גוגל, מעודכנים בכל טעינת דף.
// המקור: אותו שירות של Elfsight שמזין את ווידג'ט הביקורות בדף הבית. הוא עונה רק לדפים של ibs.co.il,
// ולכן בתצוגה מקומית, או אם השירות לא זמין, נשארים המספרים שכתובים ב-HTML.
(function () {
    'use strict';

    const PLACE_ID = 'ChIJ3yj0liZLHRURgHThdfmGMSY';
    const URL = 'https://service-reviews-ultimate.elfsight.com/data/sources?uris%5B%5D=' + PLACE_ID;
    const COUNTER_MS = 1300; // מעט יותר ממשך אנימציית הספירה בדף
    // השירות דוחה לפעמים בקשות, ולכן מנסים שוב אחרי 3, 8 ו-20 שניות
    const RETRY_MS = [3000, 8000, 20000];

    function setCounter(el, value) {
        if (el.getAttribute('data-target') === value) return;
        el.setAttribute('data-target', value);
        // אם הספירה כבר התחילה עם המספר הקודם, מתקנים אותו בסיומה
        setTimeout(function () { el.textContent = value; }, COUNTER_MS);
    }

    function setSchema(rating, count) {
        document.querySelectorAll('script[type="application/ld+json"]').forEach(function (el) {
            if (el.textContent.indexOf('"aggregateRating"') === -1) return;
            const data = JSON.parse(el.textContent);
            if (!data.aggregateRating) return;
            data.aggregateRating.ratingValue = rating;
            data.aggregateRating.ratingCount = count;
            el.textContent = JSON.stringify(data);
        });
    }

    function load(attempt) {
        return fetch(URL, { cache: 'no-store' })
            .then(function (res) {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.json();
            })
            .catch(function (err) {
                if (attempt >= RETRY_MS.length) throw err;
                return new Promise(function (resolve) { setTimeout(resolve, RETRY_MS[attempt]); })
                    .then(function () { return load(attempt + 1); });
            });
    }

    load(0)
        .then(function (body) {
            const source = body.result.data.find(function (s) { return s.uri === PLACE_ID; });
            const rating = Number(source.rating);
            const count = Number(source.reviews_number);
            if (!(rating >= 1 && rating <= 5) || !Number.isInteger(count) || count < 1) {
                throw new Error('invalid data');
            }
            document.querySelectorAll('[data-google="rating"]').forEach(function (el) { setCounter(el, rating.toFixed(1)); });
            document.querySelectorAll('[data-google="count"]').forEach(function (el) { setCounter(el, String(count)); });
            setSchema(rating.toFixed(1), String(count));
        })
        .catch(function (err) { console.info('Google reviews not refreshed:', err.message); });
})();
