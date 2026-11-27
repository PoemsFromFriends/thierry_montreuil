JSON.stringify((() => {
    const articles = [
        ...document.querySelectorAll('[role="article"]')
    ].slice(0, 5);

    const results = articles.map((article, index) => {
        const links = [
            ...article.querySelectorAll('a[href]')
        ].map(a => ({
            text: a.innerText.trim().slice(0, 100),
            href: a.href
        })).filter(a =>
            /\/posts\/|pfbid|story_fbid=/.test(a.href)
        );

        const messageSelectors = [
            '[data-ad-preview="message"]',
            '[data-ad-comet-preview="message"]',
            '[data-testid="post_message"]',
            '[dir="auto"]'
        ];

        const messages = {};

        for (const selector of messageSelectors) {
            messages[selector] = [
                ...article.querySelectorAll(selector)
            ].map(el => ({
                text: el.innerText.trim().slice(0, 500),
                html: el.outerHTML.slice(0, 1000)
            })).slice(0, 5);
        }

        const times = [
            ...article.querySelectorAll('time, abbr')
        ].map(el => ({
            text: el.innerText,
            datetime: el.getAttribute('datetime'),
            title: el.getAttribute('title'),
            html: el.outerHTML
        }));

        return {
            index,
            text: article.innerText.slice(0, 1500),
            links,
            messages,
            times,
            articleHTML: article.outerHTML.slice(0, 5000)
        };
    });

    console.log(results);
    copy(JSON.stringify(results, null, 2));

    console.log(
        `Inspected ${results.length} posts. JSON copied to clipboard.`
    );
})());
