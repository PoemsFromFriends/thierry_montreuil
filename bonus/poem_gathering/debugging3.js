(() => {
    const MSG = '[data-ad-rendering-role="story_message"],[data-ad-comet-preview="message"],[data-ad-preview="message"],[data-testid="post_message"]';
    const arts = [...document.querySelectorAll('[role="article"]')];
    const rows = arts.map((a, i) => ({
        i,
        nested: !!a.parentElement?.closest('[role="article"]'),
        label: (a.getAttribute('aria-label') || '').slice(0, 40),
        loadingState: !!a.querySelector('[data-visualcompletion="loading-state"]'),
        textLen: a.innerText.trim().length,
        msgNodes: a.querySelectorAll(MSG).length,
        dirAuto: a.querySelectorAll('div[dir="auto"]').length,
        permalinks: [...a.querySelectorAll('a[href]')].filter(l => /pfbid|\/posts\/|story_fbid|\/permalink/.test(l.href)).length,
        imgs: [...a.querySelectorAll('img')].filter(x => x.naturalWidth >= 200).length,
        preview: a.innerText.trim().replace(/\s+/g, ' ').slice(0, 70)
    }));
    console.table(rows);

    const big = arts.find(a => a.innerText.trim().length > 100);
    const dataAttrs = big
        ? [...new Set([...big.querySelectorAll('*')].flatMap(e => [...e.attributes].map(x => x.name)).filter(n => /^data-/.test(n)))]
        : [];
    console.log('data-* attributes inside first long article:', dataAttrs);
    console.log('feed roles:', document.querySelectorAll('[role="feed"]').length,
        'pagelets:', [...document.querySelectorAll('[data-pagelet]')].map(e => e.getAttribute('data-pagelet')).slice(0, 15));
    copy(JSON.stringify({ rows, dataAttrs }, null, 2));
})();
