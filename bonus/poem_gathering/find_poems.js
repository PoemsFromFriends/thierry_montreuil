// Run in the console on https://www.facebook.com/thierrymontreuil3 (from the top of the feed, extractor NOT running).
// Scrolls until one of the poems below appears, frames it in red and waits: read its date (hover the
// timestamp), then type nextPoem() to carry on. stopSearch() stops.
// Any other poem: set window.SEARCH = ['a few words of it'] before pasting the script.
(async () => {
    const WANTED = window.SEARCH ? window.SEARCH.map(words => [words, words]) : [
        // [name of the file in poemes/, words found only in that poem]
        ['ELECTIONS PRESIDENTIELLES 2027', 'Moi, moi élisez-moi, dites-moi'],
        ['ERRATUM LA FOI EN SOI', "Douce et pulpée à l'instar d' une poupée"],
        ['LA FOI EN SOI', 'Douce et pulpée comme une poupée'],
        ['Teddy Bear, gros Nounours de Rinner', 'Zi va la géopolitique'],
        ['UN CON PAREIL, INCOMPARABLE', 'Narcissique, injuste, inique, égocentrique'],
        ["FAIS UN FEU, CHOISIS TON FEU !Même dans le feu, feu choisir", 'Même dans le feu, feu choisir'],
        ["Mes chè(e)s ami(e)s,RECEVEZ POUR L'ANNEE 2013 ce qu'il y de", 'Mes chè(e)s ami(e)s,RECEVEZ POUR L\'ANNEE 2013 ce qu\'il y de'],
    ];
    const CFG = { STEP: 0.7, DELAY: 1500, MAX_IDLE: 15 };
    const R = n => `[data-ad-rendering-role="${n}"]`;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    // Compare letters and digits only: spacing, accents, emojis and apostrophe styles do not matter.
    const norm = s => s.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const wanted = new Map(WANTED.map(([name, words]) => [name, norm(words)]));
    let running = true, idle = 0, resume = null;
    window.nextPoem = () => resume?.();
    window.stopSearch = () => { running = false; resume?.(); };

    function getScroller() {
        const d = document.scrollingElement;
        if (d.scrollHeight > d.clientHeight + 300) return d;
        return [...document.querySelectorAll('div')]
            .filter(el => el.scrollHeight > el.clientHeight + 300 &&
                ['auto', 'scroll'].includes(getComputedStyle(el).overflowY))
            .sort((a, b) => b.scrollHeight - a.scrollHeight)[0] || d;
    }

    // Some words sit past the fold of a long post, so open "See more" first.
    const clicked = new WeakSet();
    async function expand(msg) {
        const btns = [...msg.parentElement.querySelectorAll('[role="button"]')].filter(b => !clicked.has(b) &&
            /^(…|\.\.\.)?\s*(see more|voir plus|afficher la suite|show more|ver más)$/i.test((b.innerText || '').trim()));
        for (const b of btns) { clicked.add(b); b.click(); await sleep(400); }
    }

    async function search() {
        for (const msg of document.querySelectorAll(R('story_message'))) {
            if (!running || !wanted.size) return;
            await expand(msg);
            const text = norm(msg.innerText);
            for (const [name, words] of wanted) {
                if (!text.includes(words)) continue;
                wanted.delete(name);
                msg.style.outline = '4px solid red';
                msg.scrollIntoView({ block: 'start' });
                window.scrollBy(0, -200); // keep the date, above the text, in view
                console.log(`%cFOUND: ${name}`, 'color:red;font-weight:bold', `- note its date, then type nextPoem() (${wanted.size} left)`);
                await new Promise(r => { resume = r; });
                resume = null;
                msg.style.outline = '';
            }
        }
    }

    while (running && wanted.size && idle < CFG.MAX_IDLE) {
        await search();
        const s = getScroller();
        const before = s.scrollTop;
        s.scrollBy({ top: window.innerHeight * CFG.STEP, behavior: 'instant' });
        await sleep(CFG.DELAY);
        idle = Math.abs(s.scrollTop - before) > 5 ? 0 : idle + 1;
    }
    console.log(wanted.size ? `Stopped. Not found: ${[...wanted.keys()].join(' | ')}` : 'All poems found.');
})();
