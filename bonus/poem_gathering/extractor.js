(async () => {
    const CFG = {
        STEP: 0.7, DELAY: 1800, MAX_IDLE: 15, MAX_MIN: Infinity, MAX_ERRORS: 20,
        // MAX_MIN is Infinity on purpose: no time cap. It stops at the end of the feed (MAX_IDLE),
        // after MAX_ERRORS failures, or when you call stopPoemScrolling().
        EMBED_IMAGES: true,
        MIN_IMG_PX: 120,       // rendered width; ignores avatars/icons
        MAX_IMG_WIDTH: 1600,
        JPEG_QUALITY: 0.85
    };
    const R = n => `[data-ad-rendering-role="${n}"]`;
    const posts = new Map();       // key -> post
    const containers = new WeakMap(); // container element -> post (avoids reprocessing identity)
    const imgCache = new Map();
    let running = true, idle = 0;
    const sleep = ms => new Promise(r => setTimeout(r, ms));

    function getScroller() {
        const d = document.scrollingElement;
        if (d.scrollHeight > d.clientHeight + 300) return d;
        return [...document.querySelectorAll('div')]
            .filter(el => el.scrollHeight > el.clientHeight + 300 &&
                ['auto', 'scroll'].includes(getComputedStyle(el).overflowY))
            .sort((a, b) => b.scrollHeight - a.scrollHeight)[0] || d;
    }

    // Nearest ancestor of the message that also holds the like/comment button = the post.
    function containerOf(msg) {
        let el = msg;
        while (el.parentElement && el.parentElement !== document.body) {
            el = el.parentElement;
            if (el.querySelector(R('like_button')) || el.querySelector(R('comment_button'))) return el;
        }
        return null;
    }

    async function expand(container) {
        const btns = [...container.querySelectorAll('[role="button"]')].filter(b =>
            /^(…|\.\.\.)?\s*(see more|voir plus|afficher la suite|show more|ver más)$/i
                .test((b.innerText || '').trim()));
        for (const b of btns) { b.click(); await sleep(400); }
    }

    const PERMA = /\/posts\/(pfbid|\d)|story_fbid=|\/permalink\.php|\/videos\/|\/photo/;
    function findPermalink(container) {
        const a = [...container.querySelectorAll('a[href]')]
            .find(l => PERMA.test(l.href) && !/comment_id=/.test(l.href));
        if (!a) return null;
        const u = new URL(a.href);
        const keep = new URLSearchParams();
        for (const k of ['story_fbid', 'id', 'fbid', 'set']) {
            if (u.searchParams.has(k)) keep.set(k, u.searchParams.get(k));
        }
        u.search = keep.toString(); u.hash = '';
        return {
            url: u.toString(),
            id: u.pathname.match(/(pfbid\w+|\d{6,})/)?.[1] || u.searchParams.get('story_fbid')
        };
    }

    // ---------- date ----------
    // Facebook scrambles the timestamp text: every character is its own <span>; the decoys are
    // `position:absolute; top:3em` and the real ones sit in a flex row that CSS puts in reading order.
    // So: drop the absolute spans, order the rest by screen position, join. (Verified on a real post:
    // the kept characters spell "November 27 at 12:12 PM".)
    function readScrambledText(a) {
        const chars = [...a.querySelectorAll('span')]
            .filter(s => s.children.length === 0 && s.textContent.length > 0 &&
                getComputedStyle(s).position !== 'absolute')
            .map((s, i) => ({ s, i, x: s.getBoundingClientRect().left, order: +getComputedStyle(s).order || 0 }))
            .sort((p, q) => p.x - q.x || p.order - q.order || p.i - q.i);
        return chars.map(c => c.s.textContent).join('').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
    }
    // Plain-text date. Every date link has aria-labelledby pointing at a hidden <span> holding the real text
    // ("November 19 at 12:17 AM", or "4 days ago" for recent posts). This works even when the visible date is
    // an SVG drawing (verified on 4 real posts: Nov 22, Nov 19, Nov 8, Oct 28).
    function labelledText(a) {
        for (const el of a.querySelectorAll('[aria-labelledby]')) {
            const t = el.getAttribute('aria-labelledby').split(/\s+/)
                .map(id => document.getElementById(id)?.textContent ?? '').join(' ').replace(/\s+/g, ' ').trim();
            if (t) return t;
        }
        return null;
    }
    // English UI: "November 27 at 12:12 PM", "November 27, 2017 at 3:05 PM", "Yesterday at 9:41 AM", "4 days ago", "5h", "Just now".
    const DATE_LIKE = /\b(19|20)\d{2}\b|\b\d{1,2}:\d{2}\b|\bago\b|^\d+\s?(s|m|h|d|w|y|hrs?|mins?)$|yesterday|just now|^[a-z]{3,9}\.? \d{1,2}\b/i;
    const ABSOLUTE = /(january|february|march|april|may|june|july|august|september|october|november|december)/i;
    // The date link is a header link (before the message, not the name link) whose text looks like a date.
    // Prefer an absolute date (label text, else decoded characters); a relative one ("4 days ago") is kept as a
    // fallback and converted later from extracted_at.
    function findDateAnchor(container, firstMsg) {
        for (const a of container.querySelectorAll('a')) {
            if (a.closest(R('story_message')) || a.closest(R('profile_name'))) continue;
            if (!(a.compareDocumentPosition(firstMsg) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
            const candidates = [labelledText(a), readScrambledText(a)].filter(t => t && DATE_LIKE.test(t));
            const text = candidates.find(t => ABSOLUTE.test(t)) ?? candidates[0];
            if (text) return { a, text };
        }
        return null;
    }

    // Facebook fills the timestamp href only on hover, so simulate it (on the date link only).
    async function revealPermalink(container, firstMsg) {
        let p = findPermalink(container);
        if (p) return p;
        const dateA = findDateAnchor(container, firstMsg)?.a;
        const header = dateA ? [dateA] : [...container.querySelectorAll('a')].filter(a =>
            !a.closest(R('story_message')) &&
            !a.closest(R('profile_name')) &&
            (a.compareDocumentPosition(firstMsg) & Node.DOCUMENT_POSITION_FOLLOWING));
        for (const a of header) {
            for (const t of ['pointerover', 'mouseover', 'mouseenter', 'mousemove']) {
                a.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }));
            }
            try { a.focus({ preventScroll: true }); } catch { }
        }
        await sleep(250);
        return findPermalink(container);
    }

    // ---------- images ----------
    const blobToDataURL = blob => new Promise((res, rej) => {
        const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob);
    });
    async function fetchImage(src) {
        if (imgCache.has(src)) return imgCache.get(src);
        let result;
        try {
            const resp = await fetch(src, { mode: 'cors' });
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            let blob = await resp.blob();
            const bmp = await createImageBitmap(blob);
            const { width, height } = bmp;
            if (width > CFG.MAX_IMG_WIDTH) {
                const s = CFG.MAX_IMG_WIDTH / width;
                const c = document.createElement('canvas');
                c.width = Math.round(width * s); c.height = Math.round(height * s);
                c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
                blob = await new Promise(r => c.toBlob(r, 'image/jpeg', CFG.JPEG_QUALITY));
                result = { data_url: await blobToDataURL(blob), mime: 'image/jpeg', width: c.width, height: c.height };
            } else {
                result = { data_url: await blobToDataURL(blob), mime: blob.type, width, height };
            }
            bmp.close?.();
        } catch (e) { result = { error: String(e.message || e) }; }
        imgCache.set(src, result);
        return result;
    }
    async function attachImages(container, post) {
        const imgs = [...container.querySelectorAll('img')].filter(i =>
            i.complete && /^https?:/.test(i.src) &&
            i.getBoundingClientRect().width >= CFG.MIN_IMG_PX &&
            !/emoji|static\.xx\.fbcdn/i.test(i.src) &&
            !i.closest(R('story_message')) && !i.closest(R('profile_name')));
        for (const img of imgs) {
            const src = img.currentSrc || img.src;
            if (post.images.some(x => x.source_url === src)) continue;
            const entry = { source_url: src, alt: img.alt || null };
            if (CFG.EMBED_IMAGES) Object.assign(entry, await fetchImage(src));
            post.images.push(entry);
        }
    }

    // ---------- collection ----------
    async function collect() {
        let added = 0;
        const seen = new Set();
        for (const msg of document.querySelectorAll(R('story_message'))) {
            const container = containerOf(msg);
            if (!container || seen.has(container)) continue;
            seen.add(container);

            await expand(container);
            const msgs = [...container.querySelectorAll(R('story_message'))];
            const text = msgs.map(n => n.innerText.trim()).filter(Boolean).join('\n\n— — —\n\n');
            if (!text) continue;

            let post = containers.get(container) || posts.get(text);
            const isNew = !post;
            if (isNew) {
                post = {
                    title: text.split('\n').find(l => l.trim())?.slice(0, 100) || 'Untitled',
                    title_source: 'generated',
                    author: container.querySelector(R('profile_name'))?.innerText.trim() || null,
                    content: text,
                    images: [],
                    link_preview: null,
                    published_at_raw: null, post_id: null, post_url: null,
                    source: 'Facebook', extracted_at: new Date().toISOString()
                };
                posts.set(text, post);
                containers.set(container, post);
                added++;
            } else {
                post.content = text.length > post.content.length ? text : post.content;
            }

            // Retry until we have an absolute date (a relative "4 days ago" is only a fallback).
            if (!post.published_at_raw || !ABSOLUTE.test(post.published_at_raw)) {
                post.published_at_raw = findDateAnchor(container, msgs[0])?.text ?? post.published_at_raw;
            }
            if (!post.post_url) {
                const p = await revealPermalink(container, msgs[0]);
                if (p) { post.post_url = p.url; post.post_id = p.id; }
            }
            if (!post.link_preview) {
                const t = container.querySelector(R('title'))?.innerText.trim();
                const d = container.querySelector(R('description'))?.innerText.trim();
                if (t || d) post.link_preview = { title: t || null, description: d || null };
            }
            await attachImages(container, post);
        }
        return added;
    }

    function download() {
        const list = [...posts.values()];
        const json = JSON.stringify({
            archive_generated_at: new Date().toISOString(), total_posts: list.length, posts: list
        }, null, 2);
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json;charset=utf-8' }));
        const a = Object.assign(document.createElement('a'), { href: url, download: 'facebook-poetry-archive.json' });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        const imgs = list.reduce((n, p) => n + p.images.length, 0);
        const bad = list.reduce((n, p) => n + p.images.filter(i => i.error).length, 0);
        const noLink = list.filter(p => !p.post_url).length;
        console.log(`Downloaded ${list.length} posts (${noLink} without permalink), ${imgs} images (${bad} failed), ${(json.length / 1048576).toFixed(1)} MB.`);
    }

    window.downloadPoemArchive = download;
    window.stopPoemScrolling = () => { running = false; };
    window.__posts = posts;

    const t0 = Date.now();
    let errors = 0;
    while (running && idle < CFG.MAX_IDLE && errors < CFG.MAX_ERRORS && Date.now() - t0 < CFG.MAX_MIN * 60000) {
        try {
            const s = getScroller();
            const before = s.scrollTop;
            let added = await collect();
            s.scrollBy({ top: window.innerHeight * CFG.STEP, behavior: 'instant' });
            await sleep(CFG.DELAY);
            added += await collect();
            const moved = Math.abs(s.scrollTop - before) > 5;
            idle = (!moved && added === 0) ? idle + 1 : 0;
            console.log({ posts: posts.size, idle });
        } catch (e) {
            // One bad post must not silently end the run: log it, keep scrolling.
            errors++;
            console.error(`Iteration failed (${errors}/${CFG.MAX_ERRORS}):`, e);
            await sleep(CFG.DELAY);
        }
    }
    const minutes = ((Date.now() - t0) / 60000).toFixed(1);
    const reason = !running ? 'stopped by hand'
        : idle >= CFG.MAX_IDLE ? 'end of the feed (idle limit)'
            : errors >= CFG.MAX_ERRORS ? 'too many errors'
                : `time limit (${CFG.MAX_MIN} min)`;
    console.log(`Finished after ${minutes} min: ${reason}.`);
    download();
})();
