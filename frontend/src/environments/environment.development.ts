// Local development serves the data from frontend/public/data.
// Build it with: cd backend && python -m app.publish --out ../frontend/public/data ...
export const environment = {
  production: false,
  dataUrl: 'data',
};
