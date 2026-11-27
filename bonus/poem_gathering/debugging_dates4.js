// Run in the console on https://www.facebook.com/thierrymontreuil3 (top of the feed, extractor NOT running).
// Some dates are drawn as SVG (<use xlink:href="#SvgWml..">) so there is no text to decode. This looks for any
// plain-text copy of the date: the aria-labelledby targets, a tooltip, or anywhere else in the page.
// Known dates: post 1 = Nov 22 at 11:27 PM, post 2 = Nov 19 at 12:17 AM, post 3 = Nov 8 at 6:27 PM.
// Result is saved as debugging_dates4.json (browser download); open it and paste its content back.
(async () => {
    // `copy` only exists before the first await, so grab it now; the download below always works.
    const copyOut = typeof copy === 'function' ? copy : null;
    const save = (name, text) => {
        try { copyOut?.(text); } catch { }
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }));
        const a = Object.assign(document.createElement('a'), { href: url, download: name });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
    };
    const R = n => `[data-ad-rendering-role="${n}"]`;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const containerOf = msg => {
        let el = msg;
        while (el.parentElement && el.parentElement !== document.body) {
            el = el.parentElement;
            if (el.querySelector(R('like_button')) || el.querySelector(R('comment_button'))) return el;
        }
        return null;
    };
    const peek = el => el && {
        tag: el.tagName, innerText: (el.innerText || '').slice(0, 120), textContent: (el.textContent || '').slice(0, 120),
        display: getComputedStyle(el).display, html: el.outerHTML.slice(0, 400)
    };
    const MONTH = '(January|February|March|April|May|June|July|August|September|October|November|December)';
    const DATE_RE = new RegExp(`${MONTH} \\d{1,2}(, \\d{4})?( at \\d{1,2}:\\d{2} [AP]M)?`, 'g');

    const arts = [...new Set([...document.querySelectorAll(R('story_message'))].map(containerOf).filter(Boolean))].slice(0, 6);
    const rows = [];
    for (const [i, art] of arts.entries()) {
        const msg = art.querySelector(R('story_message'));
        const preview = msg.innerText.slice(0, 30).replace(/\n/g, ' ');
        // The date link is the one with a relative href like "?__cft__[0]=...#?xyz".
        const a = [...art.querySelectorAll('a')].find(x =>
            !x.closest(R('story_message')) && !x.closest(R('profile_name')) &&
            (x.compareDocumentPosition(msg) & Node.DOCUMENT_POSITION_FOLLOWING) &&
            /^\?__cft__.*#\?/.test(x.getAttribute('href') || ''));
        if (!a) { rows.push({ post: i, preview, error: 'no date link (relative ?__cft__ href) found' }); continue; }

        const labelIds = [...a.querySelectorAll('[aria-labelledby]')].map(e => e.getAttribute('aria-labelledby'));
        const readLabels = () => labelIds.map(id => ({ id, target: peek(document.getElementById(id)) }));
        const labelsBefore = readLabels();

        const use = a.querySelector('svg use');
        const symId = use?.getAttribute('xlink:href') || use?.getAttribute('href') || null;
        const sym = symId ? document.querySelector(symId) : null;

        // Simulated hover (a real mouse hover may be needed to show the tooltip).
        for (const t of ['pointerover', 'mouseover', 'mouseenter', 'mousemove']) {
            a.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }));
        }
        await sleep(600);

        rows.push({
            post: i, preview, kind: use ? 'svg' : 'chars', width: Math.round(a.getBoundingClientRect().width),
            labelsBefore, labelsAfterHover: readLabels(),
            tooltip: document.querySelector('[role="tooltip"]')?.innerText || null,
            symbol: sym && { id: symId, viewBox: sym.getAttribute('viewBox'), paths: sym.querySelectorAll('path').length, html: sym.outerHTML.slice(0, 300) },
            hrefAfterHover: a.getAttribute('href')?.slice(0, 80), html: a.outerHTML.slice(0, 500)
        });
    }

    // Any plain-text date anywhere in the page (hidden labels, tooltips, ...)?
    const datesAnywhere = [...new Set(document.body.textContent.match(DATE_RE) || [])].slice(0, 20);

    const out = JSON.stringify({ rows, datesAnywhere }, null, 1);
    save('debugging_dates4.json', out);
    console.log(`Done: ${rows.length} posts, ${datesAnywhere.length} date-like strings in the page. Saved as debugging_dates4.json (also on the clipboard if available).`);
})();
