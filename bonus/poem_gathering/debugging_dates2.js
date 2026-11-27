// Run in the console on https://www.facebook.com/thierrymontreuil3, scrolled to the top, extractor NOT running.
// Lists EVERY link of the first 4 posts (including ones inside profile_name or after the message) with where it
// sits and what it really shows on screen. Copies compact JSON to the clipboard: paste it with Ctrl+V
// (the console tree view hides the interesting fields).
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
    const PERMA = /\/posts\/(pfbid|\d)|story_fbid=|\/permalink\.php|\/videos\/|\/photo|\/reel\//;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const containerOf = msg => {
        let el = msg;
        while (el.parentElement && el.parentElement !== document.body) {
            el = el.parentElement;
            if (el.querySelector(R('like_button')) || el.querySelector(R('comment_button'))) return el;
        }
        return null;
    };
    const arts = [...new Set([...document.querySelectorAll(R('story_message'))].map(containerOf).filter(Boolean))].slice(0, 4);

    // Text as it LOOKS: skip hidden/zero-size pieces, order by screen position.
    const looks = el => {
        const parts = [];
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
            const p = n.parentElement, cs = getComputedStyle(p), r = p.getBoundingClientRect();
            const hidden = cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0 ||
                parseFloat(cs.fontSize) === 0 || r.width === 0 || r.height === 0;
            parts.push({ t: n.textContent, hidden, left: r.left, top: r.top });
        }
        const shown = parts.filter(x => !x.hidden).sort((a, b) => a.top - b.top || a.left - b.left);
        return { pieces: parts.length, hidden: parts.filter(x => x.hidden).length, visible: shown.map(x => x.t).join('') };
    };

    const rows = [];
    for (const [i, art] of arts.entries()) {
        const msg = art.querySelector(R('story_message'));
        const links = [];
        for (const a of art.querySelectorAll('a[href]')) {
            if (a.closest(R('story_message'))) continue;           // the poem text itself
            const text = a.innerText.trim();
            const l = looks(a);
            // Keep: permalink-looking links, and any link that carries text (a timestamp candidate).
            if (!PERMA.test(a.href) && !text && !l.visible.trim()) continue;
            const before = a.href;
            for (const t of ['pointerover', 'mouseover', 'mouseenter', 'mousemove']) {
                a.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }));
            }
            await sleep(300);
            links.push({
                href: a.href.slice(0, 140), changedOnHover: a.href !== before,
                isPermalink: PERMA.test(a.href),
                insideProfileName: !!a.closest(R('profile_name')),
                beforeMessage: !!(a.compareDocumentPosition(msg) & Node.DOCUMENT_POSITION_FOLLOWING),
                innerText: text.slice(0, 60), aria: a.getAttribute('aria-label'),
                looksLike: l.visible.slice(0, 60), pieces: l.pieces, hiddenPieces: l.hidden,
                tooltip: document.querySelector('[role="tooltip"]')?.innerText?.slice(0, 80) || null,
                html: a.outerHTML.slice(0, 700)
            });
        }
        // The date is shown under the account name: dump that whole header block, link or not.
        // Walk up from profile_name until the block also contains more than just the name.
        const name = art.querySelector(R('profile_name'));
        let block = name, climbed = 0;
        while (block && block.parentElement && block.parentElement !== art && climbed < 4 &&
               block.innerText.trim() === name.innerText.trim()) { block = block.parentElement; climbed++; }
        const header = block && {
            climbed, innerText: block.innerText.slice(0, 160),
            looksLike: looks(block).visible.slice(0, 160),
            html: block.outerHTML.slice(0, 2500)
        };
        rows.push({ post: i, preview: msg.innerText.slice(0, 40), header, linkCount: links.length, links });
    }

    const out = JSON.stringify({ url: location.href, rows }, null, 1);
    save('debugging_dates2.json', out);
    console.log(`Done: ${rows.length} posts, ${rows.reduce((n, r) => n + r.linkCount, 0)} links. Saved as debugging_dates2.json (also on the clipboard if available).`);
})();
