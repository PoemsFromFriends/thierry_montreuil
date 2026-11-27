(() => {
    const MSG = '[data-ad-rendering-role="story_message"],[data-ad-comet-preview="message"],[data-ad-preview="message"],[data-testid="post_message"]';
    const info = {
        msgNodes: document.querySelectorAll(MSG).length,
        storyMessageRole: document.querySelectorAll('[data-ad-rendering-role]').length,
        roleValues: [...new Set([...document.querySelectorAll('[data-ad-rendering-role]')].map(e => e.getAttribute('data-ad-rendering-role')))],
        permalinkLinks: [...document.querySelectorAll('a[href]')].filter(l => /pfbid|\/posts\/|story_fbid/.test(l.href)).length,
        feedRoles: [...document.querySelectorAll('[role="feed"]')].map(f => f.children.length),
        roles: Object.fromEntries([...document.querySelectorAll('[role]')].reduce((m, e) => m.set(e.getAttribute('role'), (m.get(e.getAttribute('role')) || 0) + 1), new Map())),
        pagelets: [...document.querySelectorAll('[data-pagelet]')].map(e => e.getAttribute('data-pagelet')).slice(0, 20),
        url: location.href,
        iframes: document.querySelectorAll('iframe').length
    };
    console.log(info);
    copy(JSON.stringify(info, null, 2));
})();
