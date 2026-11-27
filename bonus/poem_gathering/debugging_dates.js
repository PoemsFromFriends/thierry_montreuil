// Run in the console on the profile page (like debugging4.js), with the feed scrolled so posts are on screen
// and the extractor NOT running in the same tab (Facebook unloads off-screen posts). Inspects how Facebook
// renders the post timestamp for the first 5 posts and copies the result to the clipboard. Read-only apart from hovering,
// plus ONE same-origin fetch of a single permalink to look for an embedded epoch time.
(async () => {
    const R = n => `[data-ad-rendering-role="${n}"]`;
    const PERMA = /\/posts\/(pfbid|\d)|story_fbid=|\/permalink\.php|\/videos\/|\/photo/;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    // Same container logic as extractor.js: nearest ancestor of the message holding a like/comment button.
    const containerOf = msg => {
        let el = msg;
        while (el.parentElement && el.parentElement !== document.body) {
            el = el.parentElement;
            if (el.querySelector(R('like_button')) || el.querySelector(R('comment_button'))) return el;
        }
        return null;
    };
    const msgs = [...document.querySelectorAll(R('story_message'))];
    const arts = [...new Set(msgs.map(containerOf).filter(Boolean))].slice(0, 5);
    // If this is empty, `context` below says what the page actually contains.
    const context = {
        url: location.href,
        storyMessages: msgs.length,
        containersFound: arts.length,
        roleArticles: document.querySelectorAll('[role="article"]').length,
        likeButtons: document.querySelectorAll(R('like_button')).length,
        commentButtons: document.querySelectorAll(R('comment_button')).length,
        permalinkAnchors: [...document.querySelectorAll('a[href]')].filter(a => PERMA.test(a.href)).length,
        scrollY: Math.round(scrollY), scrollHeight: document.scrollingElement.scrollHeight
    };

    // Rebuild the text the way it LOOKS: drop hidden/zero-size pieces, then order by screen position.
    const visibleText = el => {
        const parts = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const p = n.parentElement, cs = getComputedStyle(p), r = p.getBoundingClientRect();
            const hidden = cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0 ||
                parseFloat(cs.fontSize) === 0 || r.width === 0 || r.height === 0;
            parts.push({ text: n.textContent, hidden, left: Math.round(r.left), top: Math.round(r.top),
                position: cs.position, order: cs.order });
        }
        const shown = parts.filter(x => !x.hidden).sort((a, b) => a.top - b.top || a.left - b.left);
        return { pieces: parts.length, hiddenPieces: parts.filter(x => x.hidden).length,
            visible: shown.map(x => x.text).join(''), sample: parts.slice(0, 12) };
    };

    const rows = [];
    for (const art of arts) {
        const first = art.querySelector(R('story_message'));
        const header = [...art.querySelectorAll('a')].filter(a =>
            !a.closest(R('story_message')) && !a.closest(R('profile_name')) &&
            (a.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING));
        const anchors = [];
        for (const a of header.slice(0, 8)) {
            const hrefBefore = a.href;
            for (const t of ['pointerover', 'mouseover', 'mouseenter', 'mousemove']) {
                a.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }));
            }
            await sleep(400);
            anchors.push({
                hrefBefore: hrefBefore.slice(0, 100), hrefAfter: a.href.slice(0, 100),
                isPermalink: PERMA.test(a.href), hasImg: !!a.querySelector('img'),
                innerText: a.innerText.slice(0, 60), ariaLabel: a.getAttribute('aria-label'),
                textContent: a.textContent.slice(0, 60), rendered: visibleText(a),
                tooltip: document.querySelector('[role="tooltip"]')?.innerText || null,
                html: a.outerHTML.slice(0, 1200)
            });
        }
        // Any epoch-looking number or time-ish attribute anywhere in the post?
        const epochs = [...new Set(art.outerHTML.match(/\b1[0-9]{9}\b/g) || [])].slice(0, 5);
        const timeAttrs = [...art.querySelectorAll('*')].flatMap(e => [...e.attributes]
            .filter(x => /utime|datetime|time/i.test(x.name)).map(x => `${x.name}=${x.value}`)).slice(0, 5);
        rows.push({ preview: first.innerText.slice(0, 40), anchors, epochs, timeAttrs,
            timeElements: [...art.querySelectorAll('time, abbr')].length });
    }

    // One permalink, fetched like a normal page view: is the publish time embedded in the HTML?
    let permalinkFetch = null;
    const link = [...document.querySelectorAll('a[href]')]
        .find(a => /\/posts\/pfbid/.test(a.href) && !/comment_id=/.test(a.href))?.href;
    if (link) {
        try {
            const html = await (await fetch(link.split('?')[0], { credentials: 'include' })).text();
            permalinkFetch = { link: link.split('?')[0], length: html.length,
                matches: [...html.matchAll(/"(publish_time|creation_time|created_time|utime)":\s*(\d{10})/g)]
                    .slice(0, 5).map(m => `${m[1]}=${m[2]} (${new Date(m[2] * 1000).toISOString()})`) };
        } catch (e) { permalinkFetch = { error: String(e) }; }
    }

    const result = { context, rows, permalinkFetch };
    console.log(result);
    copy(JSON.stringify(result, null, 2));
    console.log('Done. JSON copied to clipboard.');
})();
