// update_calcalist.js
// Automated live fetcher for real Calcalist Capital Market news articles into assets/market_news.json
const https = require('https');
const fs = require('fs');
const path = require('path');

function decodeHtmlEntities(text) {
    if (!text) return '';
    return String(text)
        .replace(/&#x([0-9a-fA-F]+);/g, (m, hex) => {
            const code = parseInt(hex, 16);
            return Number.isFinite(code) && code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : ' ';
        })
        .replace(/&#([0-9]+);/g, (m, dec) => {
            const code = parseInt(dec, 10);
            return Number.isFinite(code) && code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : ' ';
        })
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&');
}

// Turns any RSS text/HTML fragment into plain, single-line text.
// Angle brackets and control characters are removed AFTER decoding entities,
// so encoded payloads such as &lt;script&gt; can never survive.
function stripHtml(text, maxLength) {
    if (!text) return '';
    let decoded = decodeHtmlEntities(String(text)).replace(/&nbsp;/g, ' ');
    decoded = decoded.replace(/<!\[CDATA\[|\]\]>/g, ' ');
    decoded = decoded.replace(/<[^>]*>/g, ' ');
    decoded = decoded.replace(/[<>]/g, ' ');
    decoded = decoded.replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, ' ');
    decoded = decoded.replace(/\s+/g, ' ').trim();
    decoded = decoded.replace(/\s*-\s*calcalist$/i, '').replace(/calcalist$/i, '').trim();
    const limit = maxLength || 300;
    if (decoded.length > limit) decoded = decoded.slice(0, limit - 1).trim() + '…';
    return decoded;
}

const FALLBACK_LINK = 'https://www.calcalist.co.il/market';
const ALLOWED_LINK_HOSTS = new Set([
    'news.google.com',
    'www.calcalist.co.il',
    'calcalist.co.il',
    'www.google.com',
    'google.com'
]);

function cleanLink(value) {
    if (!value) return FALLBACK_LINK;
    try {
        let raw = decodeHtmlEntities(String(value)).replace(/<!\[CDATA\[|\]\]>/g, '').trim();
        const parsed = new URL(raw);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return FALLBACK_LINK;
        if (parsed.username || parsed.password) return FALLBACK_LINK;
        const host = parsed.hostname.toLowerCase();
        if (!ALLOWED_LINK_HOSTS.has(host)) return FALLBACK_LINK;
        return parsed.href;
    } catch (e) {
        return FALLBACK_LINK;
    }
}

function safeIsoDate(pubDateStr) {
    try {
        const d = new Date(pubDateStr);
        return isNaN(d.getTime()) ? '' : d.toISOString();
    } catch (e) {
        return '';
    }
}

function getCategoryInfo(title) {
    const t = (title || '').toLowerCase();
    if (t.includes('וול סטריט') || t.includes('נאסד"ק') || t.includes('s&p') || t.includes('דאו ג\'ונס') || t.includes('ארה"ב') || t.includes('פד') || t.includes('טסלה') || t.includes('אפל') || t.includes('אנבידיה')) {
        return { categoryKey: 'wallstreet', categoryName: 'כלכליסט | וול סטריט ומדדים', badgeColor: '#0284c7' };
    }
    if (t.includes('ריבית') || t.includes('אינפלציה') || t.includes('בנק ישראל') || t.includes('מדד') || t.includes('צמיחה') || t.includes('תקציב') || t.includes('קרן המטבע') || t.includes('גירעון') || t.includes('פיקדונות') || t.includes('עו"ש')) {
        return { categoryKey: 'macro', categoryName: 'כלכליסט | מאקרו וריבית', badgeColor: '#b45309' };
    }
    if (t.includes('פנסיה') || t.includes('גמל') || t.includes('השתלמות') || t.includes('ביטוח') || t.includes('דמי ניהול') || t.includes('קצבה') || t.includes('חיסכון') || t.includes('הראל') || t.includes('מגדל') || t.includes('כלל') || t.includes('מנורה') || t.includes('הפניקס')) {
        return { categoryKey: 'pension', categoryName: 'כלכליסט | פנסיה וחיסכון', badgeColor: '#059669' };
    }
    if (t.includes('מס') || t.includes('מיסוי') || t.includes('רשות המסים') || t.includes('הטבות') || t.includes('תיקון 190')) {
        return { categoryKey: 'tax', categoryName: 'כלכליסט | מיסוי והטבות', badgeColor: '#7c3aed' };
    }
    if (t.includes('נדל"ן') || t.includes('דיור') || t.includes('משכנתא') || t.includes('שכירות') || t.includes('קרקע') || t.includes('בנייה')) {
        return { categoryKey: 'realestate', categoryName: 'כלכליסט | נדל"ן ומשכנתאות', badgeColor: '#ea580c' };
    }
    return { categoryKey: 'wallstreet', categoryName: 'כלכליסט | שוק ההון והבורסה', badgeColor: '#dc2626' };
}

function formatHebrewDate(pubDateStr) {
    try {
        const d = new Date(pubDateStr);
        if (isNaN(d.getTime())) return 'מהדורת שוק ההון';
        // Absolute date: a relative one ("3 hours ago") goes stale between updates
        return d.toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (e) {
        return 'מהדורת שוק ההון';
    }
}

function fetchCalcalistNews() {
    console.log('Fetching live Calcalist Capital Market articles...');
    const query = 'site:calcalist.co.il ("שוק ההון" OR "בורסה" OR "מניות" OR "נדלן" OR "מדד" OR "ריבית" OR "קרן" OR "דיור")';
    const url = 'https://news.google.com/rss/search?q=' + encodeURIComponent(query) + '&hl=he&gl=IL&ceid=IL:he';
    const MAX_XML_BYTES = 5 * 1024 * 1024;

    const req = https.get(url, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
    }, (res) => {
        if (res.statusCode !== 200) {
            console.error(`Calcalist RSS returned HTTP ${res.statusCode}, keeping existing market_news.json`);
            res.resume();
            return;
        }
        let xml = '';
        let size = 0;
        res.setEncoding('utf8');
        res.on('data', chunk => {
            size += Buffer.byteLength(chunk, 'utf8');
            if (size > MAX_XML_BYTES) {
                console.error('Calcalist RSS response too large, aborting.');
                req.destroy();
                return;
            }
            xml += chunk;
        });
        res.on('end', () => {
            if (!xml) return;
            const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
            console.log(`Found ${itemMatches.length} raw articles from Calcalist RSS.`);

            const parsed = [];
            for (const item of itemMatches) {
                const titleMatch = item.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
                const linkMatch = item.match(/<link>([\s\S]*?)<\/link>/i);
                const dateMatch = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
                const descMatch = item.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i);

                const rawTitle = titleMatch ? titleMatch[1] : '';
                const cleanTitle = stripHtml(rawTitle, 180);

                const rawDesc = descMatch ? descMatch[1] : '';
                let finalSummary = stripHtml(rawDesc, 420);

                const link = cleanLink(linkMatch ? linkMatch[1] : '');
                const pubDate = dateMatch ? String(dateMatch[1]).trim().slice(0, 80) : '';

                if (cleanTitle && cleanTitle.length > 8 && !parsed.some(p => p.title === cleanTitle)) {
                    const catInfo = getCategoryInfo(cleanTitle);
                    if (!finalSummary || finalSummary === cleanTitle) {
                        finalSummary = `דיווח שוטף ומבזק ישיר ממדורי שוק ההון, המסחר והבורסה של עיתון 'כלכליסט'. לחצו לקריאת הידיעה המלאה באתר כלכליסט.`;
                    }

                    parsed.push({
                        title: cleanTitle,
                        summary: finalSummary,
                        link: link,
                        date: safeIsoDate(pubDate),
                        formattedDate: formatHebrewDate(pubDate),
                        category: catInfo.categoryName,
                        categoryKey: catInfo.categoryKey,
                        badgeColor: catInfo.badgeColor,
                        source: 'כלכליסט'
                    });
                }
            }

            if (parsed.length === 0) {
                console.error('No articles parsed, keeping existing market_news.json');
                return;
            }

            const outputData = {
                source: "כלכליסט - שוק ההון (Calcalist Market)",
                source_url: "https://www.calcalist.co.il/market",
                last_updated: new Date().toISOString(),
                formatted_updated: new Date().toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
                breaking_news: parsed.slice(0, 10).map(a => a.title),
                lead_story: parsed[0],
                side_stories: parsed.slice(1, 3),
                articles: parsed.slice(3, 25)
            };

            const targetPath = path.join(__dirname, 'assets', 'market_news.json');
            fs.writeFileSync(targetPath, JSON.stringify(outputData, null, 2), 'utf8');
            console.log(`SUCCESS: Saved ${parsed.length} real Calcalist articles to ${targetPath}`);
        });
    });

    req.setTimeout(25000, () => {
        console.error('Error fetching Calcalist news: request timed out');
        req.destroy();
    });
    req.on('error', err => {
        console.error('Error fetching Calcalist news:', err.message);
    });
}

fetchCalcalistNews();
