// Run in the console on https://www.facebook.com/thierrymontreuil3 (top of the feed, extractor NOT running).
// For the first 5 posts, decodes the scrambled date three ways so we can see which ordering is right:
//   byX     = real characters sorted by screen position (what extractor.js does)
//   byOrder = sorted by the computed CSS `order`
//   byDom   = plain DOM order (expected to be jumbled)
// The post made on "November 22 at 11:27 PM" should decode to exactly that in the right column.
(() => {
    const R = n => `[data-ad-rendering-role="${n}"]`;
    const containerOf = msg => {
        let el = msg;
        while (el.parentElement && el.parentElement !== document.body) {
            el = el.parentElement;
            if (el.querySelector(R('like_button')) || el.querySelector(R('comment_button'))) return el;
        }
        return null;
    };
    const clean = s => s.replace(/\s+/g, ' ').trim();
    const decode = a => {
        const leaves = [...a.querySelectorAll('span')].filter(s => s.children.length === 0 && s.textContent.length > 0);
        const real = leaves.filter(s => getComputedStyle(s).position !== 'absolute')
            .map((s, i) => ({ s, i, x: Math.round(s.getBoundingClientRect().left), order: +getComputedStyle(s).order || 0 }));
        const join = list => clean(list.map(c => c.s.textContent).join(''));
        return {
            real: real.length, decoys: leaves.length - real.length,
            byX: join([...real].sort((p, q) => p.x - q.x || p.order - q.order || p.i - q.i)),
            byOrder: join([...real].sort((p, q) => p.order - q.order || p.i - q.i)),
            byDom: join(real),
            distinctX: new Set(real.map(c => c.x)).size, distinctOrder: new Set(real.map(c => c.order)).size
        };
    };

    const rows = [...new Set([...document.querySelectorAll(R('story_message'))].map(containerOf).filter(Boolean))]
        .slice(0, 5).map(art => {
            const msg = art.querySelector(R('story_message'));
            const a = [...art.querySelectorAll('a')].find(x =>
                !x.closest(R('story_message')) && !x.closest(R('profile_name')) &&
                (x.compareDocumentPosition(msg) & Node.DOCUMENT_POSITION_FOLLOWING) &&
                x.querySelectorAll('span span span').length > 10);   // the date link has dozens of 1-char spans
            // When no date link is found, show what the header links look like instead.
            const headerLinks = [...art.querySelectorAll('a')].filter(x =>
                !x.closest(R('story_message')) && !x.closest(R('profile_name')) &&
                (x.compareDocumentPosition(msg) & Node.DOCUMENT_POSITION_FOLLOWING))
                .map(x => ({ href: x.getAttribute('href')?.slice(0, 60), innerText: x.innerText.slice(0, 40),
                    leafSpans: [...x.querySelectorAll('span')].filter(s => s.children.length === 0).length,
                    inViewport: (r => r.bottom > 0 && r.top < innerHeight)(x.getBoundingClientRect()),
                    html: x.outerHTML.slice(0, 500) }));
            return {
                preview: msg.innerText.slice(0, 30).replace(/\n/g, ' '),
                ...(a ? decode(a) : { error: 'no date link found', headerLinks })
            };
        });
    console.table(rows);
    copy(JSON.stringify(rows, null, 1));
    console.log('Copied to clipboard. Expected for the Nov 22 post: "November 22 at 11:27 PM".');
})();
