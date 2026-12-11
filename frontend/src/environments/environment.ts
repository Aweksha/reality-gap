// The public data is static JSON published next to the site (see backend/app/publish.py).
// A relative path, resolved against the page's base href, so it works on GitHub Pages.
export const environment = {
  production: true,
  dataUrl: 'data',
};
