(() => {
    const articles = [
        ...document.querySelectorAll('[role="article"]')
    ];

    const loading = articles.filter(article =>
        article.querySelector('[aria-label="Loading..."]')
    );

    const loaded = articles.filter(article =>
        !article.querySelector('[aria-label="Loading..."]') &&
        article.innerText.trim().length > 0
    );

    console.table({
        totalArticles: articles.length,
        loadingArticles: loading.length,
        loadedArticles: loaded.length
    });
})();
