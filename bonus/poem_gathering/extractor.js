(async () => {
    const CFG = {
        STEP: 0.7, DELAY: 1800, MAX_IDLE: 15, MAX_MIN: 240, MAX_ERRORS: 20,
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
            id: u.pathname.match(/(pfbid\w+|\d{6,})/)?.[1] || u.searchParams.get('story_fbid'),
            dateRaw: (a.innerText || a.getAttribute('aria-label') || '').trim() || null
        };
    }

    // Facebook fills the timestamp href only on hover, so simulate it.
    async function revealPermalink(container, firstMsg) {
        let p = findPermalink(container);
        if (p) return p;
        const header = [...container.querySelectorAll('a')].filter(a =>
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

            if (!post.post_url) {
                const p = await revealPermalink(container, msgs[0]);
                if (p) { post.post_url = p.url; post.post_id = p.id; post.published_at_raw = p.dateRaw; }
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
