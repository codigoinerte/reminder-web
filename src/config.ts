/** URL base del backend. En dev apunta a localhost:3000; en prod, a tu subdominio. */
export const API_BASE_URL: string = (
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000'
).replace(/\/+$/, '')
