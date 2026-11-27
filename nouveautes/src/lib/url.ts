// Prefixes a site-relative path with the configured base (needed on GitHub Pages project sites).
export const url = (path: string) =>
	`${import.meta.env.BASE_URL.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
