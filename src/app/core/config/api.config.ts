declare const __OMNISTOCK_API_ORIGIN__: string;

const configuredApiOrigin =
  typeof __OMNISTOCK_API_ORIGIN__ === 'undefined'
    ? 'https://localhost:7295'
    : __OMNISTOCK_API_ORIGIN__;

export const API_ORIGIN = configuredApiOrigin.replace(/\\/+$/, '');
export const API_URL = `${API_ORIGIN}/api`;
